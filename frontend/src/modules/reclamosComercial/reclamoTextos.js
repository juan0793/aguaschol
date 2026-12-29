// Qué se puede reclamar y cómo se lee cada reclamo en Comercialización. Las opciones son las
// mismas del servidor (entregasReclamosRules.js y serviciosReclamosRules.js): lo comprueba la prueba.
import { fechaCorta, nombrePropio } from "../reclamos/reclamosFormato.js";

export const MOTIVOS = [
  { codigo: "NO_LLEGO", etiqueta: "No le llegó" },
  { codigo: "LA_DE_OTRO", etiqueta: "Le llega la de otro" },
  { codigo: "OTRA_CASA", etiqueta: "La dejaron en otra casa" },
  { codigo: "TARDE", etiqueta: "Le llegó tarde" },
  { codigo: "DANADA", etiqueta: "Llegó dañada o mojada" },
  { codigo: "OTRO", etiqueta: "Otro" }
];
export const PROBLEMAS = [
  { codigo: "AGUA", etiqueta: "No llega el agua" },
  { codigo: "ALCANTARILLADO", etiqueta: "Alcantarillado roto o tapado" },
  { codigo: "BASURA", etiqueta: "No pasa la recolección de basura" },
  { codigo: "FUGA", etiqueta: "Fuga o tubería rota" },
  { codigo: "CALIDAD", etiqueta: "Agua sucia o con poca presión" },
  { codigo: "BARRIDO", etiqueta: "Barrido o calle dañada" },
  { codigo: "OTRO", etiqueta: "Otro problema" }
];
export const MAX_CANTIDAD = 24;
export const VACIO = { clase: "entrega", motivo: "", tipos: [], documento: "FACTURA", cantidad: 1, detalle: "", telefono: "" };

export const estaCerrado = ({ estado }) => estado === "CERRADO" || estado === "RESUELTO";
const ESTADOS = {
  SIN_RESPUESTA: ["Esperando respuesta", "ocre"], RESPONDIDO: ["Respondido", "azul"], CERRADO: ["Cerrado", "verde"],
  PENDIENTE: ["Pendiente", "ocre"], EN_ATENCION: ["En atención", "azul"], RESUELTO: ["Resuelto", "verde"]
};
export const estadoDe = ({ estado }) => { const [texto, tono] = ESTADOS[estado] || [estado, "gris"]; return { texto, tono }; };

export const personaDe = (item) => nombrePropio(item.abonado_nombre || "") || (item.numero_abonado ? `Abonado ${item.numero_abonado}` : item.clave_catastral || "Sin nombre");

// "No le llegó · 2 facturas", "Fuga o tubería rota · 3 llamadas".
export const queReclama = (item) => {
  const varias = item.cantidad > 1;
  if (item.clase === "servicio") return varias ? `${item.que_etiqueta} · ${item.cantidad} llamadas` : item.que_etiqueta;
  const nota = item.tipo_documento === "NOTA_COBRO";
  return varias || nota ? `${item.que_etiqueta} · ${varias ? `${item.cantidad} ` : ""}${nota ? (varias ? "notas de cobro" : "nota de cobro") : "facturas"}` : item.que_etiqueta;
};

// En qué va, con palabras que se le puedan decir al abonado en la ventanilla.
const punto = (texto) => (/[.!?…]$/.test(texto) ? texto : `${texto}.`);
export const enQueVa = (item) => {
  const partes = [];
  if (item.clase === "servicio") {
    if (item.estado === "PENDIENTE") partes.push("Todavía no lo atienden.");
    if (item.estado === "EN_ATENCION") partes.push(`Lo están atendiendo desde el ${fechaCorta(item.atendido_en)}.`);
    if (item.estado === "RESUELTO") partes.push(`Se resolvió el ${fechaCorta(item.cerrado_en)}.`);
    if (item.respuesta) partes.push(punto(item.respuesta));
    return partes.join(" ");
  }
  if (item.estado === "SIN_RESPUESTA") return item.tecnico ? `Falta que ${item.tecnico} diga qué pasó.` : "Todavía no tiene técnico.";
  if (item.respuesta) partes.push(`${item.atendio || "El técnico"} respondió: ${punto(item.respuesta)}`);
  if (item.estado === "CERRADO") {
    partes.push(`Se cerró el ${fechaCorta(item.cerrado_en)}${item.solucion ? `: ${item.solucion.toLowerCase()}` : ""}.`);
    if (item.nota_cierre) partes.push(punto(item.nota_cierre));
  }
  return partes.join(" ");
};

// Qué falta para poder guardar; vacío si está listo.
export const queFalta = (datos) => {
  const otro = datos.clase === "entrega" ? datos.motivo === "OTRO" : datos.tipos.includes("OTRO");
  if (datos.clase === "entrega" ? !datos.motivo : !datos.tipos.length) return datos.clase === "entrega" ? "Elige qué pasó con la factura." : "Marca qué problema tiene.";
  return otro && datos.detalle.trim().length < 5 ? "Con «Otro», escribe qué pasó." : "";
};

export const cuerpoDe = (cuenta, datos) => ({
  clase: datos.clase, clave_catastral: cuenta.clave_catastral, numero_abonado: cuenta.numero_abonado, detalle: datos.detalle.trim(),
  ...(datos.clase === "entrega" ? { motivo: datos.motivo, tipo_documento: datos.documento, cantidad: datos.cantidad || 1 } : { tipos: datos.tipos, telefono: datos.telefono.trim() })
});

// Los abiertos de lo mismo que se está por anotar.
export const yaReclamo = (cuenta, datos) => cuenta.reclamos.filter((item) => item.clase === datos.clase && !estaCerrado(item)
  && (datos.clase === "entrega" ? Boolean(datos.motivo) : datos.tipos.includes(item.que)));

// A quién le llega el reclamo, antes de guardarlo.
export const aQuien = (cuenta, clase) => {
  if (clase === "servicio") return "Lo verá la oficina de Reclamos.";
  const { origen, responsable, lote } = cuenta.entrega || {};
  if (!responsable) return "Ningún técnico tiene este barrio. Lo asigna la oficina de Reclamos.";
  if (origen === "LOTE" && lote) return lote.estado === "ABIERTO"
    ? `Le llega a ${responsable.nombre}, que anda repartiendo el barrio desde el ${fechaCorta(lote.fecha)}.`
    : `Le llega a ${responsable.nombre}, que repartió el barrio el ${fechaCorta(lote.fecha)}.`;
  return `Le llega a ${responsable.nombre}, el técnico del barrio.`;
};

// Si el técnico ya anotó esa factura como no entregada, se le puede decir en el momento.
export const facturaPendiente = ({ sobrante }) => {
  if (!sobrante || sobrante.estado === "CANCELADA") return "";
  const dia = fechaCorta(sobrante.fecha);
  return sobrante.estado === "REENTREGADA" ? `El ${dia} no se pudo entregar (${sobrante.motivo.toLowerCase()}) y después sí se entregó.`
    : `El técnico no pudo entregarla el ${dia}: ${sobrante.motivo.toLowerCase()}.`;
};

export const rapidez = (ms) => (ms ? `${(ms / 1000).toFixed(2)} s` : "al instante");
