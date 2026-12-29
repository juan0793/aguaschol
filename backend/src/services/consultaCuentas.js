import { claveCanonica, claveRural, loteDeClave } from "../utils/claveCanonica.js";
import { fotoFacturas } from "./facturaDelCicloService.js";
import { leerTerceraEdad, marcarTerceraEdad } from "./terceraEdadService.js";
import { facturaDeCuenta } from "./facturaDelCicloRules.js";
import { getMasterRecords, getAlcaldiaRecords, getAlcaldiaVersion, getAlcaldiaMetaInMemory, getClaveLookupMeta, normalizeLookupKey } from "./claveLookupService.js";

// Cada importación reemplaza el arreglo. Su índice anterior puede liberarse con él.
const indices = new WeakMap();
const limpiar = value => String(value ?? "").trim().toUpperCase();
export const numero = value => limpiar(value).replace(/^0+(?=\d+$)/, "");
export function clave(value) {
  const raw = limpiar(value);
  // El padrón ya trae la mayoría de las claves en bloques canónicos.
  if (/^(?:\d{2}|[1-9]\d{2})(?:-(?:\d{2}|[1-9]\d{2})){2,3}$/.test(raw) && /[1-9]/.test(raw)) return raw;
  if (/^\d{6,9}$/.test(raw)) return claveCanonica(normalizeLookupKey(raw));
  return /^[\d\s.-]+$/.test(raw) ? claveCanonica(raw) : claveRural(raw) || raw;
}
function agregar(mapa, key, row) {
  if (!key) return;
  if (!mapa.has(key)) mapa.set(key, []);
  mapa.get(key).push(row);
}
export function indice(rows, municipal = false) {
  if (indices.has(rows)) return indices.get(rows);
  const claves = new Map(), abonados = new Map(), unidades = new Map();
  for (const row of rows) {
    const key = clave(row.clave_catastral);
    agregar(claves,key,row);
    if (municipal) continue;
    agregar(abonados,numero(row.abonado),row);
    if (key.split("-").length === 4) agregar(unidades,loteDeClave(key),row);
  }
  const result = { claves, abonados, unidades };
  indices.set(rows,result);
  return result;
}

export function agua(r) {
  return { abonado:r.abonado, clave:r.clave_catastral, nombre:r.nombre || r.inquilino,
    direccion:r.barrio_colonia, monto:r.valor, intereses:r.intereses, total:r.total,
    servicios:["agua","alcantarillado","barrido","recoleccion","desechos_peligrosos"].filter(k=>r[k]==="S") };
}
export function municipal(r) {
  const { monto, intereses } = r;
  return { clave:r.clave_catastral, nombre:r.nombre, direccion:r.direccion || r.caserio,
    periodo:r.ultimo_periodo_pagado,
    monto, intereses, total:monto == null || intereses == null ? null : Math.round((monto+intereses)*100)/100 };
}

const nombres = new WeakMap();
export const normalizarNombre = value => limpiar(value).normalize("NFD").replace(/\p{M}/gu,"").replace(/[^A-Z0-9]+/g," ").trim();
const porNombre = q => typeof q === "string" && !claveRural(q) && /\p{L}/u.test(q) && (!/\d/.test(q) || /\p{L}{2,}/u.test(q));
const limite = 50;

export function nombresDe(alcaldia) {
  if (!nombres.has(alcaldia)) nombres.set(alcaldia, alcaldia.map(r=>
    /^[A-Z0-9 ]+$/.test(r.nombre) ? r.nombre : normalizarNombre(r.nombre)));
  return nombres.get(alcaldia);
}

function buscarTitulares(query, aguas, alcaldia) {
  const nombre = normalizarNombre(query);
  if (nombre.replace(/ /g,"").length < 3 || query.length > 100)
    throw Object.assign(new Error("Ingresá al menos tres letras del titular municipal."),{status:400});
  const [primero,...otros] = nombre.split(" ").sort((a,b)=>b.length-a.length);
  const lista = nombresDe(alcaldia);
  const a = indice(aguas);
  const resultados = [];
  for (let i=0; i<lista.length; i++) {
    if (!lista[i].includes(primero) || !otros.every(t=>lista[i].includes(t))) continue;
    const r = alcaldia[i];
    const k = clave(r.clave_catastral);
    const exactas = a.claves.get(k) || [];
    const unidades = a.unidades.get(k) || [];
    const cuentas = [...exactas,...unidades];
    if (!cuentas.length) cuentas.push(null);
    for (const cuenta of cuentas) {
      resultados.push({aguas:cuenta?agua(cuenta):null, alcaldia:[municipal(r)], soloLote:unidades.includes(cuenta)});
      if (resultados.length>limite) return resultados;
    }
  }
  return resultados;
}

export function buscarCuentas(query, aguas, alcaldia) {
  if (porNombre(query)) return buscarTitulares(query, aguas, alcaldia);
  if (typeof query !== "string" || !/^[\dA-Za-z. -]{1,32}$/.test(query) || !/\d/.test(query))
    throw Object.assign(new Error("Ingresá una clave catastral o un número de abonado."),{status:400});
  const a = indice(aguas), m = indice(alcaldia, true);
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
export function padrones() {
  const version = getAlcaldiaVersion();
  const aguas = getMasterRecords(), alcaldia = getAlcaldiaRecords({reload:version !== versionMunicipal});
  versionMunicipal = version;
  return { aguas, alcaldia };
}

// La misma búsqueda, para otros servicios (Constancias).
export function buscarEnPadrones(q) {
  const { aguas, alcaldia } = padrones();
  return { resultados:buscarCuentas(q, aguas, alcaldia), disponible:aguas.length > 0 };
}

// Deja armados los índices y la foto de facturas: la primera búsqueda tras un despliegue
// los armaba ella misma y tardaba más de medio segundo.
export async function prepararConsulta() {
  const { aguas, alcaldia } = padrones();
  indice(aguas); indice(alcaldia, true); nombresDe(alcaldia);
  await leerTerceraEdad().catch(()=>null); // sin ella la búsqueda sigue igual, solo sin el sello
  await fotoFacturas();
}

// Lo buscado llega en el encabezado X-Consulta ("q=…"), así la dirección es siempre la misma y
// el navegador recuerda el permiso (OPTIONS): con ?q= lo pedía en cada búsqueda, un viaje de más.
// "preparar" solo deja listos el permiso, la conexión y los índices. ?q= sigue sirviendo.
export const PREPARAR = "preparar";
export function leerConsulta(req) {
  const cabecera = req.headers?.["x-consulta"];
  if (cabecera === undefined) return req.query?.q;
  try { return cabecera.startsWith("q=") ? decodeURIComponent(cabecera.slice(2)) : ""; } catch { return ""; }
}

export async function consultaCuentas(req,res,next) {
  try {
    if (req.headers["x-consulta"] === PREPARAR) {
      await prepararConsulta();
      return res.status(204).end();
    }
    const q = leerConsulta(req);
    const {meta} = await getClaveLookupMeta();
    const { aguas, alcaldia } = padrones();
    const inicio = performance.now();
    const resultados = buscarCuentas(q, aguas, alcaldia);
    const nombre = porNombre(q);
    const hayMas = nombre && resultados.length>limite;
    const lista = hayMas?resultados.slice(0,limite):resultados;
    const busqueda = performance.now();
    // Si la factura del ciclo ya se entregó: sale de una foto en memoria (ver facturaDelCicloService).
    const facturas = lista.some(r=>r.aguas) ? await fotoFacturas().catch(()=>null) : null;
    if (facturas) for (const r of lista) if (r.aguas) r.aguas.factura = facturaDeCuenta(facturas, r.aguas);
    // El sello de tercera edad es solo de Comercialización: el perfil Reclamos no recibe el dato.
    const mayores = req.authUser?.role === "comercializacion" && lista.some(r=>r.aguas) ? await leerTerceraEdad().catch(()=>null) : null;
    const corteTerceraEdad = mayores ? marcarTerceraEdad(lista, mayores) : null;
    res.set("Server-Timing", `buscar;dur=${(busqueda-inicio).toFixed(1)}, facturas;dur=${(performance.now()-busqueda).toFixed(1)}`);
    res.json({porNombre:nombre, hayMas, resultados:lista, aguas:{fecha:meta.updated_at, disponible:!!aguas.length},
      ...(corteTerceraEdad?{corteTerceraEdad}:{}),
      ciclo:facturas?{desde:facturas.desde, hasta:facturas.hasta}:null,
      alcaldia:{fecha:getAlcaldiaMetaInMemory().updated_at, disponible:!!alcaldia.length}});
  } catch (error) { next(error); }
}
