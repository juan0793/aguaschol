// Constancias de "no tiene saldo pendiente porque no cuenta con los servicios". Reglas puras.
import { claveCanonica } from "../utils/claveCanonica.js";

export const TIPOS_CONSTANCIA = ["PERMISO", "DOMINIO_PLENO", "SIN_AGUA"];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const hoyHonduras = (ahora = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" }).format(ahora);

// "113-101-19", "113 101 19" y también las cifras seguidas de dos en dos ("051305").
export const leerClave = (valor) => {
  const texto = String(valor ?? "").trim();
  return claveCanonica(/^(?:\d{2}){3,4}$/.test(texto) ? texto.match(/\d{2}/g).join("-") : texto);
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

// Las cuentas de Aguas que desmienten la constancia: con algún servicio activo o con saldo.
export const cuentasEnContra = (resultados = []) => resultados
  .map((fila) => fila.aguas)
  .filter((cuenta) => cuenta && (cuenta.servicios.length > 0 || Number(cuenta.total) > 0))
  .map(({ abonado, clave, nombre, total, servicios }) => ({ abonado, clave, nombre, total, servicios }));
