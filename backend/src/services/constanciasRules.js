// Constancias de que la clave no cuenta con los servicios, o de que sí tiene agua. Reglas puras.
import { claveCanonica, claveRural } from "../utils/claveCanonica.js";

export const TIPOS_CONSTANCIA = ["PERMISO", "DOMINIO_PLENO", "SIN_AGUA", "CON_AGUA"];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const hoyHonduras = (ahora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);

// "113-101-19", "113 101 19", las cifras seguidas de dos en dos ("051305") y las de aldea ("ID-14-26").
export const leerClave = (valor) => {
  const texto = String(valor ?? "").trim();
  return claveRural(texto) || claveCanonica(/^(?:\d{2}){3,4}$/.test(texto) ? texto.match(/\d{2}/g).join("-") : texto);
};

const mayusculas = (valor) => String(valor ?? "").normalize("NFC").replace(/\s+/g, " ").trim().toLocaleUpperCase("es");
const fechaValida = (texto) => {
  const fecha = new Date(`${texto}T12:00:00Z`);
  return /^20\d{2}-\d{2}-\d{2}$/.test(texto) && !Number.isNaN(fecha.getTime()) && fecha.toISOString().slice(0, 10) === texto;
};

export const normalizarConstancia = (payload = {}, ahora = new Date()) => {
  const clave = leerClave(payload.clave);
  if (!clave) throw fail("Escribe la clave catastral completa, por ejemplo 113-101-19.");
  const tipo = String(payload.tipo ?? "");
  if (!TIPOS_CONSTANCIA.includes(tipo)) throw fail("Elige para qué es la constancia.");
  const nombre = mayusculas(payload.nombre), barrio = mayusculas(payload.barrio);
  if (nombre.length < 3) throw fail("Escribe el nombre del propietario.");
  if (barrio.length < 3) throw fail("Escribe el barrio.");
  if (nombre.length > 180 || barrio.length > 180) throw fail("El nombre y el barrio llevan hasta 180 letras.");
  const fecha = String(payload.fecha || hoyHonduras(ahora));
  if (!fechaValida(fecha)) throw fail("La fecha no es válida.");
  if (fecha > hoyHonduras(ahora)) throw fail("La fecha no puede ser de un día que todavía no llega.");
  return { clave, tipo, nombre, barrio, fecha };
};

// Los abonados de Aguas en la clave. `impide`: tiene algún servicio activo o saldo, y desmiente la constancia.
export const abonadosDeClave = (resultados = []) => resultados
  .map((fila) => fila.aguas)
  .filter(Boolean)
  .map(({ abonado, clave, nombre, total, servicios }) => ({ abonado, clave, nombre, total, servicios, impide: servicios.length > 0 || Number(total) > 0 }));
export const cuentasEnContra = (resultados) => abonadosDeClave(resultados).filter((cuenta) => cuenta.impide);
// ¿El padrón desmiente la hoja? "Sí posee agua" necesita una cuenta con agua activa en la misma
// clave: la de otra unidad del lote no basta. Las demás, que no haya servicios ni saldo.
export const desmentida = (tipo, resultados, lote = "") => tipo === "CON_AGUA"
  ? Boolean(lote) || !abonadosDeClave(resultados).some((cuenta) => cuenta.servicios.includes("agua"))
  : cuentasEnContra(resultados).length > 0;

// Los nombres que se conocen de la clave, el más confiable primero: el de su última constancia
// (alguien ya lo revisó), el de la Alcaldía y el de Aguas. Se llena el primero y se ofrecen los demás.
export const nombresDeClave = (resultados = [], anterior = null, deLote = false) => {
  const vistos = new Map();
  const agregar = (nombre, origen) => {
    const limpio = mayusculas(nombre);
    if (limpio.length > 2 && !vistos.has(limpio)) vistos.set(limpio, { nombre: limpio, origen });
  };
  agregar(anterior?.nombre, "constancia");
  for (const fila of resultados) if (!fila.soloLote) for (const { nombre } of fila.alcaldia) agregar(nombre, deLote ? "lote" : "alcaldia");
  for (const fila of resultados) agregar(fila.aguas?.nombre, deLote ? "lote" : "aguas");
  return [...vistos.values()].slice(0, 4);
};

// Lo escrito en la búsqueda: una fecha ("25/12/2026", "25-12-2026", "12/2026"), un número de
// abonado, una clave entera o palabras del nombre, del barrio o parte de la clave.
export const leerBusqueda = (valor) => {
  const texto = String(valor ?? "").trim().slice(0, 80);
  const dos = (parte) => parte.padStart(2, "0");
  const [, dia, mes, anio] = /^(\d{1,2})[/.-](\d{1,2})[/.-](20\d{2})$/.exec(texto) || /^(\d{1,2})\/(\d{1,2})\/(\d{2})$/.exec(texto) || [];
  if (anio) return { fecha: `${anio.padStart(4, "20")}-${dos(mes)}-${dos(dia)}` };
  const [, soloMes, suAnio] = /^(\d{1,2})[/.-](20\d{2})$/.exec(texto) || [];
  if (suAnio) return { fecha: `${suAnio}-${dos(soloMes)}` };
  if (/^\d{1,5}$/.test(texto)) return { numero: texto };
  const clave = leerClave(texto);
  return clave ? { clave } : { palabras: texto.split(/\s+/).filter(Boolean) };
};

// El WHERE de la lista. `claves`: las del abonado escrito, según el padrón.
export const filtroConstancias = ({ q, fecha, claves = [] } = {}) => {
  const busqueda = leerBusqueda(q);
  const partes = [], params = [];
  const agregar = (sql, ...valores) => { partes.push(sql); params.push(...valores); };
  for (const periodo of [busqueda.fecha, /^20\d{2}(-\d{2}){0,2}$/.test(fecha) ? fecha : ""]) {
    if (periodo) agregar("DATE_FORMAT(fecha, '%Y-%m-%d') LIKE ?", `${periodo}%`);
  }
  if (busqueda.clave) agregar("(clave_catastral = ? OR clave_catastral LIKE ?)", busqueda.clave, `${busqueda.clave}-%`);
  if (busqueda.numero) {
    // Un número corto también puede ser un bloque de la clave: "113" encuentra 113-101-19.
    const bloque = `%-${busqueda.numero.padStart(2, "0")}-%`;
    agregar(`(CONCAT('-', clave_catastral, '-') LIKE ?${claves.length ? " OR clave_catastral IN (?)" : ""})`, bloque, ...(claves.length ? [claves] : []));
  }
  for (const palabra of busqueda.palabras || []) agregar("CONCAT_WS(' ', clave_catastral, nombre, barrio) LIKE ?", `%${palabra.replace(/[\\%_]/g, "\\$&")}%`);
  return { donde: partes.length ? `WHERE ${partes.join(" AND ")}` : "", params };
};
