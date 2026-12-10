// Saldo de algunas cuentas en copias anteriores del padrón (2026-12-10), para la deuda
// ciclo a ciclo de la ficha de un solar baldío. Cada importación aplicada queda en
// importacion_padron_lotes; sus registros siguen en MySQL los últimos lotes y, si no,
// en su copia histórica de R2 (cargarLote). Bajar una copia completa tarda, así que de
// cada copia se guarda en memoria solo el saldo de las cuentas pedidas (las de todos
// los solares): la primera ficha tarda y las demás salen de la caché.

import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { llaveExclusion } from "./entregasExclusionesRules.js";
import { toIsoDate } from "./entregasRules.js";
import { cargarLote } from "./padronLotesService.js";
import { r2PadronService } from "./r2PadronService.js";

const MAX_COPIAS_EN_MEMORIA = 24;
const REINTENTAR_FALLIDA_MS = 10 * 60 * 1000;
const cache = new Map();
let cola = Promise.resolve();

export const versionesPadron = async ({ pool = null } = {}) => {
  if (env.useMemoryDb && !pool) return [];
  const [filas] = await (pool || getPool()).query(
    `SELECT id, codigo_lote, fecha_extraccion, fecha_recepcion, fecha_aplicacion, r2_historico_key
     FROM importacion_padron_lotes WHERE estado = 'APLICADO'
     ORDER BY COALESCE(fecha_extraccion, fecha_aplicacion, fecha_recepcion), id`
  );
  return filas.map((fila) => ({ ...fila, fecha: toIsoDate(fila.fecha_extraccion || fila.fecha_aplicacion || fila.fecha_recepcion) }))
    .filter((fila) => fila.fecha);
};

const leer = async (version, abonados, { pool, r2 }) => {
  const anterior = cache.get(version.codigo_lote);
  const faltan = !anterior || (anterior.datos === null
    ? Date.now() - anterior.intentado > REINTENTAR_FALLIDA_MS
    : abonados.some((abonado) => !anterior.cubiertas.has(abonado)));
  if (!faltan) return anterior.datos;
  const cubiertas = new Set([...(anterior?.cubiertas || []), ...abonados]);
  let datos = null;
  try {
    const cargado = await cargarLote(version, { pool: pool || getPool(), r2 });
    if (cargado) {
      datos = new Map();
      for (const registro of cargado.records) {
        const llave = llaveExclusion("ABONADO", registro.abonado);
        if (!cubiertas.has(llave)) continue;
        const capital = Number(registro.valor || 0);
        const mora = Number(registro.intereses || 0);
        datos.set(llave, { capital, mora, total: Number(registro.total ?? capital + mora) });
      }
    }
  } catch (error) {
    console.error(`Saldo histórico del padrón (${version.codigo_lote}) no disponible:`, error.message);
  }
  cache.delete(version.codigo_lote);
  cache.set(version.codigo_lote, { cubiertas, datos, intentado: Date.now() });
  while (cache.size > MAX_COPIAS_EN_MEMORIA) cache.delete(cache.keys().next().value);
  return datos;
};

// Saldos de `abonados` (llaves sin ceros a la izquierda) en cada versión pedida. Las
// copias se bajan de una en una (una copia completa ocupa bastante memoria).
export const saldosEnVersiones = (versiones = [], abonados = [], { pool = null, r2 = r2PadronService } = {}) => {
  const lista = [...new Set(abonados.filter(Boolean))];
  const trabajo = cola.then(async () => {
    const resultado = new Map();
    for (const version of versiones) resultado.set(version.codigo_lote, await leer(version, lista, { pool, r2 }));
    return resultado;
  });
  cola = trabajo.catch(() => {});
  return trabajo;
};

export const limpiarSaldosHistoricos = () => cache.clear();
