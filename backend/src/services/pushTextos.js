// Lo que se lee en la notificación del teléfono: un título que dice qué pasó y una línea con
// dónde o quién. El mensaje completo (número, clave, instrucciones) queda en la campana.
// No lleva nombre ni clave del abonado: se ve con la pantalla bloqueada.
// `tag`: una notificación nueva con el mismo tag reemplaza a la anterior.
import { toEntero, toIsoDate } from "./entregasRules.js";
import { nombreBarrioLegible } from "./entregasRepartoRules.js";

const clean = (valor) => String(valor ?? "").replace(/\s+/g, " ").trim();
const linea = (...partes) => partes.filter(Boolean).map(clean).filter(Boolean).join(" · ");
const cita = (donde, texto) => [clean(donde), clean(texto)].filter(Boolean).join(": ");
const barrio = (nombre) => {
  const limpio = clean(nombre);
  return limpio && limpio === limpio.toUpperCase() ? nombreBarrioLegible(limpio) : limpio;
};
const DIA = new Intl.DateTimeFormat("es-HN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
const dia = (fecha) => {
  const iso = toIsoDate(fecha);
  return iso ? DIA.format(new Date(`${iso}T00:00:00Z`)).replace(",", "") : "";
};

const tagLote = (lote) => `lote-${toEntero(lote.id)}`;
const tagReclamo = (reclamo) => `reclamo-${toEntero(reclamo.id)}`;

/* Control de entregas */
export const pushLote = (tipo, lote, quien = "") => ({
  title: tipo === "APERTURA" ? "Lote abierto" : "Lote cerrado",
  body: linea(barrio(lote.barrio_nombre), lote.responsable_nombre || quien),
  tag: tagLote(lote)
});

// `propio`: lo recibe el responsable del lote; si no, un gestor que necesita saber de quién es.
export const pushRecordatorio = (fase, lote, propio) => ({
  title: fase === "ATRASADO" ? "Lote atrasado sin cerrar" : propio ? "Cierra tu lote de hoy" : "Lote de hoy sin cerrar",
  body: linea(barrio(lote.barrio_nombre), fase === "ATRASADO" && dia(lote.fecha), !propio && (lote.responsable_nombre || "Sin responsable")),
  tag: tagLote(lote)
});

export const pushComentario = (autor, lote, texto) => ({
  title: `${clean(autor) || "Alguien"} comentó un lote`,
  body: cita(barrio(lote.barrio_nombre), texto)
});

export const pushDocumento = ({ plantilla, nota }, etiqueta, documento) => ({
  title: plantilla === "OTRO" ? "Aviso de la oficina" : etiqueta,
  body: cita(linea(clean(documento.numero_abonado) && `Abonado ${clean(documento.numero_abonado)}`, barrio(documento.barrio_nombre)), nota),
  tag: `documento-${toEntero(documento.id)}`
});

const LUGARES = ["", "Primer lugar", "Segundo lugar", "Tercer lugar"];
export const pushCompletado = ({ nombre, entregadas, lugar }, propio = false) => ({
  title: propio ? "¡Completaste tus barrios!" : `${clean(nombre)} completó sus barrios`,
  body: linea(LUGARES[lugar] || `Lugar ${lugar}`, `${Number(entregadas).toLocaleString("en-US")} ${entregadas === 1 ? "documento entregado" : "documentos entregados"}`)
});

export const pushCicloNuevo = (inicio, hoy) => ({
  title: "Nuevo ciclo de entregas",
  body: `${inicio > hoy ? "Empieza" : "Empezó"} el ${dia(inicio)}. Los barrios cuentan desde cero.`
});

/* Reclamos de entrega */
const datosReclamo = (reclamo) => linea(reclamo.motivo_etiqueta, barrio(reclamo.barrio_nombre));
export const pushReclamoNuevo = (reclamo, propio) => ({
  title: propio ? "Nuevo reclamo para ti" : "Nuevo reclamo de entrega",
  body: linea(datosReclamo(reclamo), !propio && (reclamo.responsable?.nombre || "Sin técnico")),
  tag: tagReclamo(reclamo)
});
export const pushReclamoAsignado = (reclamo) => ({ title: "Te asignaron un reclamo", body: datosReclamo(reclamo), tag: tagReclamo(reclamo) });
export const pushReclamoDevuelto = (reclamo, nota) => ({ title: "Te devolvieron un reclamo", body: cita(barrio(reclamo.barrio_nombre), nota), tag: tagReclamo(reclamo) });
export const pushReclamoRespondido = (reclamo) => ({
  title: `${clean(reclamo.respondido_por_nombre) || "El técnico"} respondió un reclamo`,
  body: cita(barrio(reclamo.barrio_nombre), reclamo.respuesta),
  tag: tagReclamo(reclamo)
});
const enumerar = (nombres, tope = 2) => {
  const unicos = [...new Set(nombres.map(barrio).filter(Boolean))];
  const resto = unicos.length - tope;
  return unicos.slice(0, tope).join(", ") + (resto > 0 ? ` y ${resto} más` : "");
};
export const pushReclamosPendientes = (reclamos = []) => (reclamos.length === 1
  ? { title: "Falta tu respuesta en un reclamo", body: enumerar([reclamos[0].barrio_nombre]), tag: tagReclamo(reclamos[0]) }
  : { title: `Falta tu respuesta en ${reclamos.length} reclamos`, body: enumerar(reclamos.map((fila) => fila.barrio_nombre)), tag: "reclamos-pendientes" });

/* Reclamos de servicio */
export const pushAtrasados = ({ total, problema, donde, dias }) => ({
  title: total === 1 ? "1 reclamo atrasado" : `${total} reclamos atrasados`,
  body: `${total === 1 ? "" : "El más antiguo: "}${linea(problema, barrio(donde), `${dias} días`)}`,
  tag: "servicio-atrasados"
});

/* Clandestinos e inspecciones */
export const pushAsignados = (total, barrios = []) => ({
  title: total === 1 ? "1 candidato para hacer ficha" : `${total} candidatos para hacer ficha`,
  body: enumerar(barrios.map((fila) => fila.barrio))
});

const TITULOS_INSPECCION = {
  nueva: "Nueva inspección para ti",
  reasignada: "Te asignaron una inspección",
  apoyo: "Te agregaron como apoyo en una inspección",
  reabierta: "Se reabrió tu inspección"
};
export const pushInspeccion = (tipo, inspeccion, detalle = "") => ({
  title: TITULOS_INSPECCION[tipo],
  body: linea(barrio(inspeccion.barrio_snapshot), detalle),
  tag: inspeccion.id ? `inspeccion-${toEntero(inspeccion.id)}` : ""
});
