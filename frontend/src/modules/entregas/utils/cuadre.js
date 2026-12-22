// Textos y filtros de la pantalla "Cuadre por técnico" (sin React, con pruebas). El
// cuadre lo calcula el servidor: facturas de cada barrio según el padrón (menos las que
// entrega otro departamento) contra lo registrado en los lotes de facturas del ciclo.

export const ESTADOS_CUADRE = {
  DE_MAS: { etiqueta: "De más", tono: "rojo" },
  FALTAN: { etiqueta: "Faltan", tono: "ocre" },
  SIN_PADRON: { etiqueta: "Sin padrón", tono: "ocre" },
  EN_RUTA: { etiqueta: "En ruta", tono: "azul" },
  PENDIENTE: { etiqueta: "Pendiente", tono: "gris" },
  CUADRA: { etiqueta: "Cuadra", tono: "verde" }
};

// Lo que pide revisar: registrado distinto de las facturas del barrio.
export const CON_DIFERENCIA = ["DE_MAS", "FALTAN", "SIN_PADRON"];

// "Con lote" va primero y es el de entrada: los barrios sin lote todavía son la mayoría
// al inicio del ciclo y taparían lo que ya se trabajó.
export const FILTROS = [
  { clave: "trabajados", etiqueta: "Con lote", estados: ["DE_MAS", "FALTAN", "SIN_PADRON", "EN_RUTA", "CUADRA"] },
  { clave: "diferencia", etiqueta: "Con diferencia", estados: CON_DIFERENCIA },
  { clave: "ruta", etiqueta: "En ruta", estados: ["EN_RUTA"] },
  { clave: "cuadra", etiqueta: "Cuadran", estados: ["CUADRA"] },
  { clave: "pendiente", etiqueta: "Pendientes", estados: ["PENDIENTE"] },
  { clave: "todo", etiqueta: "Todo", estados: null }
];

const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

export const cuantosEn = (estados = {}, lista = null) =>
  (lista || Object.keys(estados)).reduce((suma, estado) => suma + (estados[estado] || 0), 0);

// Deja a cada técnico solo los barrios del filtro y quita a quien se queda sin ninguno.
export const filtrarTecnicos = (tecnicos = [], clave = "todo") => {
  const filtro = FILTROS.find((item) => item.clave === clave);
  if (!filtro?.estados) return tecnicos;
  return tecnicos
    .map((tecnico) => ({ ...tecnico, barrios: tecnico.barrios.filter((barrio) => filtro.estados.includes(barrio.estado)) }))
    .filter((tecnico) => tecnico.barrios.length);
};

// Qué no cuadra, en palabras.
export const textoDiferencia = (barrio = {}) => {
  const diferencia = Number(barrio.diferencia) || 0;
  if (barrio.estado === "DE_MAS") return `Registraron ${plural(diferencia, "factura", "facturas")} de más`;
  if (barrio.estado === "FALTAN") return `Faltan ${plural(-diferencia, "factura", "facturas")} por registrar`;
  if (barrio.estado === "SIN_PADRON") return "El barrio no tiene cuentas en el padrón";
  if (barrio.estado === "EN_RUTA") return "Se compara al cerrar el lote";
  if (barrio.estado === "PENDIENTE") return "Sin lote en este ciclo";
  return "";
};

// "200 cuentas en el padrón − 5 en Exclusiones".
export const origenFacturas = (barrio = {}) => {
  if (barrio.corregido) {
    const { por, nota } = barrio.corregido;
    return `Total corregido${por ? ` por ${por}` : ""}${nota ? `: ${nota}` : ""}. Automático: ${barrio.automatico}`;
  }
  const base = `${plural(Number(barrio.padron) || 0, "cuenta", "cuentas")} en el padrón`;
  return barrio.excluidas ? `${base} − ${barrio.excluidas} en Exclusiones (las entrega otro departamento)` : base;
};

export const signoDiferencia = (diferencia) => {
  if (diferencia === null || diferencia === undefined) return "—";
  if (diferencia > 0) return `+${diferencia}`;
  if (diferencia < 0) return `−${Math.abs(diferencia)}`;
  return "0";
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
export const diaCorto = (iso) => {
  const [anio, mes, dia] = String(iso || "").split("-").map(Number);
  if (!anio || !mes || !dia) return "";
  return `${dia} ${MESES[mes - 1]}`;
};

export const rangoCiclo = (desde, hasta) => (desde && hasta ? `${diaCorto(desde)} al ${diaCorto(hasta)}` : "");
