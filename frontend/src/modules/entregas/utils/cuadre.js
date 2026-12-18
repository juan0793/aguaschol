// Textos y cálculos de la pantalla "Cuadre por técnico" (sin React, con pruebas).

export const ESTADOS_CUADRE = {
  DIFERENCIA: { etiqueta: "No cuadra", tono: "rojo" },
  SIN_CUADRE: { etiqueta: "Sin anotar", tono: "ocre" },
  FALTA_DEVOLUCION: { etiqueta: "Falta lo devuelto", tono: "ocre" },
  SIN_LOTE: { etiqueta: "Sin lote ese día", tono: "gris" },
  EN_RUTA: { etiqueta: "En ruta", tono: "azul" },
  CUADRA: { etiqueta: "Cuadra", tono: "verde" }
};
// Lo que pide atención, en el orden en que se atiende.
export const POR_ATENDER = ["DIFERENCIA", "SIN_CUADRE", "FALTA_DEVOLUCION", "SIN_LOTE"];

export const sumarDias = (iso, dias) => {
  const fecha = new Date(`${iso}T12:00:00Z`);
  fecha.setUTCDate(fecha.getUTCDate() + dias);
  return fecha.toISOString().slice(0, 10);
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const DIAS = ["dom", "lun", "mar", "mié", "jue", "vie", "sáb"];
export const diaCorto = (iso) => {
  const fecha = new Date(`${iso}T12:00:00Z`);
  if (Number.isNaN(fecha.getTime())) return "";
  return `${DIAS[fecha.getUTCDay()]} ${fecha.getUTCDate()} ${MESES[fecha.getUTCMonth()]}`;
};

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// Qué no cuadra, en palabras: "Le diste 5 más de lo asignado · devolvió 2 menos".
export const textoDiferencia = (fila = {}) => {
  if (fila.estado !== "DIFERENCIA") return "";
  const partes = [];
  const de = fila.dif_entregadas;
  if (de) partes.push(`Le diste ${plural(Math.abs(de), "documento", "documentos")} ${de > 0 ? "más" : "menos"} de lo que registró`);
  const dd = fila.dif_devueltas;
  if (dd) partes.push(`${partes.length ? "devolvió" : "Te devolvió"} ${plural(Math.abs(dd), "documento", "documentos")} ${dd > 0 ? "más" : "menos"} que sus sobrantes`);
  return partes.join(" · ");
};

export const filasDelDia = (filas = [], fecha, tipo) =>
  filas.filter((fila) => fila.fecha === fecha && fila.tipo_documento === tipo);

// Otros días del rango con algo por atender, del más reciente al más viejo.
export const pendientesDeOtrosDias = (filas = [], fecha, tipo) =>
  filas.filter((fila) => fila.fecha !== fecha && fila.tipo_documento === tipo && POR_ATENDER.includes(fila.estado));

// Un valor de casilla: "" es "sin anotar"; cualquier otra cosa debe ser un entero.
export const valorCasilla = (texto) => {
  const limpio = String(texto ?? "").trim();
  if (!limpio) return null;
  return /^\d+$/.test(limpio) ? Number(limpio) : NaN;
};
