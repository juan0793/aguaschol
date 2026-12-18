// Cuadre de documentos por técnico: el supervisor anota cuántos le dio a cada técnico
// en el día y cuántos le devolvió; se compara con lo que el técnico registró en sus
// lotes. Las reglas viven en entregasSupervisionRules.js.
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { createAuditLog } from "./auditService.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { fail, toEntero } from "./entregasRules.js";
import { armarCuadre, normalizarCuadre, rangoCuadre } from "./entregasSupervisionRules.js";
import { assertOperationalWrite } from "../utils/permissions.js";

const puedeVer = (user) => ["admin", "gerente", "reclamos"].includes(user?.role);
const puedeAnotar = (user) => ["admin", "reclamos"].includes(user?.role) && !user?.preview;

const auditar = async (user, action, entityId, summary, details) => {
  try {
    await createAuditLog({ actorUserId: user?.id ?? null, actorName: user?.full_name || user?.username || "", action, entityType: "entrega", entityId, summary, details });
  } catch (error) {
    console.error(`Auditoría del cuadre (${action}) fallida:`, error.message);
  }
};

export const listCuadre = async (query = {}, user) => {
  if (!puedeVer(user)) throw fail("Solo el supervisor, administración y Gerencia ven el cuadre.", 403);
  const hoy = jornadaEntregas().fecha;
  const { desde, hasta } = rangoCuadre(query, hoy);
  const base = { desde, hasta, hoy, puede_anotar: puedeAnotar(user) };
  if (env.useMemoryDb) return { ...base, ...armarCuadre(), tecnicos: [] };

  const pool = getPool();
  const [[lotes], [cuadres], [tecnicos]] = await Promise.all([
    pool.query(
      `SELECT l.id, DATE_FORMAT(l.fecha, '%Y-%m-%d') AS fecha, l.responsable_id, p.nombre_completo AS tecnico,
              l.tipo_documento, l.estado, l.total_asignadas, l.total_sobrantes
       FROM entrega_lotes l JOIN personal_campo p ON p.id = l.responsable_id
       WHERE l.fecha BETWEEN ? AND ?`,
      [desde, hasta]
    ),
    pool.query(
      `SELECT c.id, DATE_FORMAT(c.fecha, '%Y-%m-%d') AS fecha, c.responsable_id, p.nombre_completo AS tecnico,
              c.tipo_documento, c.entregadas, c.devueltas, c.nota, c.actualizado_por_nombre, c.updated_at
       FROM entrega_cuadres c JOIN personal_campo p ON p.id = c.responsable_id
       WHERE c.fecha BETWEEN ? AND ?`,
      [desde, hasta]
    ),
    pool.query("SELECT id, nombre_completo FROM personal_campo WHERE activo = 1 ORDER BY nombre_completo")
  ]);
  return { ...base, ...armarCuadre({ lotes, cuadres }), tecnicos };
};

export const guardarCuadre = async (payload = {}, user) => {
  assertOperationalWrite(user);
  if (!puedeAnotar(user)) throw fail("Solo el supervisor y administración anotan el cuadre.", 403);
  const cuadre = normalizarCuadre(payload, { hoy: jornadaEntregas().fecha });
  const pool = getPool();
  const [[tecnico]] = await pool.query("SELECT id, nombre_completo FROM personal_campo WHERE id = ? LIMIT 1", [cuadre.responsable_id]);
  if (!tecnico) throw fail("El técnico indicado no existe.", 404);
  const nombre = (user.full_name || user.username || "").slice(0, 160);
  await pool.query(
    `INSERT INTO entrega_cuadres (fecha, responsable_id, tipo_documento, entregadas, devueltas, nota, actualizado_por, actualizado_por_nombre)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE entregadas = VALUES(entregadas), devueltas = VALUES(devueltas), nota = VALUES(nota),
       actualizado_por = VALUES(actualizado_por), actualizado_por_nombre = VALUES(actualizado_por_nombre)`,
    [cuadre.fecha, cuadre.responsable_id, cuadre.tipo_documento, cuadre.entregadas, cuadre.devueltas, cuadre.nota, user.id, nombre]
  );
  const [[guardado]] = await pool.query(
    "SELECT id FROM entrega_cuadres WHERE fecha = ? AND responsable_id = ? AND tipo_documento = ? LIMIT 1",
    [cuadre.fecha, cuadre.responsable_id, cuadre.tipo_documento]
  );
  await auditar(user, "CUADRE_GUARDADO", guardado?.id ?? null,
    `Cuadre de ${tecnico.nombre_completo} del ${cuadre.fecha}: le dio ${cuadre.entregadas}${cuadre.devueltas === null ? "" : `, devolvió ${cuadre.devueltas}`}`.slice(0, 250), cuadre);
  return listCuadre({ desde: payload.desde || cuadre.fecha, hasta: payload.hasta || cuadre.fecha }, user);
};

export const quitarCuadre = async (id, query = {}, user) => {
  assertOperationalWrite(user);
  if (!puedeAnotar(user)) throw fail("Solo el supervisor y administración anotan el cuadre.", 403);
  const pool = getPool();
  const [[cuadre]] = await pool.query("SELECT id, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, responsable_id, tipo_documento, entregadas, devueltas FROM entrega_cuadres WHERE id = ? LIMIT 1", [toEntero(id)]);
  if (!cuadre) throw fail("El cuadre ya no existe.", 404);
  await pool.query("DELETE FROM entrega_cuadres WHERE id = ?", [cuadre.id]);
  await auditar(user, "CUADRE_QUITADO", cuadre.id, `Cuadre del ${cuadre.fecha} quitado`, cuadre);
  return listCuadre({ desde: query.desde || cuadre.fecha, hasta: query.hasta || cuadre.fecha }, user);
};
