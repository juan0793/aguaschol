// Difusión: un mensaje que llega a todas las personas activas, con cualquier perfil. Cada uno recibe su propia
// fila en la campana (user_profile_messages), así que sale también como notificación del
// teléfono y se sabe quién lo leyó.

import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { createAuditLog } from "./auditService.js";
import { emitProfileMessage } from "./profileRealtimeService.js";
import { ROLES_DIFUSION, armarRecientes, normalizarDifusion, puedeDifundir } from "./difusionRules.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status, statusCode: status });
const exigir = (user) => {
  if (!puedeDifundir(user)) throw fail("Solo administración puede escribir a todo el equipo.", 403);
  if (env.useMemoryDb) throw fail("Los mensajes requieren base de datos persistente.", 503);
};

// Guarda la difusión dentro de la transacción de quien llama y devuelve los mensajes, que se
// emiten después del COMMIT. `textoPara` deja cambiar el texto de una persona (el homenajeado) y
// `pushPara` da la versión corta para la notificación del teléfono (pushTextos.js).
// `omitir`: quienes ya reciben su propio aviso de lo mismo.
export const guardarDifusion = async (connection, { autor = null, remitente = "Sistema", body, textoPara = () => body, pushPara = () => undefined, omitir = [] }) => {
  const [tecnicos] = await connection.query(
    "SELECT id FROM app_users WHERE is_active = 1 AND role IN (?) AND id NOT IN (?) ORDER BY id",
    [ROLES_DIFUSION, [Number(autor?.id) || 0, ...omitir]]
  );
  if (!tecnicos.length) return { id: null, mensajes: [] };
  const [difusion] = await connection.query("INSERT INTO difusiones (autor_user_id, body) VALUES (?, ?)", [autor?.id ?? null, body]);
  const mensajes = [];
  for (const { id } of tecnicos) {
    const texto = textoPara(id) || body;
    const [mensaje] = await connection.query(
      "INSERT INTO user_profile_messages (sender_user_id, recipient_user_id, body) VALUES (?, ?, ?)",
      [autor?.id ?? null, id, texto]
    );
    await connection.query("INSERT INTO difusion_avisos (message_id, difusion_id) VALUES (?, ?)", [mensaje.insertId, difusion.insertId]);
    mensajes.push({
      id: mensaje.insertId, sender_user_id: autor?.id ?? null, sender_name: remitente, recipient_user_id: id,
      body: texto, push: pushPara(id), difusion: true, read_at: null, created_at: new Date().toISOString()
    });
  }
  return { id: difusion.insertId, mensajes };
};

// Aviso del sistema por su cuenta: nunca deshace ni hace fallar la acción que lo originó.
export const avisarATodos = async ({ remitente, body, push }) => {
  if (env.useMemoryDb) return;
  try {
    const connection = await getPool().getConnection();
    let mensajes = [];
    try {
      await connection.beginTransaction();
      ({ mensajes } = await guardarDifusion(connection, { remitente, body, pushPara: () => push }));
      await connection.commit();
    } catch (error) {
      await connection.rollback();
      throw error;
    } finally {
      connection.release();
    }
    mensajes.forEach(emitProfileMessage);
  } catch (error) {
    console.error("Aviso a todo el equipo fallido:", error.message);
  }
};

export const getDifusion = async (user) => {
  exigir(user);
  const pool = getPool();
  const [[tecnicos], [difusiones]] = await Promise.all([
    pool.query(
      `SELECT app_users.id, COALESCE(NULLIF(full_name, ''), username) AS nombre,
         EXISTS(SELECT 1 FROM push_subscriptions WHERE push_subscriptions.user_id = app_users.id) AS con_avisos
       FROM app_users WHERE is_active = 1 AND role IN (?) AND app_users.id <> ? ORDER BY nombre`,
      [ROLES_DIFUSION, user.id]
    ),
    pool.query(
      `SELECT difusiones.id, difusiones.body, difusiones.created_at, autor.full_name AS autor
       FROM difusiones LEFT JOIN app_users AS autor ON autor.id = difusiones.autor_user_id
       ORDER BY difusiones.id DESC LIMIT 5`
    )
  ]);
  const [avisos] = difusiones.length ? await pool.query(
    `SELECT difusion_avisos.difusion_id, mensajes.read_at, COALESCE(NULLIF(usuario.full_name, ''), usuario.username) AS nombre
     FROM difusion_avisos
     INNER JOIN user_profile_messages AS mensajes ON mensajes.id = difusion_avisos.message_id
     INNER JOIN app_users AS usuario ON usuario.id = mensajes.recipient_user_id
     WHERE difusion_avisos.difusion_id IN (?)
       -- La copia de quien lo escribió no cuenta como lectura.
       AND NOT (mensajes.sender_user_id <=> mensajes.recipient_user_id)
     ORDER BY nombre`,
    [difusiones.map((fila) => fila.id)]
  ) : [[]];
  return {
    // Se llama `tecnicos` por la app que ya está abierta; son todas las personas.
    tecnicos: tecnicos.map((fila) => ({ id: fila.id, nombre: fila.nombre, con_avisos: Boolean(fila.con_avisos) })),
    recientes: armarRecientes(difusiones, avisos)
  };
};

export const difundir = async (payload, user) => {
  exigir(user);
  const body = normalizarDifusion(payload?.body);
  const connection = await getPool().getConnection();
  let resultado;
  try {
    await connection.beginTransaction();
    // La fila del autor ordena dos envíos simultáneos; un reintento tras un corte de red no
    // debe llegarle dos veces a todo el equipo.
    await connection.query("SELECT id FROM app_users WHERE id = ? FOR UPDATE", [user.id]);
    const [[repetida]] = await connection.query(
      "SELECT id FROM difusiones WHERE autor_user_id = ? AND body = ? AND created_at > DATE_SUB(CURRENT_TIMESTAMP, INTERVAL 5 MINUTE) LIMIT 1",
      [user.id, body]
    );
    if (repetida) throw fail("Ese mismo mensaje ya se envió hace un momento.", 409);
    resultado = await guardarDifusion(connection, { autor: user, remitente: user.full_name || "Administración", body });
    if (!resultado.mensajes.length) throw fail("No hay otras personas activas que puedan recibir el mensaje.", 409);
    // Quien escribe ve su mensaje en su campana, ya leído y sin aviso en el teléfono.
    const [propio] = await connection.query(
      `INSERT INTO user_profile_messages (sender_user_id, recipient_user_id, body, titulo, detalle, read_at)
       VALUES (?, ?, ?, 'Enviaste a todo el equipo', ?, CURRENT_TIMESTAMP)`,
      [user.id, user.id, body, body.replace(/\s+/g, " ").slice(0, 200)]
    );
    await connection.query("INSERT INTO difusion_avisos (message_id, difusion_id) VALUES (?, ?)", [propio.insertId, resultado.id]);
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
  resultado.mensajes.forEach(emitProfileMessage);
  await createAuditLog({
    actorUserId: user.id, action: "profile.message_sent", entityType: "difusion", entityId: resultado.id,
    summary: `Mensaje enviado a todo el equipo (${resultado.mensajes.length}).`
  }).catch((error) => console.error("Auditoría de la difusión fallida:", error.message));
  return { enviados: resultado.mensajes.length, ...(await getDifusion(user)) };
};
