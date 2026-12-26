import { createHash } from "node:crypto";
import { claveCanonica } from "../utils/claveCanonica.js";
import { indiceServicios } from "./regularizaciones.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";

// Lo pesado de los cortes del padrón: bajar una copia, abrirla y resumirla. Lo usan el
// servidor y el hilo aparte (hiloPadron.js); no guarda nada en memoria ni carga el padrón
// vigente, para que el hilo abra liviano.

export const MORA_ALTA = 1000;
export const SERVICIOS = ["agua", "alcantarillado", "barrido", "recoleccion", "desechos_peligrosos"];
const vacio = () => ({ cuentas: 0, mora: 0, alta: 0, capital: 0, intereses: 0, total: 0 });
const centavos = n => Math.round(Number(n || 0) * 100);
const redondear = (valor) => Math.round((Number(valor) || 0) * 100) / 100;
// La caché de series solo necesita contrastar identidades, no conservar los nombres.
export const identidad = (clave,nombre) => createHash("sha256")
  .update(claveCanonica(clave)+"|"+String(nombre).trim()).digest("base64").slice(0,22);

export function resumirCorte(records) {
  const global = vacio();
  const barrios = new Map();
  const saldos = new Map();
  const codigos = new Map();
  const sumar = (grupo, registro, saldo) => {
    grupo.cuentas++;
    if (saldo > 0) grupo.mora++;
    if (saldo >= MORA_ALTA * 100) grupo.alta++;
    grupo.capital += centavos(registro.valor);
    grupo.intereses += centavos(registro.intereses);
    grupo.total += saldo;
  };
  for (const r of records) {
    const nombre = r.barrio_colonia || "Sin barrio";
    if (!barrios.has(nombre)) barrios.set(nombre, { nombre, ...vacio(), servicios: {} });
    const barrio = barrios.get(nombre);
    const saldo = centavos(r.total);
    const codigo = codigoBarrioDeClave(r.clave_catastral);
    if (codigo) {
      if (!codigos.has(nombre)) codigos.set(nombre, new Map());
      codigos.get(nombre).set(codigo, (codigos.get(nombre).get(codigo) || 0) + 1);
    }
    sumar(global, r, saldo);
    sumar(barrio, r, saldo);
    for (const campo of SERVICIOS) {
      if (r[campo] === "S") sumar(barrio.servicios[campo] ??= vacio(), r, saldo);
    }
    const id = String(r.abonado || "").trim();
    if (!id) continue;
    if (saldos.has(id)) saldos.get(id).ambiguo = true;
    if (!saldos.has(id)) saldos.set(id, {
      total: 0, barrio: nombre, servicios: 0, capital: 0, intereses: 0,
      titular: r.nombre || r.inquilino || "", clave: r.clave_catastral || ""
    });
    const cuenta = saldos.get(id);
    if (!String(r.total ?? "").trim() || !Number.isSafeInteger(saldo)) cuenta.ambiguo = true;
    cuenta.total += saldo;
    cuenta.capital += centavos(r.valor);
    cuenta.intereses += centavos(r.intereses);
    // Un abonado puede agrupar varios inmuebles. Evitar atribuir el total a uno solo.
    if (cuenta.clave !== (r.clave_catastral || "")) cuenta.clave = null;
    if (cuenta.titular !== (r.nombre || r.inquilino || "")) cuenta.titular = null;
    if (cuenta.barrio !== nombre) cuenta.barrio = null;
    SERVICIOS.forEach((campo, i) => { if (r[campo] === "S") cuenta.servicios |= 1 << i; });
  }
  // El código que más se repite en sus claves: con él el Tablero encuentra el barrio en el plano.
  for (const [nombre, cuenta] of codigos) barrios.get(nombre).codigo = [...cuenta].sort((a, b) => b[1] - a[1])[0][0];
  return { resumen: { global, barrios: [...barrios.values()] }, saldos };
}

const vacioPadron = () => ({ cuentas: 0, con_mora: 0, mora_alta: 0, capital: 0, intereses: 0, total: 0 });
const deudaDe = (record) => Number(record.total || 0);
const llave = (record) => String(record.abonado || "").trim() || `clave:${String(record.clave_catastral || "").trim()}`;

export const resumirPadron = (records = []) => {
  const resumen = vacioPadron();
  const barrios = new Set();
  for (const record of records) {
    const total = deudaDe(record);
    resumen.cuentas += 1;
    resumen.capital += Number(record.valor || 0);
    resumen.intereses += Number(record.intereses || 0);
    resumen.total += total;
    if (total > 0) resumen.con_mora += 1;
    if (total >= MORA_ALTA) resumen.mora_alta += 1;
    if (record.barrio_colonia) barrios.add(record.barrio_colonia);
  }
  return { ...resumen, capital: redondear(resumen.capital), intereses: redondear(resumen.intereses), total: redondear(resumen.total), barrios: barrios.size };
};

// Una cuenta repetida en el mismo padrón suma su deuda, para que el puente cuadre siempre.
const indexar = (records) => {
  const mapa = new Map();
  for (const record of records) {
    const key = llave(record);
    const actual = mapa.get(key);
    if (actual) actual.total += deudaDe(record);
    else mapa.set(key, { total: deudaDe(record), barrio: record.barrio_colonia || "Sin barrio", servicios: SERVICIOS.map((campo) => record[campo]).join("") });
  }
  return mapa;
};
// Lo que una comparación necesita de un padrón, sin sus registros.
export const prepararComparacion = (records = []) => ({ resumen: resumirPadron(records), cuentas: indexar(records) });

// Solo las columnas del padrón: la fila completa trae además el dato original en JSON.
const COLUMNAS = `clave_catastral, codigo_abonado, nombre, colonia, agua_normalizada, alcantarillado_normalizado,
  barrido_normalizado, tren_aseo_normalizado, bombeo_normalizado, valor, intereses`;

// Los registros de un lote ya aplicado: del detalle en MySQL si todavía lo conserva (los
// últimos lotes) y si no, de su copia histórica en R2.
export const cargarLote = async (lote, { pool, r2 }) => {
  const [rows] = await pool.query(
    `SELECT ${COLUMNAS} FROM importacion_padron_registros WHERE lote_id=? AND estado NOT IN ('ERROR','DESCARTADO') ORDER BY numero_fila`,
    [lote.id]
  );
  if (rows.length) {
    const [{ normalizeMasterRecords }, { foxProRowsToMaster }] = await Promise.all([import("./claveLookupService.js"), import("./foxProImportService.js")]);
    return { origen: "mysql", records: normalizeMasterRecords(foxProRowsToMaster(rows)) };
  }
  if (!r2.configured) return null;
  let key = lote.r2_historico_key;
  if (!key) {
    const versiones = await r2.listHistorical(100);
    key = versiones.find((item) => String(item.key).endsWith(`-${lote.codigo_lote}.json.gz`))?.key || "";
  }
  if (!key) return null;
  const historico = await r2.loadHistorical(key);
  return { origen: "r2", records: historico.records };
};

async function recuperar(lote, pool, r2) {
  const copias = [...new Set([lote.r2_historico_key, ...(lote.copias || [])].filter(Boolean))];
  if (lote.id != null) {
    // Si quedan filas en MySQL se prefieren incluso si R2 no responde.
    const datos = await cargarLote(lote, { pool, r2:{ configured:false } });
    if (datos) return datos;
  }
  if (!r2.configured) return null;
  for (const key of copias) {
    try { return await r2.loadHistorical(key); }
    catch (error) { if (key === copias.at(-1)) throw error; }
  }
  return null;
}

// Un corte viejo: su resumen por barrio, las series por abonado y, solo si se pide el
// detalle, las cuentas con sus datos.
async function calcularCorte({ lote, completo }, { pool, r2 }) {
  const data = await recuperar(lote, pool, r2);
  if (!data) return null;
  const { resumen, saldos } = resumirCorte(data.records);
  const totales = new Map();
  const identidades = new Map();
  for (const [id, cuenta] of saldos) {
    totales.set(id, cuenta.total);
    if (!cuenta.ambiguo && cuenta.clave && cuenta.titular)
      identidades.set(id, identidad(cuenta.clave,cuenta.titular));
  }
  return { resumen, totales, identidades, porClave:indiceServicios(data.records), ...(completo && { saldos }) };
}

async function calcularComparacion({ lote }, medios) {
  const cargado = await cargarLote(lote, medios);
  return cargado && { origen: cargado.origen, ...prepararComparacion(cargado.records) };
}

const TAREAS = { corte: calcularCorte, comparacion: calcularComparacion };
export const resolverTarea = (tarea, medios) => TAREAS[tarea.tipo](tarea, medios);
