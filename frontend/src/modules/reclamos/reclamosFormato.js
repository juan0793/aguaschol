// Cómo se leen los reclamos de entrega en pantalla.
import { PIEZA_PERDIDA, esPiezaPerdida } from "../../utils/appVersion.js";

const ZONA = "America/Tegucigalpa";

export const ESTADOS = {
  SIN_RESPUESTA: { label: "Sin respuesta", tono: "ocre" },
  RESPONDIDO: { label: "Respondido", tono: "azul" },
  CERRADO: { label: "Archivado", tono: "verde" }
};

// Un reclamo sin respuesta de más de 3 días ya es atraso real.
export const DIAS_ATRASO = 3;

export const diasDesde = (iso, ahora = Date.now()) => Math.max(0, Math.floor((ahora - Date.parse(iso)) / 86400000));

export const fechaCorta = (valor) => {
  if (!valor) return "";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00`) : new Date(valor);
  return fecha.toLocaleDateString("es-HN", { timeZone: ZONA, day: "numeric", month: "long" });
};

// "4 dic": para los renglones de la lista.
export const fechaBreve = (iso) => {
  if (!iso) return "";
  const [, mes, dia] = periodoHn(iso).split("-").map(Number);
  return `${dia} ${MESES[mes - 1].slice(0, 3)}`;
};

// "martes 14 de octubre de 2026": el día de la semana va primero para ubicar la jornada.
export const fechaConDia = (valor) => {
  if (!valor) return "";
  const fecha = /^\d{4}-\d{2}-\d{2}$/.test(valor) ? new Date(`${valor}T12:00:00`) : new Date(valor);
  return fecha.toLocaleDateString("es-HN", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long", year: "numeric" }).replace(",", "");
};

export const fechaHora = (iso) =>
  iso ? new Date(iso).toLocaleString("es-HN", { timeZone: ZONA, day: "numeric", month: "long", hour: "numeric", minute: "2-digit" }) : "";

export function haceCuanto(iso, ahora = Date.now()) {
  const minutos = Math.max(0, Math.round((ahora - Date.parse(iso)) / 60000));
  if (!Number.isFinite(minutos)) return "";
  if (minutos < 1) return "ahora";
  if (minutos < 60) return `hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `hace ${horas} h`;
  const dias = Math.floor(horas / 24);
  return dias === 1 ? "ayer" : `hace ${dias} días`;
}

// Periodo del archivo en hora de Honduras: "2026-10-15", "2026-10" o "2026".
const PARTES_HN = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
export const periodoHn = (iso, agrupar = "dia") => {
  if (!iso) return "";
  const dia = PARTES_HN.format(new Date(iso));
  return agrupar === "anio" ? dia.slice(0, 4) : agrupar === "mes" ? dia.slice(0, 7) : dia;
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const tituloPeriodo = (periodo, agrupar = "dia") => {
  const [anio, mes, dia] = String(periodo).split("-");
  if (agrupar === "anio") return anio;
  if (agrupar === "mes") return `${MESES[Number(mes) - 1]} de ${anio}`;
  const hoy = periodoHn(new Date().toISOString());
  const ayer = periodoHn(new Date(Date.now() - 86400000).toISOString());
  const fecha = `${Number(dia)} de ${MESES[Number(mes) - 1]} de ${anio}`;
  return periodo === hoy ? `Hoy · ${fecha}` : periodo === ayer ? `Ayer · ${fecha}` : fecha;
};

// Filtro por fecha: "2026-10-15" es un día, "2026-10" un mes y "2026" un año.
export const modoFecha = (fecha = "") => ({ 4: "anio", 7: "mes", 10: "dia" }[fecha.length] || "");
export const moverFecha = (fecha, paso) => {
  const [anio, mes, dia] = fecha.split("-").map(Number);
  if (dia) return new Date(Date.UTC(anio, mes - 1, dia + paso)).toISOString().slice(0, 10);
  if (mes) return new Date(Date.UTC(anio, mes - 1 + paso, 1)).toISOString().slice(0, 7);
  return String(anio + paso);
};
// El botón del calendario: corto, y con el año solo si no es el de hoy.
export const tituloFiltro = (fecha = "", hoy = periodoHn(new Date().toISOString())) => {
  if (!fecha) return "Calendario";
  if (fecha === hoy) return "Hoy";
  if (fecha === moverFecha(hoy, -1)) return "Ayer";
  if (fecha.length === 4) return `Año ${fecha}`;
  const [anio, mes, dia] = fecha.split("-").map(Number);
  const deAnio = hoy.startsWith(`${anio}`) ? "" : ` de ${anio}`;
  if (dia) return `${dia} de ${MESES[mes - 1]}${deAnio}`;
  return `${MESES[mes - 1][0].toUpperCase()}${MESES[mes - 1].slice(1)}${deAnio}`;
};
// Un mes ("2026-10") en semanas de domingo a sábado; los días de otro mes van vacíos.
export const semanasDelMes = (mes) => {
  const [anio, numero] = mes.split("-").map(Number);
  const casillas = Array(new Date(Date.UTC(anio, numero - 1, 1)).getUTCDay()).fill("");
  for (let dia = 1; dia <= new Date(Date.UTC(anio, numero, 0)).getUTCDate(); dia += 1) casillas.push(`${mes}-${String(dia).padStart(2, "0")}`);
  while (casillas.length % 7) casillas.push("");
  return Array.from({ length: casillas.length / 7 }, (_, semana) => casillas.slice(semana * 7, semana * 7 + 7));
};

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export const documentos = (cantidad, tipo) =>
  tipo === "NOTA_COBRO" ? plural(cantidad, "nota de cobro", "notas de cobro") : plural(cantidad, "factura", "facturas");

// De dónde sale el técnico: el lote del ciclo, el reparto o la oficina.
export const origenTexto = ({ origen, lote } = {}) => {
  if (origen === "LOTE" && lote) return `Lote #${lote.id} del ${fechaCorta(lote.fecha)}${lote.estado === "ABIERTO" ? ", todavía abierto" : ""}`;
  if (origen === "REPARTO") return "Por el reparto: el barrio no tiene lote en este ciclo";
  if (origen === "OFICINA") return "Asignado por la oficina";
  return "Nadie tiene este barrio en el reparto";
};

export const inicial = (nombre = "") => String(nombre).trim().charAt(0).toUpperCase() || "?";

export const nombrePropio = (texto = "") =>
  String(texto).toLowerCase().replace(/(^|[\s.-])(\p{L})/gu, (_, borde, letra) => borde + letra.toUpperCase());

// Borrador de la respuesta, por usuario y reclamo: si falla el envío o se recarga la
// pestaña, lo escrito no se pierde (sessionStorage no sale de esta pestaña).
const llaveBorrador = (userId, reclamoId) => `aguaschol:reclamo-respuesta:${userId}:${reclamoId}`;
export const leerBorrador = (userId, reclamoId) => {
  try { return window.sessionStorage.getItem(llaveBorrador(userId, reclamoId)) || ""; } catch { return ""; }
};
export const guardarBorrador = (userId, reclamoId, texto) => {
  try {
    if (texto) window.sessionStorage.setItem(llaveBorrador(userId, reclamoId), texto);
    else window.sessionStorage.removeItem(llaveBorrador(userId, reclamoId));
  } catch { /* sin almacenamiento: el texto sigue en pantalla */ }
};

// Sin señal, fetch falla con un TypeError en inglés ("Failed to fetch"); se dice en
// palabras del equipo.
export const SIN_CONEXION = "Sin conexión. Se cargará cuando vuelva la señal.";
// Un archivo de una versión anterior y un error de programación también llegan como TypeError:
// se dicen aparte, para no culpar a la señal.
const DE_PROGRAMA = /is not a function|is not iterable|is not an object|is not a constructor|cannot (read|set|destructure)|undefined|null/i;
export const textoError = (error, sinRed = SIN_CONEXION) => {
  const mensaje = error?.message || "";
  if (esPiezaPerdida(error)) return globalThis.navigator?.onLine === false ? sinRed : PIEZA_PERDIDA;
  if (error instanceof TypeError && DE_PROGRAMA.test(mensaje)) return "Algo falló en la app. Recarga la página y vuelve a intentarlo; si sigue igual, avisa a administración.";
  return error instanceof TypeError || /failed to fetch|networkerror|load failed/i.test(mensaje) ? sinRed : mensaje || "Algo falló.";
};

export const leerJson = async (response, mensaje) => {
  const cuerpo = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(cuerpo.message || mensaje);
  return cuerpo;
};

// La oficina suele escribir el detalle del reclamo todo en mayúsculas, que en el teléfono
// se lee mal. Solo se pasa a minúsculas (con mayúscula al inicio de cada oración) cuando
// el texto no trae ninguna minúscula; lo escrito con mayúsculas y minúsculas no se toca.
export const textoLegible = (texto = "") => {
  const limpio = String(texto ?? "");
  if (/\p{Ll}/u.test(limpio) || !/\p{Lu}{3}/u.test(limpio)) return limpio;
  return limpio
    .toLocaleLowerCase("es")
    .replace(/(^|[.!?¡¿]\s*)(\p{L})/gu, (_, borde, letra) => borde + letra.toLocaleUpperCase("es"));
};

// Respuestas de un toque para el técnico. Tocar una la escribe en el cuadro (se puede
// completar); tocarla otra vez la quita.
export const RESPUESTAS_RAPIDAS = [
  "La entregué en la casa del abonado.",
  "La dejé con un vecino.",
  "Ya la volví a entregar.",
  "No había nadie en la casa.",
  "No encontré la dirección.",
  "Paso a entregarla mañana."
];
export const sumarRespuesta = (texto = "", frase = "") => {
  const actual = String(texto);
  if (actual.includes(frase)) return actual.replace(frase, "").replace(/ {2,}/g, " ").trim();
  return [actual.trim(), frase].filter(Boolean).join(" ");
};
