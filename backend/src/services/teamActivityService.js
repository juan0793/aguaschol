import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { emitToRoles } from "./profileRealtimeService.js";

// Actividad del equipo: lo que hacen en el sistema los usuarios que no son
// administradores, leído de la bitácora (audit_logs). Los administradores lo
// reciben en la campana en tiempo real y lo consultan en "Actividad del equipo".

// Sesiones y chat no son trabajo: no se notifican ni se listan.
export const ACCIONES_EXCLUIDAS = ["auth.login", "auth.logout", "auth.logout_all", "auth.password_changed", "profile.message_sent", "profile.general_message_sent", "profile.achievement_awarded", "report.manager.prepared", "report.manager.pdf_generated", "report.manager.download_requested",
  // Reclamos de servicio: los atiende otro departamento y tienen su propia pantalla.
  "SERVICIO_ANOTADO", "SERVICIO_LLAMADA", "SERVICIO_PENDIENTE", "SERVICIO_EN_ATENCION", "SERVICIO_RESUELTO", "SERVICIO_ELIMINADO",
  // Recordar puede ir a muchos reclamos de una vez: queda en su historial, no en la campana.
  "entrega_reclamo_recordado", "entrega_reclamo_avisado"];

// Lo que cierra un trabajo: suena y sale un aviso emergente. Lo demás solo llega a la campana.
export const FINALES = new Set([
  "banco_clandestinos.sent_to_ficha",
  "banco_clandestinos.discarded",
  "inspeccion.finalized",
  "technical_report.created",
  "transport.route_completed",
  "LOTE_CERRADO",
  "DOCUMENTO_REENTREGADO"
]);
export const esFinal = (action, details) =>
  FINALES.has(action) || (action === "inmueble.state_changed" && ["regularized", "discarded"].includes(details?.next));

// Áreas del sistema, para filtrar. Cada una se reconoce por el prefijo de la acción o el tipo de entidad.
export const CATEGORIAS = {
  fichas: { label: "Fichas y banco", acciones: ["inmueble.", "banco_clandestinos.", "technical_report.", "field_findings."] },
  inspecciones: { label: "Inspecciones", acciones: ["inspeccion."] },
  entregas: { label: "Entregas", entidades: ["entrega"], acciones: ["entrega_reparto"] },
  campo: { label: "GPS y planos", acciones: ["map_point.", "transport.", "plano."] },
  padron: { label: "Padrón y barrios", acciones: ["padron", "barrio_code."] }
};
export const categoriaDe = (action = "", entityType = "") => {
  for (const [key, { acciones = [], entidades = [] }] of Object.entries(CATEGORIAS)) {
    if (entidades.includes(entityType) || acciones.some((prefijo) => action.startsWith(prefijo))) return key;
  }
  return "otros";
};

const parseDetails = (value) => {
  if (!value) return null;
  if (typeof value === "object") return value;
  try { return JSON.parse(value); } catch { return null; }
};

// Sección de Control de entregas de las acciones que no son de un lote ni de un documento.
const SECCIONES_ENTREGAS = [
  [/^EXCLUSION/, "exclusiones"], [/^SOLAR/, "solares"], [/^REPORTE_/, "reportes"], [/^PERSONAL_/, "personal"],
  [/^(?:PLAN_BARRIOS|CICLO_)/, "resumen"], [/^entrega_total_barrio/, "cuadre"], [/^entrega_reparto/, "reparto"]
];

// A dónde lleva cada evento en la app (lo resuelve el frontend).
const enlaceDe = (row, details) => {
  if (row.entity_type === "inmueble" && Number(row.entity_id) > 0) return { view: "records", fichaId: Number(row.entity_id) };
  if (row.entity_type === "inspeccion") return { view: "inspecciones", ...(Number(row.entity_id) > 0 ? { inspeccionId: Number(row.entity_id) } : {}) };
  if (row.entity_type === "entrega" && String(row.action).startsWith("entrega_reclamo")) return { view: "reclamos", ...(Number(row.entity_id) > 0 ? { reclamoId: Number(row.entity_id) } : {}) };
  // El documento, y no su lote; uno eliminado ya no se puede abrir.
  if (Number(details?.no_entregada_id) > 0 && row.action !== "DOCUMENTO_PENDIENTE_ELIMINADO") return { view: "entregas", documentoId: Number(details.no_entregada_id) };
  if (row.action === "LOTE_ELIMINADO") return { view: "entregas", seccion: "historial" };
  if (row.entity_type === "entrega" && String(row.action).startsWith("LOTE_") && Number(row.entity_id) > 0) return { view: "entregas", loteId: Number(row.entity_id) };
  if (row.entity_type === "banco_clandestinos") return { view: "banco" };
  if (details?.lote_id) return { view: "entregas", loteId: Number(details.lote_id) };
  if (row.entity_type === "entrega" || String(row.action).startsWith("entrega_reparto")) {
    const seccion = SECCIONES_ENTREGAS.find(([patron]) => patron.test(row.action))?.[1];
    return { view: "entregas", ...(seccion ? { seccion } : {}) };
  }
  if (row.entity_type === "technical_report") return { view: "records" };
  if (row.entity_type === "map_point") {
    const punto = row.action !== "map_point.deleted" && Number(row.entity_id);
    const creado = new Date(row.created_at);
    // Su jornada; en los registros viejos, el día en que se anotó.
    const jornada = details?.diary_date || (Number.isNaN(creado.getTime()) ? "" : creado.toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" }));
    return { view: "map", ...(punto > 0 ? { puntoId: punto, jornada } : {}) };
  }
  if (/^planos_/.test(row.entity_type || "")) return { view: "planos" };
  if (row.entity_type === "barrio_code") return { view: "barrioCodes" };
  return null;
};

export const mapActividad = (row) => {
  const details = parseDetails(row.details_json);
  return {
    id: Number(row.id),
    actor_id: row.actor_user_id == null ? null : Number(row.actor_user_id),
    actor_name: row.actor_name || row.actor_name_snapshot || "Usuario",
    actor_role: row.actor_role || "",
    action: row.action,
    categoria: categoriaDe(row.action, row.entity_type),
    summary: row.summary || row.action,
    entity_type: row.entity_type,
    entity_id: row.entity_id,
    final: esFinal(row.action, details),
    enlace: enlaceDe(row, details),
    created_at: row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at
  };
};

// Se llama desde createAuditLog: si quien actuó no es admin y la acción cuenta,
// se avisa en vivo a los administradores conectados. Nunca rompe la bitácora.
export const notificarActividad = ({ id, actor, action, entityType, entityId, summary, details }) => {
  try {
    if (!actor || actor.role === "admin" || ACCIONES_EXCLUIDAS.includes(action)) return;
    const actividad = mapActividad({
      id, actor_user_id: actor.id, actor_name: actor.full_name, actor_role: actor.role, action,
      entity_type: entityType, entity_id: String(entityId ?? ""), summary, details_json: details, created_at: new Date()
    });
    emitToRoles({ type: "team.activity", activity: actividad }, ["admin"]);
  } catch (error) {
    console.error("No se pudo notificar la actividad del equipo:", error.message);
  }
};

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value) => String(value ?? "").trim();
const fecha = (value) => (/^\d{4}-\d{2}-\d{2}$/.test(clean(value)) ? clean(value) : "");

// Los días se cuentan en la hora de quien mira (tz = minutos de getTimezoneOffset,
// Honduras = 360). Sin tz se usa la hora de la base, como antes.
const tzMinutos = (value) => {
  const minutos = Number(value);
  return clean(value) !== "" && Number.isFinite(minutos) && Math.abs(minutos) <= 840 ? minutos : null;
};
// Inicio (o fin) del día local como instante; mysql2 lo pasa a la hora de la base.
const limiteDia = (dia, tz, fin = false) => {
  const [y, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) + tz * 60000 + (fin ? 86400000 - 1000 : 0));
};
const diaLocal = (instante, tz) => new Date(instante.getTime() - tz * 60000).toISOString().slice(0, 10);

// El tablero de la pantalla: acciones y trabajos cerrados de cada persona por día (por hora si es
// un solo día) y por área, sin los filtros de persona ni de área: esos los aplica el navegador.
export const crearTablero = ({ por, tz }) => {
  const celdas = new Map();
  return {
    sumar(row) {
      const instante = new Date(row.created_at);
      const local = new Date(instante.getTime() - (tz ?? instante.getTimezoneOffset()) * 60000).toISOString();
      const t = por === "hora" ? String(Number(local.slice(11, 13))) : local.slice(0, 10);
      const area = categoriaDe(row.action, row.entity_type);
      const llave = `${row.actor_user_id}|${t}|${area}`;
      const celda = celdas.get(llave) || { id: Number(row.actor_user_id), t, area, n: 0, cerrados: 0 };
      celda.n += 1;
      if (esFinal(row.action, parseDetails(row.details_json))) celda.cerrados += 1;
      celdas.set(llave, celda);
    },
    salida: () => ({ por, celdas: [...celdas.values()] })
  };
};

const filtroCategoria = (categoria) => {
  if (categoria === "otros") {
    const todas = Object.values(CATEGORIAS);
    const prefijos = todas.flatMap(({ acciones = [] }) => acciones);
    const entidades = todas.flatMap(({ entidades = [] }) => entidades);
    return { sql: `NOT (${[...prefijos.map(() => "audit_logs.action LIKE ?"), ...entidades.map(() => "audit_logs.entity_type = ?")].join(" OR ")})`, params: [...prefijos.map((p) => `${p}%`), ...entidades] };
  }
  const def = CATEGORIAS[categoria];
  if (!def) return null;
  const partes = [...(def.acciones || []).map(() => "audit_logs.action LIKE ?"), ...(def.entidades || []).map(() => "audit_logs.entity_type = ?")];
  return { sql: `(${partes.join(" OR ")})`, params: [...(def.acciones || []).map((p) => `${p}%`), ...(def.entidades || [])] };
};

/**
 * Lista la actividad del equipo (más reciente primero) con un resumen por persona
 * del periodo y cuántos eventos no ha visto este administrador.
 * filtros: { actor, categoria, desde, hasta (YYYY-MM-DD), tz, pagina (numerada, desde 1),
 *   antes (id, para la campana), limit }. Con resumen devuelve además el total y
 *   cuántas acciones hubo cada día (el índice por día de la pantalla).
 */
export const listTeamActivity = async (filtros = {}, user) => {
  if (!["admin", "gerente"].includes(user?.role)) throw fail("Solo administración ve la actividad del equipo.", 403);
  const limit = Math.min(Math.max(Number(filtros.limit) || 50, 1), 200);
  if (env.useMemoryDb) return { items: [], tecnicos: [], total: 0, dias: [], tablero: { por: "dia", celdas: [] }, pagina: 1, por_pagina: limit, unread: 0, seen_at: null, categorias: Object.fromEntries(Object.entries(CATEGORIAS).map(([key, { label }]) => [key, label])), has_more: false };

  const where = ["audit_logs.actor_user_id IS NOT NULL", "app_users.role <> 'admin'", "audit_logs.action NOT IN (?)"];
  const params = [ACCIONES_EXCLUIDAS];
  const desde = fecha(filtros.desde);
  const hasta = fecha(filtros.hasta);
  const tz = tzMinutos(filtros.tz);
  if (desde) { where.push("audit_logs.created_at >= ?"); params.push(tz == null ? `${desde} 00:00:00` : limiteDia(desde, tz)); }
  if (hasta) { where.push("audit_logs.created_at <= ?"); params.push(tz == null ? `${hasta} 23:59:59` : limiteDia(hasta, tz, true)); }
  const periodoWhere = [...where];
  const periodoParams = [...params];
  if (Number(filtros.actor) > 0) { where.push("audit_logs.actor_user_id = ?"); params.push(Number(filtros.actor)); }
  const categoria = filtroCategoria(clean(filtros.categoria));
  if (categoria) { where.push(categoria.sql); params.push(...categoria.params); }
  // hitos=1: solo trabajos cerrados (inspección finalizada, lote cerrado...), lo que sigue Gerencia.
  const soloHitos = clean(filtros.hitos) === "1";
  if (soloHitos) { where.push("audit_logs.action IN (?)"); params.push([...FINALES]); }
  const listaWhere = [...where];
  const listaParams = [...params];
  if (Number(filtros.antes) > 0) { listaWhere.push("audit_logs.id < ?"); listaParams.push(Number(filtros.antes)); }
  const pagina = Math.max(Math.floor(Number(filtros.pagina)) || 1, 1);
  const offset = Number(filtros.antes) > 0 ? 0 : (pagina - 1) * limit;

  const pool = getPool();
  const base = "FROM audit_logs JOIN app_users ON app_users.id = audit_logs.actor_user_id";
  // La campana solo pide lo último (resumen=0): se omite el resumen por persona.
  const conResumen = clean(filtros.resumen) !== "0";
  const [[rows], [personas], [horas], [[seen]]] = await Promise.all([
    pool.query(
      `SELECT audit_logs.*, COALESCE(app_users.full_name, app_users.username) AS actor_name, app_users.role AS actor_role
       ${base} WHERE ${listaWhere.join(" AND ")} ORDER BY audit_logs.id DESC LIMIT ? OFFSET ?`,
      [...listaParams, limit + 1, offset]
    ),
    conResumen ? pool.query(
      // El detalle pesa varios KB por fila y solo decide si un cambio de etapa cerró el trabajo.
      `SELECT audit_logs.actor_user_id, COALESCE(app_users.full_name, app_users.username) AS nombre, app_users.role AS rol, audit_logs.action, audit_logs.entity_type,
         IF(audit_logs.action = 'inmueble.state_changed', audit_logs.details_json, NULL) AS details_json,
         audit_logs.created_at >= CURRENT_DATE AS es_hoy, audit_logs.created_at
       ${base} WHERE ${periodoWhere.join(" AND ")} ORDER BY audit_logs.id DESC LIMIT 5000`,
      periodoParams
    ) : [[]],
    // Por hora y no por día: así cada hora cae en el día local de quien mira.
    conResumen ? pool.query(
      `SELECT DATE_FORMAT(audit_logs.created_at, '%Y-%m-%d %H:00:00') AS hora, COUNT(*) AS acciones
       ${base} WHERE ${where.join(" AND ")} GROUP BY hora ORDER BY hora DESC`,
      params
    ) : [[]],
    pool.query("SELECT team_activity_seen_at FROM app_users WHERE id = ? LIMIT 1", [user.id])
  ]);
  const seenAt = seen?.team_activity_seen_at || null;
  // Sin vistas previas se cuentan solo los últimos 7 días, no toda la historia.
  const desdeNoLeidos = seenAt || new Date(Date.now() - 7 * 86400000);
  const [[{ unread }]] = await pool.query(
    `SELECT COUNT(*) AS unread ${base} WHERE app_users.role <> 'admin' AND audit_logs.action NOT IN (?) AND audit_logs.created_at > ?${soloHitos ? " AND audit_logs.action IN (?)" : ""}`,
    [ACCIONES_EXCLUIDAS, desdeNoLeidos, ...(soloHitos ? [[...FINALES]] : [])]
  );

  // Resumen por persona del periodo (sin el filtro de persona ni de área).
  const hoyLocal = tz == null ? "" : diaLocal(new Date(), tz);
  const porPersona = new Map();
  const tablero = crearTablero({ por: desde && desde === hasta ? "hora" : "dia", tz });
  for (const row of personas) {
    const id = Number(row.actor_user_id);
    tablero.sumar(row);
    const entry = porPersona.get(id) || { id, nombre: row.nombre, rol: row.rol, total: 0, hoy: 0, finalizados: 0, ultima: null };
    entry.total += 1;
    if (tz == null ? Number(row.es_hoy) : diaLocal(new Date(row.created_at), tz) === hoyLocal) entry.hoy += 1;
    if (esFinal(row.action, parseDetails(row.details_json))) entry.finalizados += 1;
    if (!entry.ultima) entry.ultima = row.created_at instanceof Date ? row.created_at.toISOString() : row.created_at;
    porPersona.set(id, entry);
  }

  // Índice por día: la hora sale en la hora de la base, que mysql2 lee como hora local del servidor.
  const porDia = new Map();
  for (const { hora, acciones } of horas) {
    const instante = new Date(String(hora).replace(" ", "T"));
    const dia = tz == null ? String(hora).slice(0, 10) : diaLocal(instante, tz);
    porDia.set(dia, (porDia.get(dia) || 0) + Number(acciones));
  }
  const dias = [...porDia.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([dia, acciones]) => ({ dia, acciones }));

  return {
    items: rows.slice(0, limit).map(mapActividad),
    has_more: rows.length > limit,
    ...(conResumen ? { total: dias.reduce((sum, item) => sum + item.acciones, 0), dias, tablero: tablero.salida(), pagina, por_pagina: limit } : {}),
    tecnicos: [...porPersona.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es")),
    unread: Number(unread || 0),
    seen_at: seenAt instanceof Date ? seenAt.toISOString() : seenAt,
    categorias: Object.fromEntries(Object.entries(CATEGORIAS).map(([key, { label }]) => [key, label]))
  };
};

// El administrador ya vio la actividad hasta ahora: la campana vuelve a cero.
export const markTeamActivitySeen = async (user) => {
  if (!["admin", "gerente"].includes(user?.role)) throw fail("Solo administración y Gerencia ven la actividad del equipo.", 403);
  if (env.useMemoryDb) return { seen_at: new Date().toISOString() };
  await getPool().query("UPDATE app_users SET team_activity_seen_at = CURRENT_TIMESTAMP WHERE id = ?", [user.id]);
  return { seen_at: new Date().toISOString() };
};
