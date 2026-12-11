import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { listTelegramChats } from "./telegramChatService.js";

// Cuántas consultas hace cada persona al bot por día. Solo se cuenta: lo que buscó no se guarda.

const ZONA = "America/Tegucigalpa";
const PERIODOS = new Set([7, 14, 30]);
const memoria = [];

export const diaHonduras = (fecha = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" }).format(fecha);

/** Los `cantidad` días que terminan en `hoy`, del más viejo al más nuevo. */
export const ultimosDias = (hoy, cantidad) => {
  const fin = Date.parse(`${hoy}T00:00:00Z`);
  return Array.from({ length: cantidad }, (_, indice) =>
    new Date(fin - (cantidad - 1 - indice) * 86400000).toISOString().slice(0, 10)
  );
};

/** En un grupo cuenta quien escribe, no el grupo. */
export const personaDelMensaje = (message = {}) => {
  const persona = message.from ?? message.chat ?? {};
  return {
    id: String(persona.id ?? ""),
    nombre: String(persona.title || [persona.first_name, persona.last_name].filter(Boolean).join(" ") || "").trim().slice(0, 180)
  };
};

export const registrarConsultaTelegram = async (message, ahora = new Date()) => {
  const { id, nombre } = personaDelMensaje(message);
  if (!id) return;
  const dia = diaHonduras(ahora);
  if (env.useMemoryDb) {
    const fila = memoria.find((item) => item.dia === dia && item.persona_id === id);
    if (fila) Object.assign(fila, { nombre, total: fila.total + 1, ultima_at: ahora.toISOString() });
    else memoria.push({ dia, persona_id: id, nombre, total: 1, ultima_at: ahora.toISOString() });
    return;
  }
  await getPool().query(
    `INSERT INTO telegram_consultas_dia (dia, persona_id, nombre, total) VALUES (?, ?, ?, 1)
     ON DUPLICATE KEY UPDATE total = total + 1, nombre = VALUES(nombre), ultima_at = CURRENT_TIMESTAMP`,
    [dia, id, nombre]
  );
};

/**
 * Tabla persona × día. Los autorizados sin consultas salen en cero; quien consultó y ya
 * no está en la lista de accesos conserva el nombre con que escribió.
 */
export const armarConsultas = ({ filas = [], chats = [], hoy, dias = 7, inicio = null }) => {
  const fechas = ultimosDias(hoy, dias);
  const posicion = new Map(fechas.map((dia, indice) => [dia, indice]));
  const personas = new Map();
  const persona = (id, nombre) => {
    if (!personas.has(id)) {
      personas.set(id, { persona_id: id, nombre: nombre || `Chat ${id}`, por_dia: fechas.map(() => 0), total: 0, hoy: 0, ultima_at: null });
    }
    return personas.get(id);
  };

  for (const chat of chats) {
    if (chat.status === "allowed" && chat.chat_type === "private") persona(String(chat.chat_id), chat.display_name);
  }
  for (const fila of filas) {
    const indice = posicion.get(fila.dia);
    if (indice === undefined) continue;
    const item = persona(String(fila.persona_id), fila.nombre);
    const total = Number(fila.total) || 0;
    item.por_dia[indice] += total;
    item.total += total;
    if (fila.dia === hoy) item.hoy += total;
    if (!item.ultima_at || new Date(fila.ultima_at) > new Date(item.ultima_at)) item.ultima_at = fila.ultima_at;
  }

  const lista = [...personas.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  return {
    hoy,
    inicio,
    dias: fechas,
    por_dia: fechas.map((_, indice) => lista.reduce((suma, item) => suma + item.por_dia[indice], 0)),
    total: lista.reduce((suma, item) => suma + item.total, 0),
    personas: lista
  };
};

export const consultasTelegram = async ({ dias } = {}, ahora = new Date()) => {
  const periodo = PERIODOS.has(Number(dias)) ? Number(dias) : 7;
  const hoy = diaHonduras(ahora);
  const chats = await listTelegramChats();
  if (env.useMemoryDb) {
    const inicio = memoria.map((item) => item.dia).sort()[0] ?? null;
    return armarConsultas({ filas: memoria, chats, hoy, dias: periodo, inicio });
  }
  const pool = getPool();
  const [filas] = await pool.query(
    `SELECT DATE_FORMAT(dia, '%Y-%m-%d') AS dia, persona_id, nombre, total, ultima_at
     FROM telegram_consultas_dia WHERE dia BETWEEN ? AND ?`,
    [ultimosDias(hoy, periodo)[0], hoy]
  );
  const [[primera]] = await pool.query("SELECT DATE_FORMAT(MIN(dia), '%Y-%m-%d') AS inicio FROM telegram_consultas_dia");
  return armarConsultas({ filas, chats, hoy, dias: periodo, inicio: primera?.inicio ?? null });
};
