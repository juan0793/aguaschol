// Buscar clave de administración: responde desde los dos padrones en memoria, en un solo viaje.
// Una manzana llega completa (cada lote con lo de Aguas y todo lo de la Alcaldía): así la
// pantalla recorre los lotes sin volver a preguntar.
import { loteDeClave } from "../utils/claveCanonica.js";
import { resolveBarrioNameFromClave, versionCatalogoBarrios } from "./barrioCodeService.js";
import { leerBusqueda } from "./buscadorRules.js";
import { getAlcaldiaMetaInMemory, getClaveLookupMeta } from "./claveLookupService.js";
import { PREPARAR, agua, clave, indice, leerConsulta, municipal, normalizarNombre, nombresDe, numero, padrones, prepararConsulta } from "./consultaCuentas.js";
import { facturaDeCuenta } from "./facturaDelCicloRules.js";
import { fotoFacturas } from "./facturaDelCicloService.js";

const LIMITE = 50;
const NUMERICA = /^\d{2,3}(-\d{2,3}){2,3}$/;

const municipalCompleto = (r) => ({
  ...municipal(r), direccion: r.direccion || "", caserio: r.caserio || "", codigoCaserio: r.codigo_caserio || "",
  identidad: r.identificador || "", naturaleza: r.naturaleza || "", habita: r.habita_propietario || "",
  terreno: r.avaluo_terreno ?? null, edificacion: r.avaluo_edificacion ?? null
});
const deAguas = (r) => ({ ...agua(r), ...(r.inquilino && r.inquilino !== (r.nombre || r.inquilino) ? { inquilino: r.inquilino } : {}) });

// Barrio → manzana → lotes, con las claves de los dos padrones. Se arma una vez por importación.
const mapas = new WeakMap();
export function lugaresDe(aguas, alcaldia) {
  const previo = mapas.get(aguas);
  if (previo?.alcaldia === alcaldia) return previo;
  const barrios = new Map(), unidades = new Map();
  const anotar = (k) => {
    if (!NUMERICA.test(k) || k.startsWith("00-")) return; // "00" no es un barrio
    const [barrio, mz] = k.split("-"), base = loteDeClave(k);
    if (!barrios.has(barrio)) barrios.set(barrio, new Map());
    const manzanas = barrios.get(barrio);
    if (!manzanas.has(mz)) manzanas.set(mz, new Set());
    manzanas.get(mz).add(base);
  };
  for (const k of indice(aguas).claves.keys()) anotar(k);
  for (const k of indice(alcaldia, true).claves.keys()) {
    anotar(k);
    if (!NUMERICA.test(k) || k.split("-").length !== 4) continue;
    const base = loteDeClave(k);
    if (!unidades.has(base)) unidades.set(base, []);
    unidades.get(base).push(k);
  }
  const lugares = { alcaldia, barrios, unidades };
  mapas.set(aguas, lugares);
  return lugares;
}

// Lo que hay en un lote: cada cuenta de Aguas con su registro municipal (o el del lote) y,
// después, las claves de la Alcaldía que Aguas no tiene.
function filasDeLote(base, aguas, alcaldia) {
  const a = indice(aguas), m = indice(alcaldia, true), vistas = new Set();
  const cuentas = [...(a.claves.get(base) || []), ...(a.unidades.get(base) || [])];
  const filas = cuentas.map((row) => {
    const k = clave(row.clave_catastral), exactas = m.claves.get(k);
    const usada = exactas ? k : base;
    const registros = exactas || m.claves.get(base) || [];
    if (registros.length) vistas.add(usada);
    return { clave: k, base, aguas: deAguas(row), alcaldia: registros.map(municipalCompleto), soloLote: !exactas && registros.length > 0 };
  }).sort((x, y) => x.clave.localeCompare(y.clave));
  for (const k of [base, ...(lugaresDe(aguas, alcaldia).unidades.get(base) || [])]) {
    if (vistas.has(k) || !m.claves.has(k)) continue;
    filas.push({ clave: k, base, aguas: null, alcaldia: m.claves.get(k).map(municipalCompleto), soloLote: false, ...(cuentas.length ? { loteConCuenta: true } : {}) });
  }
  return filas;
}

const porNumero = (x, y) => x.localeCompare(y, "es", { numeric: true });
// Un código que no está en el catálogo toma el nombre de su primera cuenta en Aguas.
function nombreBarrio(codigo, aguas, alcaldia) {
  const nombre = resolveBarrioNameFromClave(`${codigo}-`);
  if (nombre) return nombre;
  const a = indice(aguas);
  for (const lotes of lugaresDe(aguas, alcaldia).barrios.get(codigo)?.values() || []) {
    for (const base of lotes) {
      const cuenta = (a.claves.get(base) || a.unidades.get(base))?.[0];
      if (cuenta?.barrio_colonia) return cuenta.barrio_colonia;
    }
  }
  return "";
}

function manzana({ barrio, mz }, aguas, alcaldia) {
  const lotes = lugaresDe(aguas, alcaldia).barrios.get(barrio)?.get(mz);
  if (!lotes) return null;
  return { barrio, nombre: nombreBarrio(barrio, aguas, alcaldia), mz, filas: [...lotes].sort(porNumero).flatMap((base) => filasDeLote(base, aguas, alcaldia)) };
}

function resumenBarrio(codigo, aguas, alcaldia) {
  const manzanas = lugaresDe(aguas, alcaldia).barrios.get(codigo);
  if (!manzanas) return null;
  const a = indice(aguas);
  const lista = [...manzanas].sort(([x], [y]) => porNumero(x, y)).map(([mz, lotes]) => [
    mz, lotes.size, [...lotes].filter((base) => !a.claves.has(base) && !a.unidades.has(base)).length
  ]);
  return { codigo, nombre: nombreBarrio(codigo, aguas, alcaldia), manzanas: lista, lotes: lista.reduce((n, x) => n + x[1], 0), sin: lista.reduce((n, x) => n + x[2], 0) };
}

// Una cuenta con la clave incompleta no tiene lote: se muestra igual, sin lugar en el plano.
function filaSuelta(row, esAguas, alcaldia) {
  const k = clave(row.clave_catastral);
  const registros = esAguas ? indice(alcaldia, true).claves.get(k) || [] : [row];
  return { clave: k || "", base: "", aguas: esAguas ? deAguas(row) : null, alcaldia: registros.map(municipalCompleto), soloLote: false };
}
const filaDeAguas = (row, aguas, alcaldia) => {
  const k = clave(row.clave_catastral);
  if (!NUMERICA.test(k)) return filaSuelta(row, true, alcaldia);
  return filasDeLote(loteDeClave(k), aguas, alcaldia).find((f) => f.clave === k && f.aguas?.abonado === row.abonado) || filaSuelta(row, true, alcaldia);
};
const filasDeMunicipal = (row, aguas, alcaldia) => {
  const k = clave(row.clave_catastral);
  if (!NUMERICA.test(k)) return [filaSuelta(row, false, alcaldia)];
  const filas = filasDeLote(loteDeClave(k), aguas, alcaldia).filter((f) => f.alcaldia.some((r) => clave(r.clave) === k));
  return filas.length ? filas : [filaSuelta(row, false, alcaldia)];
};

const nombresAguas = new WeakMap();
const nombresDeAguas = (aguas) => {
  if (!nombresAguas.has(aguas)) nombresAguas.set(aguas, aguas.map((r) => normalizarNombre(!r.inquilino || r.inquilino === r.nombre ? r.nombre || r.inquilino : `${r.nombre || ""} ${r.inquilino}`)));
  return nombresAguas.get(aguas);
};
const sinTipo = (nombre) => normalizarNombre(nombre).replace(/^(BARRIO|COLONIA|COL|BO|LOTIFICACION|RESIDENCIAL) /, "");

function porTexto(texto, aguas, alcaldia) {
  const palabras = normalizarNombre(texto).split(" ").filter(Boolean).sort((x, y) => y.length - x.length);
  const filas = new Map();
  const sumar = (fila) => filas.set(`${fila.clave}|${fila.aguas?.abonado || ""}|${fila.clave ? "" : fila.alcaldia[0]?.nombre || ""}`, fila);
  const coincide = (nombre) => palabras.every((p) => nombre.includes(p));
  if (!palabras.length) return { filas: [], barrios: [], hayMas: false };
  const listaAguas = nombresDeAguas(aguas), listaMunicipal = nombresDe(alcaldia);
  for (let i = 0; i < listaAguas.length && filas.size <= LIMITE; i += 1) if (coincide(listaAguas[i])) sumar(filaDeAguas(aguas[i], aguas, alcaldia));
  for (let i = 0; i < listaMunicipal.length && filas.size <= LIMITE; i += 1) if (coincide(listaMunicipal[i])) filasDeMunicipal(alcaldia[i], aguas, alcaldia).forEach(sumar);
  const buscado = sinTipo(texto), lugares = lugaresDe(aguas, alcaldia).barrios;
  const barrios = buscado.length < 3 ? [] : versionCatalogoBarrios()
    .filter((b) => b.activo && lugares.has(b.codigo) && sinTipo(b.barrio).includes(buscado))
    .slice(0, 6).map((b) => ({ codigo: b.codigo, nombre: b.barrio }));
  return { filas: [...filas.values()].slice(0, LIMITE), barrios, hayMas: filas.size > LIMITE };
}

export function buscarClaves(texto, aguas, alcaldia) {
  const que = leerBusqueda(texto);
  const cuentasDe = (n) => (indice(aguas).abonados.get(numero(n)) || []).map((row) => filaDeAguas(row, aguas, alcaldia));
  // Con un solo resultado llega también su manzana, para dibujarla de una vez.
  const conManzana = (filas, extra = {}) => {
    const lugares = new Set(filas.map((f) => f.base.split("-").slice(0, 2).join("-")));
    const [barrio, mz] = lugares.size === 1 && filas.length <= 3 ? [...lugares][0].split("-") : [];
    return { filas, manzana: barrio ? manzana({ barrio, mz }, aguas, alcaldia) : null, ...extra };
  };
  switch (que.tipo) {
    case "barrio": return { ...que, resumen: resumenBarrio(que.barrio, aguas, alcaldia), filas: que.numero ? cuentasDe(que.numero) : [] };
    case "manzana": case "clave": return { ...que, manzana: manzana(que, aguas, alcaldia), filas: [] };
    case "abonado": return { ...que, ...conManzana(cuentasDe(que.numero)) };
    case "rural": return { ...que, filas: (indice(alcaldia, true).claves.get(que.clave) || []).map((row) => filaSuelta(row, false, alcaldia)) };
    case "identidad": {
      const filas = [];
      for (const row of alcaldia) {
        if (!row.identificador || !row.identificador.replace(/\D/g, "").startsWith(que.cifras)) continue;
        filas.push(...filasDeMunicipal(row, aguas, alcaldia));
        if (filas.length > LIMITE) break;
      }
      return { ...que, ...conManzana(filas.slice(0, LIMITE), { hayMas: filas.length > LIMITE }) };
    }
    case "nombre": { const { filas, ...resto } = porTexto(que.texto, aguas, alcaldia); return { ...que, ...conManzana(filas, resto) }; }
    default: return { ...que, filas: [] };
  }
}

export async function prepararBuscador() {
  await prepararConsulta();
  const { aguas, alcaldia } = padrones();
  lugaresDe(aguas, alcaldia);
  nombresDeAguas(aguas);
}

// El estado de la factura es de Control de entregas: solo para quien ve a todo el equipo.
const VE_FACTURA = new Set(["admin", "operator", "gerente"]);
export async function buscadorClaves(req, res, next) {
  try {
    if (req.headers["x-consulta"] === PREPARAR) {
      await prepararBuscador();
      return res.status(204).end();
    }
    const { meta } = await getClaveLookupMeta();
    const { aguas, alcaldia } = padrones();
    const inicio = performance.now();
    const resultado = buscarClaves(leerConsulta(req), aguas, alcaldia);
    const buscado = performance.now();
    const filas = [...resultado.filas, ...(resultado.manzana?.filas || [])];
    const foto = VE_FACTURA.has(req.authUser?.role) && filas.some((f) => f.aguas) ? await fotoFacturas().catch(() => null) : null;
    if (foto) for (const f of filas) if (f.aguas) f.aguas.factura = facturaDeCuenta(foto, f.aguas);
    res.set("Server-Timing", `buscar;dur=${(buscado - inicio).toFixed(1)}, facturas;dur=${(performance.now() - buscado).toFixed(1)}`);
    res.json({ ...resultado, fechas: { aguas: aguas.length ? meta.updated_at : null, alcaldia: alcaldia.length ? getAlcaldiaMetaInMemory().updated_at : null } });
  } catch (error) { next(error); }
}
