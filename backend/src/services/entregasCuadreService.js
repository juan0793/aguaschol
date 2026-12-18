// Cuadre de facturas por técnico (perfil supervisor, administración y Gerencia): sin
// anotar nada a mano. Cada barrio del reparto aporta sus facturas (una por cuenta del
// padrón, menos las que entrega otro departamento) y se comparan con lo que los técnicos
// registraron en sus lotes de facturas del ciclo vigente. Reglas en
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
import { getCicloVigente } from "./entregasService.js";
import { armarCuadreCiclo } from "./entregasSupervisionRules.js";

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
  const [{ barrios }, ciclo, exclusiones, [personal]] = await Promise.all([
    leerRepartoBarrios(),
    getCicloVigente(),
    listExclusiones(),
    pool.query("SELECT id, nombre_completo FROM personal_campo")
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
    ...armarCuadreCiclo({ barrios, excluidas: excluidasPorBarrio(exclusiones), lotes, nombres })
  };
};
