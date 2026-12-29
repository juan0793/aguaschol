// Un documento se describe una sola vez y de ahí salen la hoja y el PDF:
// {
//   titulo, detalle, archivo, orientacion: "portrait" | "landscape", reportType,
//   filtro:    [[etiqueta, valor]],
//   cifras:    [[valor, etiqueta, nota]],
//   secciones: [tabla | texto | lista | datos | imagen | renglones | firmas | { lado: [tabla, tabla] }],
//   nota, pie
// }
// Tabla:  { titulo, detalle, descripcion, columnas, filas, pie, vacio, salto }
//   columna: { titulo, alinear: "num" | "centro" | "mono" | "suave", ancho }
//   fila:    [celda, …]  |  { grupo, detalle }  (un subtítulo dentro de la tabla)
// `junto` (mm que no se parten entre hojas) y `pegado` (sin aire arriba) sirven para una serie de fichas.
// Texto:  { titulo, texto }   Lista: { titulo, lista: ["…"] }   Datos: { titulo, datos: [[etiqueta, valor]], columnas: 3 }
// Imagen: { titulo, imagen: { src, ancho, alto, maximo, leyenda } }  (ancho y alto en cualquier unidad; `maximo`, en mm)
// Texto y lista aceptan `tam` (puntos) para una carta.
// Firmas: { firmas: [{ nombre, cargo }], alto }  (solo documentos oficiales; `alto`, mm libres para firmar)
// Renglones: { titulo, renglones: 6 }  (líneas para escribir a mano)

// nota: un porcentaje al lado de la cifra o una aclaración debajo del texto.
// detalle: una o varias líneas grises debajo. tono: "rojo" | "verde" | "ocre" | "azul".
export const celda = (texto, { nota = "", detalle = "", cero = false, negrita = false, barra = null, tono = "", casilla = false, punto = "" } = {}) =>
  ({ texto: String(texto ?? ""), nota, detalle, cero, negrita, barra, tono, casilla, punto });
export const casilla = () => celda("", { casilla: true });

export const comoCelda = (valor) => (valor && typeof valor === "object" ? valor : celda(valor));
export const limpio = (texto) => String(texto ?? "").replace(/[\u00a0\u202f\u2009]/g, " ");
export const mayuscula = (texto) => String(texto ?? "").replace(/^\p{Ll}/u, (letra) => letra.toUpperCase());
export const esGrupo = (fila) => !Array.isArray(fila) && Boolean(fila?.grupo);
export const textoFiltro = (filtro = []) => filtro.filter(([, valor]) => valor).map(([etiqueta, valor]) => (etiqueta && etiqueta !== "Filtro" ? `${etiqueta}: ${valor}` : valor)).join("  ·  ");
export const num = (titulo) => ({ titulo, alinear: "num" });
export const plural = (n, uno, varios) => `${Number(n || 0).toLocaleString("es-HN")} ${Number(n) === 1 ? uno : varios}`;

// Una cifra de 1 lleva su nombre en singular: "Barrios sin asignar" pasa a "Barrio sin asignar".
const SEGUIDO = /^(sin|con|de|del|en|por|para|a|al|el|la|ya)$/i;
export const etiquetaCifra = (valor, etiqueta) => {
  if (String(valor).trim() !== "1") return etiqueta;
  const palabras = String(etiqueta).split(" "), corte = palabras.findIndex((palabra) => SEGUIDO.test(palabra));
  return palabras.map((palabra, i) => (corte >= 0 && i >= corte ? palabra : palabra.replace(/ciones$/, "ción").replace(/([aeiou])s$/, "$1"))).join(" ");
};

export const nombreArchivo = (texto) => String(texto || "documento").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);

export const fechaEmision = (fecha = new Date()) => limpio(new Intl.DateTimeFormat("es-HN", {
  timeZone: "America/Tegucigalpa", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"
}).format(fecha));
export const fechaDia = (valor) => {
  const fecha = new Date(/^\d{4}-\d{2}-\d{2}$/.test(String(valor)) ? `${valor}T12:00:00` : valor);
  return Number.isNaN(fecha.getTime()) ? "" : limpio(new Intl.DateTimeFormat("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "short", year: "numeric" }).format(fecha));
};
// El pie ya dice la empresa, el departamento y la fecha de impresión.
export const pieDe = (doc) => doc.pie || (doc.datosDel ? `Datos del ${fechaDia(doc.datosDel)}` : "");
