import { claveCanonica, loteDeClave } from "../utils/claveCanonica.js";
import { getMasterRecords, getAlcaldiaRecords, getAlcaldiaVersion, getAlcaldiaMetaInMemory, getClaveLookupMeta, normalizeLookupKey } from "./claveLookupService.js";

// Cada importación reemplaza el arreglo. Su índice anterior puede liberarse con él.
const indices = new WeakMap();
const limpiar = value => String(value ?? "").trim().toUpperCase();
const numero = value => limpiar(value).replace(/^0+(?=\d+$)/, "");
function clave(value) {
  const raw = limpiar(value);
  if (/^\d{6,9}$/.test(raw)) return claveCanonica(normalizeLookupKey(raw));
  return /^[\d\s.-]+$/.test(raw) ? claveCanonica(raw) : raw;
}
function agregar(mapa, key, row) {
  if (!key) return;
  if (!mapa.has(key)) mapa.set(key, []);
  mapa.get(key).push(row);
}
function indice(rows) {
  if (indices.has(rows)) return indices.get(rows);
  const claves = new Map(), abonados = new Map(), unidades = new Map();
  for (const row of rows) {
    const key = clave(row.clave_catastral);
    agregar(claves,key,row);
    agregar(abonados,numero(row.abonado),row);
    if (key.split("-").length === 4) agregar(unidades,loteDeClave(key),row);
  }
  const result = { claves, abonados, unidades };
  indices.set(rows,result);
  return result;
}

function agua(r) {
  return { abonado:r.abonado, clave:r.clave_catastral, nombre:r.nombre || r.inquilino,
    direccion:r.barrio_colonia, monto:r.valor, intereses:r.intereses, total:r.total,
    servicios:["agua","alcantarillado","barrido","recoleccion","desechos_peligrosos"].filter(k=>r[k]==="S") };
}
function municipal(r) {
  const { monto, intereses } = r;
  return { clave:r.clave_catastral, nombre:r.nombre, direccion:r.direccion || r.caserio,
    periodo:r.ultimo_periodo_pagado, terreno:r.avaluo_terreno, edificacion:r.avaluo_edificacion,
    monto, intereses, total:monto == null || intereses == null ? null : Math.round((monto+intereses)*100)/100 };
}

export function buscarCuentas(query, aguas, alcaldia) {
  if (typeof query !== "string" || !/^[\dA-Za-z. -]{1,32}$/.test(query) || !/\d/.test(query))
    throw Object.assign(new Error("Ingresá una clave catastral o un número de abonado."),{status:400});
  const a = indice(aguas), m = indice(alcaldia);
  const key = clave(query);
  const porAbonado = a.abonados.get(numero(query));
  const directas = new Set([...(a.claves.get(key) || []), ...(a.unidades.get(key) || [])]);
  const cuentas = new Set([...(porAbonado || []), ...directas]);
  const resultados = [];
  for (const row of cuentas) {
    const k = clave(row.clave_catastral);
    const exactas = m.claves.get(k);
    // Una referencia al lote nunca se presenta como deuda de la unidad.
    const lote = !exactas && k.split("-").length === 4 ? m.claves.get(loteDeClave(k)) : null;
    resultados.push({ aguas:agua(row), alcaldia:(exactas || lote || []).map(municipal), soloLote:!!lote });
  }
  if (!directas.size && m.claves.has(key))
    resultados.push({ aguas:null, alcaldia:m.claves.get(key).map(municipal), soloLote:false });
  return resultados;
}

let versionMunicipal = getAlcaldiaVersion();
export async function consultaCuentas(req,res,next) {
  try {
    const {meta} = await getClaveLookupMeta();
    const version = getAlcaldiaVersion();
    const aguas = getMasterRecords(), alcaldia = getAlcaldiaRecords({reload:version !== versionMunicipal});
    versionMunicipal = version;
    const resultados = buscarCuentas(req.query.q, aguas, alcaldia);
    res.json({resultados, aguas:{fecha:meta.updated_at, disponible:!!aguas.length},
      alcaldia:{fecha:getAlcaldiaMetaInMemory().updated_at, disponible:!!alcaldia.length}});
  } catch (error) { next(error); }
}
