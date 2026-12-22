// Cuadre de facturas por técnico (perfil supervisor, administración y Gerencia): sin
// anotar nada a mano. Cada barrio del reparto aporta sus facturas (una por cuenta del
// padrón, menos las que entrega otro departamento) y se comparan con lo que los técnicos
// registraron en sus lotes de facturas del ciclo vigente; el total de un barrio se puede corregir a mano. Reglas en
// entregasSupervisionRules.js (armarCuadreCiclo).
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { getMasterRecords, getMasterVersion } from "./claveLookupService.js";
import { indexarCuentas } from "./entregasExclusionesRules.js";
import { listExclusiones } from "./entregasExclusionesService.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";
import { leerRepartoBarrios } from "./entregasRepartoService.js";
import { fail } from "./entregasRules.js";
import { avisarSiCompleto, getCicloVigente } from "./entregasService.js";
import { armarCuadreCiclo } from "./entregasSupervisionRules.js";
import { normalizarTotal } from "./entregasTotalesRules.js";
import { leerTotalesBarrio } from "./entregasTotalesService.js";
import { createAuditLog } from "./auditService.js";

const puedeVer = (user) => ["admin", "gerente", "reclamos"].includes(user?.role);

let indiceCache = { version: null, indice: null };
const indiceCuentas = () => {
  const version = getMasterVersion();
  if (indiceCache.version !== version) indiceCache = { version, indice: indexarCuentas(getMasterRecords()) };
  return indiceCache.indice;
};

// Cuántas cuentas del padrón de cada barrio están en Exclusiones (sin contar dos veces
// una cuenta que entra por su clave y por su abonado).
const excluidasPorBarrio = (exclusiones) => {
  const indice = indiceCuentas();
  const cuentas = new Set();
  for (const exclusion of exclusiones) {
    for (const cuenta of (exclusion.tipo === "ABONADO" ? indice.porAbonado : indice.porClave).get(exclusion.llave) || []) cuentas.add(cuenta);
  }
  const porBarrio = new Map();
  for (const cuenta of cuentas) {
    const codigo = codigoBarrioDeClave(cuenta.clave_catastral);
    if (codigo) porBarrio.set(codigo, (porBarrio.get(codigo) || 0) + 1);
  }
  return porBarrio;
};

export const listCuadre = async (user) => {
  if (!puedeVer(user)) throw fail("Solo el supervisor, administración y Gerencia ven el cuadre.", 403);
  const hoy = jornadaEntregas().fecha;
  if (env.useMemoryDb) return { desde: `${hoy.slice(0, 7)}-01`, hasta: hoy, ...armarCuadreCiclo() };

  const pool = getPool();
  const [{ barrios }, ciclo, exclusiones, [personal], totales] = await Promise.all([
    leerRepartoBarrios(),
    getCicloVigente(),
    listExclusiones(),
    pool.query("SELECT id, nombre_completo FROM personal_campo"),
    leerTotalesBarrio()
  ]);
  // Sin cortes declarados, el ciclo es el mes en curso, como en el avance del mes.
  const desde = ciclo.fecha_inicio || `${hoy.slice(0, 7)}-01`;
  const [lotes] = await pool.query(
    `SELECT l.id, DATE_FORMAT(l.fecha, '%Y-%m-%d') AS fecha, l.barrio_codigo, l.barrio_nombre, l.responsable_id,
            p.nombre_completo AS tecnico, l.estado, l.total_asignadas, l.total_sobrantes
     FROM entrega_lotes l LEFT JOIN personal_campo p ON p.id = l.responsable_id
     WHERE l.fecha BETWEEN ? AND ? AND l.tipo_documento = 'FACTURA'`,
    [desde, hoy]
  );
  const nombres = new Map(personal.map((fila) => [Number(fila.id), fila.nombre_completo]));
  return {
    desde,
    hasta: hoy,
    ...armarCuadreCiclo({ barrios, excluidas: excluidasPorBarrio(exclusiones), totales, lotes, nombres })
  };
};

// Total de facturas de un barrio corregido a mano: administración y el supervisor.
const assertCorrige = (user) => {
  if (user?.preview || !["admin", "reclamos"].includes(user?.role)) throw fail("Solo administración y el supervisor corrigen el total de facturas de un barrio.", 403);
};

const buscarBarrio = async (codigo) => {
  const clave = String(codigo || "").trim();
  const barrio = (await leerRepartoBarrios()).barrios.find((fila) => String(fila.codigo) === clave);
  if (!barrio) throw fail("Ese barrio no está en el reparto ni en el padrón.", 404);
  return { codigo: clave, nombre: barrio.nombre || `Barrio ${clave}` };
};

const anotar = async (user, barrio, summary, details) => {
  try {
    await createAuditLog({
      actorUserId: user?.id ?? null, actorName: user?.full_name || user?.username || "",
      action: "entrega_total_barrio", entityType: "entrega", entityId: barrio.codigo, summary, details
    });
  } catch (error) {
    console.error("Auditoria del total de facturas fallida:", error.message);
  }
  // Con el total nuevo, el técnico puede haber completado sus barrios: se revisa igual que al
  // cerrar un lote (una sola vez por ciclo) y se descarta lo que Mi día tenía guardado.
  const [[lote]] = await getPool().query(
    "SELECT id, barrio_codigo FROM entrega_lotes WHERE barrio_codigo = ? AND estado <> 'ABIERTO' ORDER BY closed_at DESC, id DESC LIMIT 1",
    [barrio.codigo]
  );
  await avisarSiCompleto(lote || { id: null, barrio_codigo: barrio.codigo });
};

export const corregirTotalBarrio = async (codigo, payload, user) => {
  assertCorrige(user);
  const { facturas, nota } = normalizarTotal(payload);
  const barrio = await buscarBarrio(codigo);
  const antes = (await leerTotalesBarrio()).get(barrio.codigo)?.facturas ?? null;
  await getPool().query(
    `INSERT INTO entrega_barrio_facturas (barrio_codigo, facturas, nota, actualizado_por, actualizado_por_nombre)
     VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE facturas = VALUES(facturas), nota = VALUES(nota), actualizado_por = VALUES(actualizado_por),
       actualizado_por_nombre = VALUES(actualizado_por_nombre), updated_at = CURRENT_TIMESTAMP`,
    [barrio.codigo, facturas, nota, user.id ?? null, String(user.full_name || user.username || "").slice(0, 160)]
  );
  await anotar(user, barrio, `Total de facturas de ${barrio.nombre} corregido a ${facturas}.`, { antes, facturas, nota });
  return { codigo: barrio.codigo, corregido: (await leerTotalesBarrio()).get(barrio.codigo) };
};

export const quitarTotalBarrio = async (codigo, user) => {
  assertCorrige(user);
  const barrio = await buscarBarrio(codigo);
  const [borrado] = await getPool().query("DELETE FROM entrega_barrio_facturas WHERE barrio_codigo = ?", [barrio.codigo]);
  if (borrado.affectedRows) await anotar(user, barrio, `El total de facturas de ${barrio.nombre} vuelve al automático.`, {});
  return { codigo: barrio.codigo, corregido: null };
};
