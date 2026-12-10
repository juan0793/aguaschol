import { formatDate, formatNumber } from "./entregasFormatters.js";
import { barrioDe, etiquetaSolar } from "./solares.js";

// Textos de la ficha de un solar baldío y de la hoja de solares elegidos (pantalla,
// hoja impresa y PDF). La ficha llega de GET /entregas/solares/ficha: el solar, sus
// `ciclos` (del más viejo al más reciente) con la factura del ciclo, el técnico y la
// deuda del padrón de ese ciclo, un `resumen` y la `ubicacion`.

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
const recorte = (texto, largo) => {
  const limpio = String(texto ?? "").replace(/\s+/g, " ").trim();
  return limpio.length > largo ? `${limpio.slice(0, largo - 1)}…` : limpio;
};
export const motivoTexto = (codigo, motivos = []) =>
  motivos.find((item) => item.codigo === codigo)?.etiqueta
  || (codigo === "SOLAR_BALDIO" ? "Solar baldío" : String(codigo || "").replaceAll("_", " ").toLowerCase().replace(/^./, (letra) => letra.toUpperCase()));

// Por qué está en la lista: cada fuente con quién y cuándo. Es lo que la hoja de los
// elegidos pone como "Tomado como baldío".
// El motivo manda: un documento con el motivo «Solar baldío» cuenta por motivo; uno
// que lo detecta solo por su observación, por texto.
const porMotivoDe = (solar) => (solar.entregas || []).filter((item) => item.detecta && (item.detecta === "motivo" || item.motivo === "SOLAR_BALDIO"));
const porTextoDe = (solar) => (solar.entregas || []).filter((item) => item.detecta && item.detecta !== "motivo" && item.motivo !== "SOLAR_BALDIO");

export const tomadoComoBaldio = (solar = {}) => {
  const renglones = [];
  const porMotivo = porMotivoDe(solar);
  const porTexto = porTextoDe(solar);
  const quienes = (lista) => [...new Set(lista.map((item) => item.tecnico).filter(Boolean))].join(", ");
  if (porMotivo.length) {
    renglones.push(`El técnico anotó la factura con el motivo «Solar baldío» ${plural(porMotivo.length, "vez", "veces")} (última ${formatDate(porMotivo[0].fecha)}${quienes(porMotivo) ? `, ${quienes(porMotivo)}` : ""})`);
  }
  if (porTexto.length) {
    const texto = porTexto.find((item) => item.observacion)?.observacion;
    renglones.push(`La observación del técnico lo dice ${plural(porTexto.length, "vez", "veces")}${texto ? `: «${recorte(texto, 70)}»` : ""}${quienes(porTexto) ? ` (${quienes(porTexto)})` : ""}`);
  }
  if (solar.campo?.length) {
    const punto = solar.campo[0];
    renglones.push(`Marcado como lote baldío en campo${punto.fecha ? ` el ${formatDate(punto.fecha)}` : ""}${punto.comentario ? `: «${recorte(punto.comentario, 70)}»` : ""}`);
  }
  if (solar.manual) {
    renglones.push(`Agregado por administración${solar.manual.quien ? ` (${solar.manual.quien})` : ""}${solar.manual.fecha ? ` el ${formatDate(solar.manual.fecha)}` : ""}${solar.manual.nota ? `: ${recorte(solar.manual.nota, 70)}` : ""}`);
  }
  return renglones;
};

// Una sola línea para la hoja de los elegidos.
export const tomadoCorto = (solar = {}) => {
  const partes = [];
  const porMotivo = porMotivoDe(solar);
  if (porMotivo.length) partes.push(`Motivo «Solar baldío» (${porMotivo[0].tecnico || "técnico"}, ${formatDate(porMotivo[0].fecha)})`);
  else if (porTextoDe(solar).length) partes.push("Observación del técnico");
  if (solar.campo?.length) partes.push(`Campo${solar.campo[0].fecha ? ` (${formatDate(solar.campo[0].fecha)})` : ""}`);
  if (solar.manual) partes.push(`Administración${solar.manual.fecha ? ` (${formatDate(solar.manual.fecha)})` : ""}`);
  return partes.join(" · ");
};

// Descripción breve: nombre en el padrón y lo que escribió el técnico o se anotó en campo.
export const descripcionSolar = (solar = {}) => {
  const observacion = (solar.entregas || []).find((item) => item.detecta && item.observacion)?.observacion
    || solar.campo?.find((punto) => punto.comentario)?.comentario
    || solar.manual?.nota || "";
  return {
    nombre: solar.nombre || (solar.cuentas?.length ? "Sin nombre en el padrón" : "No está en el padrón"),
    cuenta: [solar.abonado ? `Abonado ${solar.abonado}` : "", solar.cuentas?.length > 1 ? `${solar.cuentas.length} cuentas` : ""].filter(Boolean).join(" · "),
    observacion: observacion ? `«${recorte(observacion, 90)}»` : ""
  };
};

export const ESTADOS_FACTURA = {
  SOBRANTE: { texto: "Sin entregar", tono: "sin" },
  REENTREGADA: { texto: "Sin entregar, re-entregada después", tono: "sin" },
  ENTREGADA: { texto: "Entregada", tono: "ok" },
  LOTE_ABIERTO: { texto: "En reparto", tono: "abierto" },
  SIN_LOTE: { texto: "Sin lote del barrio", tono: "nada" },
  SIN_BARRIO: { texto: "Sin barrio", tono: "nada" }
};

// La fila de un ciclo en palabras: factura, responsable y motivo u observación.
export const filaCiclo = (ciclo = {}, motivos = []) => {
  const estado = ESTADOS_FACTURA[ciclo.estado] || ESTADOS_FACTURA.SIN_LOTE;
  const documento = ciclo.documentos?.[0];
  const detalle = documento
    ? [motivoTexto(documento.motivo, motivos), documento.observacion ? `«${recorte(documento.observacion, 48)}»` : ""].filter(Boolean).join(" · ")
    : "";
  return {
    factura: estado.texto,
    tono: estado.tono,
    fecha: ciclo.fecha ? formatDate(ciclo.fecha) : "",
    tecnico: ciclo.tecnico || "—",
    detalle: `${detalle}${ciclo.documentos?.length > 1 ? ` (${ciclo.documentos.length} documentos)` : ""}`,
    como_solar: Boolean(ciclo.documentos?.some((item) => item.detecta))
  };
};

// Coordenadas y de dónde salen, por separado (la ficha las pone en dos renglones).
export const ubicacionPartes = (ubicacion) => {
  if (!ubicacion) return { coordenadas: "Sin coordenadas", fuente: "No se marcó en campo y la clave no aparece en el SIG" };
  const fuente = { campo: "Punto marcado en campo", sig_catastro: "Punto de catastro del SIG", sig_lote: "Lote del SIG" }[ubicacion.fuente] || "SIG";
  return {
    coordenadas: `${Number(ubicacion.lat).toFixed(6)}, ${Number(ubicacion.lng).toFixed(6)}`,
    fuente: `${fuente}${ubicacion.aproximada ? ` (aproximada${ubicacion.predio ? `, por el predio ${ubicacion.predio}` : ""})` : ""}`
  };
};

export const tituloFicha = (solar = {}) => `${etiquetaSolar(solar)} · ${barrioDe(solar)}`;

// Totales de la hoja de los elegidos.
export const totalesElegidos = (lista = []) => lista.reduce((suma, solar) => ({
  n: suma.n + 1,
  capital: suma.capital + Number(solar.saldo?.capital || 0),
  mora: suma.mora + Number(solar.saldo?.mora || 0),
  total: suma.total + Number(solar.saldo?.total || 0),
  confirmados: suma.confirmados + (solar.certeza === "confirmado" ? 1 : 0)
}), { n: 0, capital: 0, mora: 0, total: 0, confirmados: 0 });

export const nombreArchivo = (texto) => String(texto || "solar").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-zA-Z0-9]+/g, "-").replace(/^-|-$/g, "").toLowerCase();

// Facturas no entregadas de los solares que se ven (por ejemplo, los de un barrio):
// una fila por documento, la más reciente primero, con los datos del solar.
export const ESTADOS_DOCUMENTO = { PENDIENTE: "Pendiente", REENTREGADA: "Re-entregada", NO_LOCALIZADA: "No localizada", VENCIDA: "Vencida" };
export const facturasDeSolares = (lista = []) => lista
  .flatMap((solar) => (solar.entregas || []).map((documento) => ({ ...documento, solar })))
  .sort((a, b) => String(b.fecha).localeCompare(String(a.fecha)) || etiquetaSolar(a.solar).localeCompare(etiquetaSolar(b.solar), "es", { numeric: true }) || b.id - a.id);

export const resumenFacturas = (filas = []) => {
  const tecnicos = new Map();
  for (const fila of filas) {
    const nombre = fila.tecnico || "Sin técnico";
    const actual = tecnicos.get(nombre) || { tecnico: nombre, n: 0, como_solar: 0 };
    actual.n += 1;
    if (fila.detecta) actual.como_solar += 1;
    tecnicos.set(nombre, actual);
  }
  return {
    n: filas.length,
    como_solar: filas.filter((fila) => fila.detecta).length,
    solares: new Set(filas.map((fila) => fila.solar.llave)).size,
    desde: filas.at(-1)?.fecha || "",
    hasta: filas[0]?.fecha || "",
    por_tecnico: [...tecnicos.values()].sort((a, b) => b.n - a.n || a.tecnico.localeCompare(b.tecnico, "es"))
  };
};
