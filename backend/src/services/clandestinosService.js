import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { createAuditLog } from "./auditService.js";
import { getById, listInmuebles } from "./inmuebleService.js";
import { saveUploadedPhoto } from "./fileStorageService.js";
import { compareAlcaldiaWithAguas, getMasterRecordsForImport } from "./claveLookupService.js";
import { likeValue } from "../utils/normalize.js";
import { computeFechaLimite, etiquetaPlazo, normalizePlazo, parseIsoDate, toIsoDate } from "../utils/avisoPlazo.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";

export const FICHA_STATES = ["draft", "pending", "visit", "confirmed", "regularization", "regularized", "discarded"];
export const REPORT_STATES = ["new", "review", "info_requested", "approved", "linked", "duplicate", "discarded"];
export const FICHA_TRANSITIONS = { draft: ["pending"], pending: ["visit", "discarded"], visit: ["pending", "confirmed", "discarded"], confirmed: ["regularization"], regularization: ["confirmed", "regularized"], regularized: [], discarded: ["pending"] };
export const REPORT_TRANSITIONS = { new: ["review"], review: ["info_requested", "approved", "duplicate", "discarded"], info_requested: ["review", "discarded"], approved: ["linked", "duplicate", "discarded"], linked: [], duplicate: [], discarded: [] };

const memoryReports = [];
const memoryHistory = [];
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value) => String(value ?? "").trim();
const servicesJson = (value) => JSON.stringify(value && typeof value === "object" ? value : {});
const parseJson = (value, fallback = {}) => {
  try { return typeof value === "string" ? JSON.parse(value) : value || fallback; } catch { return fallback; }
};
const mapReport = (row) => ({ ...row, services: parseJson(row.servicios_json), evidences: row.evidences || [] });
const canReview = (user) => ["admin", "operator"].includes(user?.role);

export const getClandestinosConfig = (user) => ({
  ficha_states: FICHA_STATES,
  ficha_transitions: FICHA_TRANSITIONS,
  report_states: REPORT_STATES,
  report_transitions: REPORT_TRANSITIONS,
  discard_reasons: ["No corresponde a inmueble clandestino", "Dirección inexistente", "Registro duplicado", "Sin evidencia suficiente"],
  print_templates: ["technical_sheet", "notice", "inspection_order", "evidences", "batch_list"],
  permissions: {
    can_create_report: ["admin", "operator", "validadora_campo"].includes(user?.role),
    can_review_report: canReview(user),
    can_manage_ficha_state: canReview(user),
    can_confirm_or_regularize: user?.role === "admin",
    can_discard: user?.role === "admin",
    can_manage_configuration: user?.role === "admin",
    // Solo administración ve todo el banco, lo verifica y lo reparte; cada técnico
    // (operador o validadora) solo ve y trabaja lo que le asignaron.
    can_process_banco: user?.role === "admin",
    can_import_banco: user?.role === "admin",
    can_assign_banco: user?.role === "admin",
    // La validadora de campo solo trabaja lo que le asignaron.
    can_work_assigned_banco: ["admin", "operator", "validadora_campo"].includes(user?.role)
  }
});

const FICHA_LIST_FIELDS = [
  "id",
  "clave_catastral",
  "abonado",
  "nombre_catastral",
  "inquilino",
  "barrio_colonia",
  "identidad",
  "telefono",
  "accion_inspeccion",
  "situacion_inmueble",
  "tendencia_inmueble",
  "uso_suelo",
  "actividad",
  "codigo_sector",
  "comentarios",
  "estado_padron",
  "clave_alcaldia",
  "nombre_alcaldia",
  "barrio_alcaldia",
  "conexion_agua",
  "conexion_alcantarillado",
  "recoleccion_desechos",
  "foto_path",
  "fecha_aviso",
  "firmante_aviso",
  "cargo_firmante",
  "aviso_plazo_tipo",
  "aviso_plazo_valor",
  "fecha_limite_aviso",
  "aviso_instrucciones",
  "aviso_impreso_at",
  "levantamiento_datos",
  "analista_datos",
  "estado_operativo",
  "printed_at",
  "observaciones_internas",
  "created_at",
  "updated_at"
];

const serviceStatsFromRows = (rows = []) => rows.reduce((stats, item) => {
  const agua = item.conexion_agua === "Si";
  const alcantarillado = item.conexion_alcantarillado === "Si";
  stats.total += 1;
  if (agua) stats.agua_potable += 1;
  if (alcantarillado) stats.aguas_residuales += 1;
  if ([item.conexion_agua,item.conexion_alcantarillado].includes("Por verificar")) return stats;
  if (agua && alcantarillado) stats.ambos += 1;
  else if (agua) stats.solo_agua += 1;
  else if (alcantarillado) stats.solo_aguas_residuales += 1;
  else stats.ninguno += 1;
  return stats;
}, { total: 0, agua_potable: 0, aguas_residuales: 0, ambos: 0, solo_agua: 0, solo_aguas_residuales: 0, ninguno: 0 });

// Lo que el Tablero y el Mapa de operaciones consultan cada minuto: cuántas fichas hay por
// etapa y las fechas de las abiertas (con ellas la pantalla calcula las vencidas).
const CAMPOS_PLAZO = ["id", "estado_operativo", "estado_padron", "aviso_plazo_tipo", "fecha_limite_aviso", "fecha_aviso", "created_at", "clave_catastral", "barrio_colonia"];
export const resumenClandestinosFichas = async () => {
  let counts;
  let abiertas;
  const cerrada = (item) => ["regularized", "discarded"].includes(item.estado_operativo);
  if (env.useMemoryDb) {
    const todas = await listInmuebles({ query: "", archived: false });
    counts = Object.fromEntries(FICHA_STATES.map((key) => [key, todas.filter((item) => (item.estado_operativo || "pending") === key).length]));
    abiertas = todas.filter((item) => !cerrada(item));
  } else {
    const [[conteo], [filas]] = await Promise.all([
      getPool().query("SELECT COALESCE(estado_operativo, 'pending') AS estado, COUNT(*) AS total FROM inmuebles_clandestinos WHERE archived_at IS NULL GROUP BY COALESCE(estado_operativo, 'pending')"),
      getPool().query(`SELECT ${CAMPOS_PLAZO.join(", ")} FROM inmuebles_clandestinos WHERE archived_at IS NULL AND COALESCE(estado_operativo, 'pending') NOT IN ('regularized','discarded') ORDER BY id DESC LIMIT 2000`)
    ]);
    counts = Object.fromEntries(FICHA_STATES.map((key) => [key, Number(conteo.find((fila) => fila.estado === key)?.total || 0)]));
    abiertas = filas;
  }
  return { counts, items: abiertas.map(({ clave_catastral, ...item }) => ({
    ...Object.fromEntries(CAMPOS_PLAZO.filter((campo) => campo !== "clave_catastral").map((campo) => [campo, item[campo] ?? null])),
    // Solo el código del barrio, para ubicarla en el plano del Tablero.
    codigo_barrio: codigoBarrioDeClave(clave_catastral)
  })) };
};

export const listClandestinosFichas = async ({ query = "", state = "", barrio = "", page = 1, limit = 15 } = {}) => {
  query = clean(query); state = clean(state); barrio = clean(barrio);
  const safeLimit = Math.min(Math.max(Number(limit) || 15, 5), 500);
  const requestedPage = Math.max(Number(page) || 1, 1);

  if (env.useMemoryDb) {
    const all = await listInmuebles({ query, archived: false });
    const filtered = all.filter((item) =>
      (!state || (item.estado_operativo || "pending") === state) &&
      (!barrio || clean(item.barrio_colonia).toLowerCase() === barrio.toLowerCase())
    );
    const totalPages = Math.max(1, Math.ceil(filtered.length / safeLimit));
    const currentPage = Math.min(requestedPage, totalPages);
    const start = (currentPage - 1) * safeLimit;
    const counts = FICHA_STATES.reduce((result, key) => {
      result[key] = all.filter((item) => (item.estado_operativo || "pending") === key).length;
      return result;
    }, {});
    return { items: filtered.slice(start, start + safeLimit), total: filtered.length, page: currentPage, total_pages: totalPages, counts, service_stats: serviceStatsFromRows(filtered) };
  }

  const pool = getPool();
  const searchWhere = "archived_at IS NULL AND (? = '' OR clave_catastral LIKE ? OR abonado LIKE ? OR barrio_colonia LIKE ?)";
  const searchParams = [query, likeValue(query), likeValue(query), likeValue(query)];
  const filteredWhere = `${searchWhere} AND (? = '' OR COALESCE(estado_operativo, 'pending') = ?) AND (? = '' OR barrio_colonia = ?)`;
  const filteredParams = [...searchParams, state, state, barrio, barrio];
  const [[countRows], [totalRows], [items], [serviceStatsRows]] = await Promise.all([
    pool.query(`SELECT COALESCE(estado_operativo, 'pending') AS estado_operativo, COUNT(*) AS total FROM inmuebles_clandestinos WHERE ${searchWhere} GROUP BY COALESCE(estado_operativo, 'pending')`, searchParams),
    pool.query(`SELECT COUNT(*) AS total FROM inmuebles_clandestinos WHERE ${filteredWhere}`, filteredParams),
    pool.query(
      `SELECT ${FICHA_LIST_FIELDS.join(", ")} FROM inmuebles_clandestinos WHERE ${filteredWhere} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...filteredParams, safeLimit, (requestedPage - 1) * safeLimit]
    ),
    pool.query(
      `SELECT
         COUNT(*) AS total,
         SUM(CASE WHEN conexion_agua = 'Si' THEN 1 ELSE 0 END) AS agua_potable,
         SUM(CASE WHEN conexion_alcantarillado = 'Si' THEN 1 ELSE 0 END) AS aguas_residuales,
         SUM(CASE WHEN conexion_agua = 'Si' AND conexion_alcantarillado = 'Si' THEN 1 ELSE 0 END) AS ambos,
         SUM(CASE WHEN conexion_agua = 'Si' AND conexion_alcantarillado = 'No' THEN 1 ELSE 0 END) AS solo_agua,
         SUM(CASE WHEN conexion_agua = 'No' AND conexion_alcantarillado = 'Si' THEN 1 ELSE 0 END) AS solo_aguas_residuales,
         SUM(CASE WHEN conexion_agua = 'No' AND conexion_alcantarillado = 'No' THEN 1 ELSE 0 END) AS ninguno
       FROM inmuebles_clandestinos WHERE ${filteredWhere}`,
      filteredParams
    )
  ]);
  const service_stats = Object.fromEntries(Object.entries(serviceStatsRows[0] || {}).map(([key, value]) => [key, Number(value || 0)]));
  const total = Number(totalRows[0]?.total || 0);
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const currentPage = Math.min(requestedPage, totalPages);
  if (currentPage !== requestedPage && total) {
    const [pageRows] = await pool.query(
      `SELECT ${FICHA_LIST_FIELDS.join(", ")} FROM inmuebles_clandestinos WHERE ${filteredWhere} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`,
      [...filteredParams, safeLimit, (currentPage - 1) * safeLimit]
    );
    return {
      items: pageRows,
      total,
      page: currentPage,
      total_pages: totalPages,
      counts: Object.fromEntries(FICHA_STATES.map((key) => [key, Number(countRows.find((row) => (row.estado_operativo || "pending") === key)?.total || 0)])),
      service_stats
    };
  }
  return {
    items,
    total,
    page: currentPage,
    total_pages: totalPages,
    counts: Object.fromEntries(FICHA_STATES.map((key) => [key, Number(countRows.find((row) => (row.estado_operativo || "pending") === key)?.total || 0)])),
    service_stats
  };
};

// ---------------------------------------------------------------------------
// Ritmo de trabajo: fichas por día, semana, mes o año de levantamiento (creación).
// Los días se cuentan en hora de Honduras (UTC-6, sin horario de verano), no en
// la del servidor de base de datos, que en producción puede estar en UTC.
const HN_OFFSET_MS = 6 * 3600000;
export const RITMO_GRANULARIDADES = ["dia", "semana", "mes", "anio"];
export const fechaHonduras = (value) => new Date(new Date(value).getTime() - HN_OFFSET_MS).toISOString().slice(0, 10);
const sumarDias = (iso, dias) => new Date(Date.parse(`${iso}T00:00:00Z`) + dias * 86400000).toISOString().slice(0, 10);
// Lunes de la semana del día dado (semana de lunes a domingo).
export const lunesDe = (iso) => sumarDias(iso, -((new Date(`${iso}T00:00:00Z`).getUTCDay() + 6) % 7));
export const periodoDe = (iso, granularidad) => granularidad === "semana" ? lunesDe(iso) : granularidad === "mes" ? iso.slice(0, 7) : granularidad === "anio" ? iso.slice(0, 4) : iso;

// Periodos a mostrar, del más viejo al de hoy: 30 días, 16 semanas, 12 meses o todos los años con fichas.
export const periodosRitmo = (granularidad, hoy, primerAnio) => {
  if (granularidad === "semana") { const lunes = lunesDe(hoy); return Array.from({ length: 16 }, (_, i) => sumarDias(lunes, (i - 15) * 7)); }
  if (granularidad === "mes") {
    const [anio, mes] = hoy.split("-").map(Number);
    return Array.from({ length: 12 }, (_, i) => { const fecha = new Date(Date.UTC(anio, mes - 1 - (11 - i), 1)); return fecha.toISOString().slice(0, 7); });
  }
  if (granularidad === "anio") { const actual = Number(hoy.slice(0, 4)); const desde = Math.min(primerAnio || actual, actual); return Array.from({ length: actual - desde + 1 }, (_, i) => String(desde + i)); }
  return Array.from({ length: 30 }, (_, i) => sumarDias(hoy, i - 29));
};

/**
 * filas: [{ created_at, estado, barrio }] ya filtradas. Devuelve la serie del
 * periodo (con ceros donde no hubo fichas), totales de hoy/semana/mes/año y los
 * barrios con más fichas.
 */
export const resumirRitmo = (filas = [], granularidad = "dia", ahora = new Date()) => {
  granularidad = RITMO_GRANULARIDADES.includes(granularidad) ? granularidad : "dia";
  const hoy = fechaHonduras(ahora);
  const dias = filas.filter((fila) => fila.created_at).map((fila) => ({ ...fila, dia: fechaHonduras(fila.created_at) }));
  const primerAnio = dias.reduce((min, fila) => Math.min(min, Number(fila.dia.slice(0, 4))), Number(hoy.slice(0, 4)));
  const periodos = periodosRitmo(granularidad, hoy, primerAnio);
  const porPeriodo = new Map(periodos.map((periodo) => [periodo, { periodo, total: 0, etapas: {} }]));
  const barrios = new Map();
  const totales = { hoy: 0, semana: 0, mes: 0, anio: 0, total: dias.length };
  const semanaActual = lunesDe(hoy);
  for (const fila of dias) {
    const punto = porPeriodo.get(periodoDe(fila.dia, granularidad));
    if (punto) { punto.total += 1; punto.etapas[fila.estado] = (punto.etapas[fila.estado] || 0) + 1; }
    if (fila.dia === hoy) totales.hoy += 1;
    if (fila.dia >= semanaActual && fila.dia <= hoy) totales.semana += 1;
    if (fila.dia.slice(0, 7) === hoy.slice(0, 7)) totales.mes += 1;
    if (fila.dia.slice(0, 4) === hoy.slice(0, 4)) totales.anio += 1;
    const barrio = String(fila.barrio || "").trim() || "Sin barrio";
    barrios.set(barrio, (barrios.get(barrio) || 0) + 1);
  }
  const serie = [...porPeriodo.values()];
  const conFichas = serie.filter((punto) => punto.total > 0);
  return {
    granularidad,
    hoy,
    serie,
    promedio: conFichas.length ? Math.round((conFichas.reduce((sum, punto) => sum + punto.total, 0) / conFichas.length) * 10) / 10 : 0,
    totales,
    barrios: [...barrios.entries()].map(([barrio, total]) => ({ barrio, total })).sort((a, b) => b.total - a.total || a.barrio.localeCompare(b.barrio, "es")).slice(0, 6)
  };
};

export const ritmoClandestinosFichas = async ({ query = "", state = "", barrio = "", granularidad = "dia" } = {}) => {
  query = clean(query); state = clean(state); barrio = clean(barrio);
  if (env.useMemoryDb) {
    const all = await listInmuebles({ query, archived: false });
    const filas = all
      .filter((item) => (!state || (item.estado_operativo || "pending") === state) && (!barrio || clean(item.barrio_colonia).toLowerCase() === barrio.toLowerCase()))
      .map((item) => ({ created_at: item.created_at, estado: item.estado_operativo || "pending", barrio: item.barrio_colonia }));
    return resumirRitmo(filas, granularidad);
  }
  const searchWhere = "archived_at IS NULL AND (? = '' OR clave_catastral LIKE ? OR abonado LIKE ? OR barrio_colonia LIKE ?)";
  const filteredWhere = `${searchWhere} AND (? = '' OR COALESCE(estado_operativo, 'pending') = ?) AND (? = '' OR barrio_colonia = ?)`;
  const params = [query, likeValue(query), likeValue(query), likeValue(query), state, state, barrio, barrio];
  const [rows] = await getPool().query(
    `SELECT created_at, COALESCE(estado_operativo, 'pending') AS estado, barrio_colonia AS barrio FROM inmuebles_clandestinos WHERE ${filteredWhere}`,
    params
  );
  return resumirRitmo(rows, granularidad);
};

export const summarizePadronComparison = (rows = []) => ({
  total: rows.length,
  both: rows.filter((row) => row.appears_in_aguas && row.appears_in_alcaldia).length,
  alcaldia_only: rows.filter((row) => !row.appears_in_aguas && row.appears_in_alcaldia).length,
  aguas_only: rows.filter((row) => row.appears_in_aguas && !row.appears_in_alcaldia).length,
  neither: rows.filter((row) => !row.appears_in_aguas && !row.appears_in_alcaldia).length
});

export const compareClandestinosFichas = async (ids = []) => {
  const selected = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter(Number.isInteger))];
  if (!selected.length) throw fail("Selecciona al menos una ficha para comparar.");
  if (selected.length > 500) throw fail("La comparacion admite hasta 500 fichas por lote.", 413);
  const records = (await Promise.all(selected.map((id) => getById(id, { includeArchived: false })))).filter(Boolean);
  const canonical = (value) => clean(value).replace(/\D/g, "");
  const aguas = getMasterRecordsForImport();
  const comparison = await compareAlcaldiaWithAguas();
  const alcaldia = [...(comparison.candidates || []), ...(comparison.matched_by_base || []), ...(comparison.matched_exact || [])];
  const aguasByKey = new Map(aguas.flatMap((row) => [[canonical(row.clave_catastral), row], [clean(row.abonado), row]]).filter(([key]) => key));
  const alcaldiaByKey = new Map(alcaldia.flatMap((row) => [[canonical(row.clave_catastral), row], [canonical(row.clave_aguas_formato), row]]).filter(([key]) => key));
  const rows = records.map((record) => {
    const aguasMatch = aguasByKey.get(canonical(record.clave_catastral)) || aguasByKey.get(clean(record.abonado)) || null;
    const alcaldiaMatch = alcaldiaByKey.get(canonical(aguasMatch?.clave_catastral || record.clave_catastral)) || null;
    return {
      id: record.id,
      clave_catastral: aguasMatch?.clave_catastral || record.clave_catastral,
      abonado: aguasMatch?.abonado || record.abonado,
      nombre: alcaldiaMatch?.nombre || record.nombre_catastral || record.inquilino || "",
      barrio: record.barrio_colonia || alcaldiaMatch?.caserio || alcaldiaMatch?.direccion || "",
      appears_in_aguas: Boolean(aguasMatch || alcaldiaMatch?.exists_in_aguas),
      appears_in_alcaldia: Boolean(alcaldiaMatch)
    };
  });
  return {
    rows,
    summary: summarizePadronComparison(rows)
  };
};

// ---------- Avisos en lote: plazo, fichas frescas y avisos impresos ----------
const LOTE_MAX = 500;
const idsDelLote = (ids, verbo) => {
  const selected = [...new Set((Array.isArray(ids) ? ids : []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  if (!selected.length) throw fail(`Selecciona al menos una ficha para ${verbo}.`);
  if (selected.length > LOTE_MAX) throw fail(`El lote admite hasta ${LOTE_MAX} fichas.`, 413);
  return selected;
};
const fichasActivas = async (ids) => {
  const records = await Promise.all(ids.map((id) => getById(id, { includeArchived: false })));
  return { found: records.filter(Boolean), skipped: ids.filter((id, index) => !records[index]).map((id) => ({ id, reason: "archivada o no encontrada" })) };
};

// Fichas completas y al día, en el orden pedido (para imprimir lo que hay en la base,
// no lo que quedó en la selección de la bandeja).
export const getFichasByIds = async (ids = [], user) => {
  if (!canReview(user) && user?.role !== "gerente") throw fail("Tu rol no puede consultar fichas en lote.", 403);
  const selected = idsDelLote(ids, "consultar");
  const { found, skipped } = await fichasActivas(selected);
  return { items: found, skipped };
};

// Fecha del aviso, plazo, firma e indicación para varias fichas a la vez. El
// destinatario no se toca: cada aviso va a nombre de su abonado.
export const setAvisoLote = async (payload = {}, user) => {
  if (!canReview(user)) throw fail("Tu rol no puede preparar avisos.", 403);
  const ids = idsDelLote(payload.ids, "preparar avisos");
  const fechaAviso = String(payload.fecha_aviso ?? "").slice(0, 10);
  const base = parseIsoDate(fechaAviso);
  if (!base) throw fail("La fecha del aviso no es válida.");
  const hoy = new Date();
  const maxAviso = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 30);
  if (base > maxAviso) throw fail("La fecha del aviso no puede pasar de 30 días desde hoy.");
  const plazo = normalizePlazo(payload.plazo);
  if (!plazo) throw fail("Elige el plazo: horas, días hábiles o una fecha.");
  if (plazo.tipo !== "fecha" && !Number.isFinite(plazo.valor)) throw fail(plazo.tipo === "horas" ? "El plazo en horas va de 1 a 72." : "El plazo en días hábiles va de 1 a 90.");
  const fechaLimite = computeFechaLimite(fechaAviso, plazo);
  if (!fechaLimite) throw fail("La fecha límite no es válida.");
  const limite = parseIsoDate(fechaLimite);
  const maxLimite = new Date(base.getFullYear(), base.getMonth(), base.getDate() + 180);
  if (limite < base) throw fail("La fecha límite no puede ser anterior a la fecha del aviso.");
  if (limite > maxLimite) throw fail("La fecha límite no puede pasar de 180 días desde el aviso.");
  const firmante = clean(payload.firmante_aviso).slice(0, 180);
  const cargo = clean(payload.cargo_firmante).slice(0, 180);
  const instrucciones = clean(payload.aviso_instrucciones).slice(0, 1000);
  const next = {
    fecha_aviso: toIsoDate(base),
    aviso_plazo_tipo: plazo.tipo,
    aviso_plazo_valor: plazo.tipo === "fecha" ? null : plazo.valor,
    fecha_limite_aviso: fechaLimite,
    firmante_aviso: firmante,
    cargo_firmante: cargo,
    aviso_instrucciones: instrucciones
  };

  const { found, skipped } = await fichasActivas(ids);
  if (!found.length) throw fail("Ninguna de las fichas seleccionadas está activa.", 404);
  if (env.useMemoryDb) {
    found.forEach((record) => Object.assign(record, next, { updated_at: new Date().toISOString() }));
  } else {
    await getPool().query(
      `UPDATE inmuebles_clandestinos
          SET fecha_aviso = ?, aviso_plazo_tipo = ?, aviso_plazo_valor = ?, fecha_limite_aviso = ?,
              firmante_aviso = ?, cargo_firmante = ?, aviso_instrucciones = ?
        WHERE id IN (?) AND archived_at IS NULL`,
      [next.fecha_aviso, next.aviso_plazo_tipo, next.aviso_plazo_valor, next.fecha_limite_aviso, next.firmante_aviso, next.cargo_firmante, next.aviso_instrucciones, found.map((record) => record.id)]
    );
    const texto = etiquetaPlazo(next);
    await Promise.all(found.map((record) => createAuditLog({
      actorUserId: user?.id,
      action: "inmueble.aviso_plazo",
      entityType: "inmueble",
      entityId: record.id,
      summary: `Ficha ${record.clave_catastral || record.id}: aviso del ${next.fecha_aviso} con plazo de ${texto}`,
      details: {
        previous: { fecha_aviso: record.fecha_aviso, aviso_plazo_tipo: record.aviso_plazo_tipo, aviso_plazo_valor: record.aviso_plazo_valor, fecha_limite_aviso: record.fecha_limite_aviso },
        next,
        lote: found.length
      }
    })));
  }
  const fresh = await fichasActivas(found.map((record) => record.id));
  return { items: fresh.found, skipped };
};

// Se llama solo cuando la vista previa del lote confirmó la impresión.
export const markAvisosImpresos = async (ids = [], user) => {
  if (!canReview(user)) throw fail("Tu rol no puede registrar avisos impresos.", 403);
  const selected = idsDelLote(ids, "registrar");
  const { found } = await fichasActivas(selected);
  if (!found.length) return { updated: 0 };
  if (env.useMemoryDb) {
    const now = new Date().toISOString();
    found.forEach((record) => { record.aviso_impreso_at = now; });
  } else {
    await getPool().query("UPDATE inmuebles_clandestinos SET aviso_impreso_at = NOW() WHERE id IN (?) AND archived_at IS NULL", [found.map((record) => record.id)]);
    await createAuditLog({ actorUserId: user?.id, action: "inmueble.avisos_impresos", entityType: "inmueble", entityId: "", summary: `${found.length} ${found.length === 1 ? "aviso impreso" : "avisos impresos"} en lote`, details: { ids: found.map((record) => record.id) } });
  }
  return { updated: found.length };
};

const addHistory = async ({ entityType, entityId, previous = "", next, reason = "", user }) => {
  if (env.useMemoryDb) {
    memoryHistory.unshift({ id: memoryHistory.length + 1, entidad_tipo: entityType, entidad_id: Number(entityId), estado_anterior: previous, estado_nuevo: next, motivo: reason, actor_name: user?.full_name || user?.username || "", created_at: new Date().toISOString() });
    return;
  }
  const pool = getPool();
  await pool.query("INSERT INTO historial_estados (entidad_tipo, entidad_id, estado_anterior, estado_nuevo, motivo, usuario_id) VALUES (?, ?, ?, ?, ?, ?)", [entityType, entityId, previous, next, reason, user?.id || null]);
};

export const changeFichaState = async (id, { state, reason = "" }, user) => {
  if (!canReview(user)) throw fail("Tu rol no puede modificar el estado de una ficha.", 403);
  if (!FICHA_STATES.includes(state)) throw fail("Estado de ficha no válido.");
  if (["regularization", "regularized", "discarded"].includes(state) && user?.role !== "admin") throw fail("Solo administración puede regularizar o descartar fichas.", 403);
  if (state === "discarded" && !clean(reason)) throw fail("El motivo es obligatorio para descartar una ficha.");
  const motivo = clean(reason);
  if (env.useMemoryDb) {
    const current = await getById(id, { includeArchived: false });
    if (!current) throw fail("Ficha no encontrada.", 404);
    const previous = current.estado_operativo || "pending";
    if (previous === state) return current;
    // El operador confirma el hallazgo de la visita; devolver una regularización
    // a "confirmada" sigue siendo de administración.
    if (state === "confirmed" && previous !== "visit" && user?.role !== "admin") throw fail("Solo administración puede devolver una ficha a confirmada.", 403);
    if (!FICHA_TRANSITIONS[previous]?.includes(state)) throw fail(`La transición ${previous} → ${state} no está permitida.`, 409);
    current.estado_operativo = state;
    current.updated_at = new Date().toISOString();
    await addHistory({ entityType: "ficha", entityId: id, previous, next: state, reason: motivo, user });
    return current;
  }

  const connection = await getPool().getConnection();
  let current;
  let previous;
  try {
    await connection.beginTransaction();
    const [rows] = await connection.query("SELECT * FROM inmuebles_clandestinos WHERE id = ? AND archived_at IS NULL FOR UPDATE", [id]);
    current = rows[0];
    if (!current) throw fail("Ficha no encontrada.", 404);
    previous = current.estado_operativo || "pending";
    if (previous === state) {
      await connection.commit();
      return current;
    }
    // El bloqueo conserva la etapa real del servidor cuando llega una petición atrasada.
    if (state === "confirmed" && previous !== "visit" && user?.role !== "admin") throw fail("Solo administración puede devolver una ficha a confirmada.", 403);
    if (!FICHA_TRANSITIONS[previous]?.includes(state)) throw fail(`La transición ${previous} → ${state} no está permitida.`, 409);
    await connection.query("UPDATE inmuebles_clandestinos SET estado_operativo = ? WHERE id = ? AND estado_operativo = ? AND archived_at IS NULL", [state, id, previous]);
    await connection.query("INSERT INTO historial_estados (entidad_tipo, entidad_id, estado_anterior, estado_nuevo, motivo, usuario_id) VALUES (?, ?, ?, ?, ?, ?)", ["ficha", id, previous, state, motivo, user?.id || null]);
    await connection.commit();
  } catch (error) {
    await connection.rollback().catch(() => {});
    throw error;
  } finally { connection.release(); }
  await createAuditLog({ actorUserId: user?.id, action: "inmueble.state_changed", entityType: "inmueble", entityId: id, summary: `Ficha ${current.clave_catastral}: ${previous} → ${state}`, details: { previous, next: state, reason: motivo } });
  return { ...(await getById(id, { includeArchived: false })), estado_operativo: state };
};

export const updateFichaInternalNotes = async (id, notes, user) => {
  if (!canReview(user)) throw fail("Tu rol no puede editar observaciones internas.", 403);
  const current = await getById(id, { includeArchived: false });
  if (!current) throw fail("Ficha no encontrada.", 404);
  const value = clean(notes);
  if (env.useMemoryDb) current.observaciones_internas = value;
  else await getPool().query("UPDATE inmuebles_clandestinos SET observaciones_internas = ? WHERE id = ? AND archived_at IS NULL", [value, id]);
  if (!env.useMemoryDb) await createAuditLog({ actorUserId: user?.id, action: "inmueble.internal_notes_updated", entityType: "inmueble", entityId: id, summary: `Observaciones internas actualizadas en ${current.clave_catastral}` });
  return { ...(await getById(id, { includeArchived: false })), observaciones_internas: value };
};

export const listStateHistory = async (entityType, entityId) => {
  if (env.useMemoryDb) return memoryHistory.filter((item) => item.entidad_tipo === entityType && item.entidad_id === Number(entityId));
  const [rows] = await getPool().query(`SELECT historial_estados.*, COALESCE(app_users.full_name, app_users.username, '') AS actor_name FROM historial_estados LEFT JOIN app_users ON app_users.id = historial_estados.usuario_id WHERE entidad_tipo = ? AND entidad_id = ? ORDER BY historial_estados.created_at DESC`, [entityType, entityId]);
  return rows;
};

const reportPayload = (payload = {}) => ({
  clave_consultada: clean(payload.clave_consultada), abonado_consultado: clean(payload.abonado_consultado),
  inmueble_sin_registro: payload.inmueble_sin_registro ? 1 : 0, nombre_reportado: clean(payload.nombre_reportado),
  barrio_colonia: clean(payload.barrio_colonia), direccion: clean(payload.direccion), hallazgo: clean(payload.hallazgo),
  servicios_json: servicesJson(payload.services), latitude: payload.latitude === "" || payload.latitude == null ? null : Number(payload.latitude),
  longitude: payload.longitude === "" || payload.longitude == null ? null : Number(payload.longitude),
  accuracy_meters: payload.accuracy_meters === "" || payload.accuracy_meters == null ? null : Number(payload.accuracy_meters),
  observaciones_internas: clean(payload.observaciones_internas)
});

export const listTechnicalReports = async ({ query = "", state = "" } = {}) => {
  query = clean(query); state = clean(state);
  if (env.useMemoryDb) return memoryReports.filter((item) => (!state || item.estado === state) && (!query || JSON.stringify(item).toLowerCase().includes(clean(query).toLowerCase()))).map(mapReport);
  const term = clean(query);
  const [rows] = await getPool().query(`SELECT reportes_tecnicos.*, COALESCE(app_users.full_name, app_users.username, '') AS creator_name FROM reportes_tecnicos LEFT JOIN app_users ON app_users.id = reportes_tecnicos.creado_por WHERE (? = '' OR reportes_tecnicos.estado = ?) AND (? = '' OR reportes_tecnicos.codigo LIKE ? OR reportes_tecnicos.clave_consultada LIKE ? OR reportes_tecnicos.abonado_consultado LIKE ? OR reportes_tecnicos.barrio_colonia LIKE ?) ORDER BY reportes_tecnicos.updated_at DESC`, [state, state, term, `%${term}%`, `%${term}%`, `%${term}%`, `%${term}%`]);
  if (!rows.length) return [];
  const [evidences] = await getPool().query("SELECT * FROM reporte_evidencias WHERE reporte_id IN (?) ORDER BY created_at DESC", [rows.map((row) => row.id)]);
  return rows.map((row) => mapReport({ ...row, evidences: evidences.filter((item) => Number(item.reporte_id) === Number(row.id)) }));
};

export const createTechnicalReport = async (payload, user) => {
  if (!["admin", "operator", "validadora_campo"].includes(user?.role)) throw fail("Tu rol no puede crear reportes técnicos.", 403);
  const data = reportPayload(payload);
  if (!data.inmueble_sin_registro && !data.clave_consultada && !data.abonado_consultado) throw fail("Confirma una clave o abonado, o marca inmueble sin registro.");
  if (!data.hallazgo) throw fail("Describe el hallazgo técnico.");
  const code = `RT-${new Date().toISOString().slice(0, 10).replaceAll("-", "")}-${String(Date.now()).slice(-6)}`;
  if (env.useMemoryDb) {
    const report = mapReport({ id: memoryReports.length + 1, codigo: code, estado: "review", ...data, creado_por: user?.id, creator_name: user?.full_name || "", evidences: [], created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
    memoryReports.unshift(report); await addHistory({ entityType: "reporte", entityId: report.id, next: "review", reason: "Enviado desde campo", user }); return report;
  }
  const pool = getPool();
  const duplicateKey = data.clave_consultada || data.abonado_consultado;
  if (duplicateKey) {
    const [duplicates] = await pool.query("SELECT id, codigo FROM reportes_tecnicos WHERE estado NOT IN ('duplicate','discarded','linked') AND (clave_consultada = ? OR abonado_consultado = ?) LIMIT 1", [data.clave_consultada, data.abonado_consultado]);
    if (duplicates.length) throw fail(`Ya existe el reporte abierto ${duplicates[0].codigo} para esa referencia.`, 409);
  }
  const [result] = await pool.query(`INSERT INTO reportes_tecnicos (codigo, estado, clave_consultada, abonado_consultado, inmueble_sin_registro, nombre_reportado, barrio_colonia, direccion, hallazgo, servicios_json, latitude, longitude, accuracy_meters, observaciones_internas, creado_por) VALUES (?, 'review', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, [code, data.clave_consultada, data.abonado_consultado, data.inmueble_sin_registro, data.nombre_reportado, data.barrio_colonia, data.direccion, data.hallazgo, data.servicios_json, data.latitude, data.longitude, data.accuracy_meters, data.observaciones_internas, user?.id || null]);
  await addHistory({ entityType: "reporte", entityId: result.insertId, next: "review", reason: "Enviado desde campo", user });
  await createAuditLog({ actorUserId: user?.id, action: "technical_report.created", entityType: "technical_report", entityId: result.insertId, summary: `Reporte ${code} enviado a revisión` });
  return (await listTechnicalReports({ query: code }))[0];
};

export const changeReportState = async (id, { state, reason = "" }, user) => {
  if (!canReview(user)) throw fail("Tu rol no puede revisar reportes.", 403);
  if (!REPORT_STATES.includes(state)) throw fail("Estado de reporte no válido.");
  if (["info_requested", "duplicate", "discarded"].includes(state) && !clean(reason)) throw fail("Indica el motivo del cambio.");
  if (env.useMemoryDb) {
    const report = memoryReports.find((item) => Number(item.id) === Number(id)); if (!report) throw fail("Reporte no encontrado.", 404);
    const previous = report.estado; if (!REPORT_TRANSITIONS[previous]?.includes(state)) throw fail(`La transición ${previous} → ${state} no está permitida.`, 409); report.estado = state; report.motivo_estado = clean(reason); report.updated_at = new Date().toISOString(); await addHistory({ entityType: "reporte", entityId: id, previous, next: state, reason, user }); return report;
  }
  const [rows] = await getPool().query("SELECT * FROM reportes_tecnicos WHERE id = ? LIMIT 1", [id]);
  if (!rows.length) throw fail("Reporte no encontrado.", 404);
  if (!REPORT_TRANSITIONS[rows[0].estado]?.includes(state)) throw fail(`La transición ${rows[0].estado} → ${state} no está permitida.`, 409);
  await getPool().query("UPDATE reportes_tecnicos SET estado = ?, motivo_estado = ?, revisado_por = ? WHERE id = ?", [state, clean(reason), user?.id || null, id]);
  await addHistory({ entityType: "reporte", entityId: id, previous: rows[0].estado, next: state, reason: clean(reason), user });
  await createAuditLog({ actorUserId: user?.id, action: "technical_report.state_changed", entityType: "technical_report", entityId: id, summary: `Reporte ${rows[0].codigo}: ${rows[0].estado} → ${state}`, details: { reason: clean(reason) } });
  return (await listTechnicalReports({ query: rows[0].codigo }))[0];
};

export const linkTechnicalReport = async (reportId, inmuebleId, user) => {
  if (!canReview(user)) throw fail("Tu rol no puede vincular reportes.", 403);
  const inmueble = await getById(inmuebleId, { includeArchived: false }); if (!inmueble) throw fail("Ficha no encontrada.", 404);
  if (env.useMemoryDb) return changeReportState(reportId, { state: "linked", reason: `Vinculado a ${inmueble.clave_catastral}` }, user);
  const pool = getPool();
  await pool.query("INSERT INTO vinculos_reportes (reporte_id, inmueble_id, creado_por) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE tipo = VALUES(tipo)", [reportId, inmuebleId, user?.id || null]);
  await pool.query("UPDATE reportes_tecnicos SET inmueble_id = ? WHERE id = ?", [inmuebleId, reportId]);
  return changeReportState(reportId, { state: "linked", reason: `Vinculado a ${inmueble.clave_catastral}` }, user);
};

export const attachReportEvidence = async (reportId, file, description, user) => {
  if (!file) throw fail("Selecciona una fotografía.");
  const stored = await saveUploadedPhoto(file);
  if (env.useMemoryDb) {
    const report = memoryReports.find((item) => Number(item.id) === Number(reportId)); if (!report) throw fail("Reporte no encontrado.", 404);
    const evidence = { id: Date.now(), reporte_id: Number(reportId), tipo: "photo", archivo_path: stored.photoPath, nombre_original: file.originalname, descripcion: clean(description), created_at: new Date().toISOString() }; report.evidences.push(evidence); return evidence;
  }
  const [result] = await getPool().query("INSERT INTO reporte_evidencias (reporte_id, tipo, archivo_path, nombre_original, descripcion, creado_por) VALUES (?, 'photo', ?, ?, ?, ?)", [reportId, stored.photoPath, file.originalname || "", clean(description), user?.id || null]);
  await createAuditLog({ actorUserId: user?.id, action: "technical_report.evidence_added", entityType: "technical_report", entityId: reportId, summary: "Evidencia fotográfica agregada" });
  return { id: result.insertId, reporte_id: Number(reportId), archivo_path: stored.photoPath, nombre_original: file.originalname || "", descripcion: clean(description) };
};
