// La alerta diaria de los reclamos de servicio atrasados: un solo aviso por persona y día, a la
// campana y como notificación. Reglas en serviciosReclamosRules.js.
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { toEntero } from "./entregasRules.js";
import { emitProfileMessage } from "./profileRealtimeService.js";
import { limiteAtrasados, pushAlerta, textoAlerta, tocaAlerta } from "./serviciosReclamosRules.js";

export const enviarAlertaServicios = async (now = new Date()) => {
  const pool = getPool();
  const { fecha } = jornadaEntregas(now);
  const limite = limiteAtrasados(now);
  const [[[resumen]], [[antiguo]]] = await Promise.all([
    pool.query("SELECT COUNT(*) AS total, COUNT(DISTINCT barrio_codigo) AS barrios FROM servicio_reclamos WHERE estado <> 'RESUELTO' AND created_at < ?", [limite]),
    pool.query("SELECT tipo, barrio_nombre, created_at FROM servicio_reclamos WHERE estado <> 'RESUELTO' AND created_at < ? ORDER BY created_at, id LIMIT 1", [limite])
  ]);
  if (!antiguo) return 0;
  const body = textoAlerta({ total: toEntero(resumen.total), barrios: toEntero(resumen.barrios), antiguo }, now);
  const [usuarios] = await pool.query(
    `SELECT usuario.id FROM app_users usuario
     LEFT JOIN servicio_alertas alerta ON alerta.recipient_user_id = usuario.id AND alerta.jornada = ?
     WHERE usuario.is_active = 1 AND usuario.role IN ('admin', 'reclamos') AND alerta.message_id IS NULL`, [fecha]);
  let enviados = 0;
  for (const { id: destinatario } of usuarios) {
    const conexion = await pool.getConnection();
    try {
      await conexion.beginTransaction();
      // La de ayer ya no dice la verdad: solo queda sin leer la de hoy.
      await conexion.query(
        `UPDATE user_profile_messages mensaje INNER JOIN servicio_alertas alerta ON alerta.message_id = mensaje.id
         SET mensaje.read_at = COALESCE(mensaje.read_at, CURRENT_TIMESTAMP) WHERE alerta.recipient_user_id = ?`, [destinatario]);
      const [{ insertId }] = await conexion.query("INSERT INTO user_profile_messages (recipient_user_id, body) VALUES (?, ?)", [destinatario, body]);
      await conexion.query("INSERT INTO servicio_alertas (message_id, recipient_user_id, jornada) VALUES (?, ?, ?)", [insertId, destinatario, fecha]);
      await conexion.commit();
      emitProfileMessage({ id: insertId, sender_user_id: null, sender_name: "Reclamos de servicio", recipient_user_id: destinatario, body, push: pushAlerta({ total: toEntero(resumen.total), antiguo }, now), servicio_alerta: true, read_at: null, created_at: now.toISOString() });
      enviados += 1;
    } catch (error) {
      await conexion.rollback();
      if (error.code !== "ER_DUP_ENTRY") throw error; // otra copia del servidor ya la mandó
    } finally { conexion.release(); }
  }
  return enviados;
};

export const startServiciosAlerta = () => {
  if (env.useMemoryDb) return undefined;
  let hecha = ""; // con la del día enviada no se vuelve a tocar la base
  let ocupado = false;
  const revisar = async () => {
    const jornada = jornadaEntregas();
    if (ocupado || hecha === jornada.fecha || !tocaAlerta(jornada)) return;
    ocupado = true;
    try { await enviarAlertaServicios(); hecha = jornada.fecha; }
    catch (error) { console.error("Alerta de reclamos de servicio:", error.message); }
    finally { ocupado = false; }
  };
  revisar();
  const reloj = setInterval(revisar, 5 * 60_000);
  reloj.unref();
  return reloj;
};
