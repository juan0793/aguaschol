// Reglas puras de "Mi día": qué va primero, cómo se dice la espera y cuánta agua hay.
import { DIAS_ATRASO, documentos, nombrePropio, plural } from "../reclamos/reclamosFormato.js";

export const tonoEspera = (dias) => (dias > DIAS_ATRASO ? "rojo" : dias > 0 ? "ocre" : "calma");

// La espera en grande: "8 días", "1 día" u "Hoy".
export const espera = (dias) => (dias > 0 ? { cifra: String(dias), unidad: dias === 1 ? "día" : "días" } : { cifra: "Hoy", unidad: "" });
// Días de calendario en Honduras, igual que los cuenta el servidor.
const DIA_HN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" });
export const hoyHn = (ahora = new Date()) => DIA_HN.format(ahora);
export const diasCalendario = (iso, ahora = new Date()) => Math.max(0, Math.round((Date.parse(hoyHn(ahora)) - Date.parse(hoyHn(new Date(iso)))) / 86400000));
// Lo que encabeza cada caso: "hace 8 días", "Hoy" o "Toca hoy" si el seguimiento ya cumplió.
export const marcaDe = (item, hoy) => {
  if (item.seguimiento && item.seguimiento <= hoy) {
    return item.seguimiento === hoy ? { cifra: "Toca", unidad: "hoy", tono: "ocre" } : { cifra: "Toca", unidad: "ya", tono: "rojo" };
  }
  return { antes: item.dias > 0 ? "hace" : "", ...espera(item.dias), tono: tonoEspera(item.dias) };
};
const hace = (dias) => (dias > 1 ? `desde hace ${dias} días` : dias === 1 ? "desde ayer" : "desde hoy");

export const nombreReclamo = (item) => nombrePropio(item?.abonado_nombre) || (item?.numero_abonado ? `Abonado ${item.numero_abonado}` : item?.clave_catastral || "Sin nombre en el padrón");

// De 0 a 1: los reclamos propios del ciclo que ya tienen respuesta. Sin reclamos, null.
export const nivelAgua = ({ pendientes = 0, respondidos = 0 } = {}) => {
  const total = pendientes + respondidos;
  return total ? respondidos / total : null;
};

const enumerar = (lista) => (lista.length < 2 ? lista[0] || "" : `${lista.slice(0, -1).join(", ")} y ${lista.at(-1)}`);

// Por dónde empezar: primero lo que ya se pasó de fecha, luego lo de hoy y al final el resto.
export const loPrimero = (dia = {}) => {
  const lote = dia.entregas?.items?.[0];
  const reclamo = dia.reclamos?.items?.[0];
  const inspeccion = dia.inspecciones?.items?.[0];
  const planHoy = dia.entregas?.plan_hoy || [];
  const barrio = dia.clandestinos?.items?.[0];

  if (lote?.dias > 0) return { frase: `Empieza por cerrar el lote de ${lote.barrio}: está abierto ${hace(lote.dias)}.`, accion: "Ir al lote", destino: { tipo: "lote", id: lote.id } };
  if (reclamo?.dias > DIAS_ATRASO) return { frase: `Empieza por el reclamo de ${nombreReclamo(reclamo)}: espera respuesta ${hace(reclamo.dias)}.`, accion: "Responder", destino: { tipo: "reclamo", id: reclamo.id } };
  if (inspeccion?.seguimiento && inspeccion.seguimiento <= dia.hoy) return { frase: `Toca volver a ${inspeccion.barrio || inspeccion.clave_catastral} por la inspección ${inspeccion.numero}.`, accion: "Abrir la inspección", destino: { tipo: "inspeccion", id: inspeccion.id } };
  if (lote) return { frase: `Hoy entregas ${lote.barrio}: ${documentos(lote.documentos, lote.tipo)}.`, accion: "Ir al lote", destino: { tipo: "lote", id: lote.id } };
  if (planHoy.length) return { frase: `Para hoy anotaste ${enumerar(planHoy.map((item) => item.nombre))}. Falta crear ${planHoy.length === 1 ? "el lote" : "los lotes"}.`, accion: "Ir a Entregas", destino: { tipo: "entregas" } };
  if (reclamo) return { frase: `Empieza por el reclamo de ${nombreReclamo(reclamo)}: espera respuesta ${hace(reclamo.dias)}.`, accion: "Responder", destino: { tipo: "reclamo", id: reclamo.id } };
  if (inspeccion) return { frase: `Sigue con la inspección ${inspeccion.numero}${inspeccion.barrio ? ` en ${inspeccion.barrio}` : ""}: la tienes ${hace(inspeccion.dias)}.`, accion: "Abrir la inspección", destino: { tipo: "inspeccion", id: inspeccion.id } };
  if (barrio) return { frase: `${plural(barrio.total, "casa te espera", "casas te esperan")} en ${barrio.barrio} para revisar si tiene${barrio.total === 1 ? "" : "n"} cuenta.`, accion: "Ver la lista", destino: { tipo: "banco", barrio: barrio.barrio } };
  return null;
};

// "Hoy llevas": solo lo que sí se hizo.
export const hechoHoy = (hecho) => {
  if (!hecho) return [];
  return [
    ["facturas", "documento entregado", "documentos entregados"],
    ["reclamos", "reclamo respondido", "reclamos respondidos"],
    ["inspecciones", "inspección finalizada", "inspecciones finalizadas"],
    ["puntos", "punto GPS marcado", "puntos GPS marcados"],
    ["candidatos", "casa revisada", "casas revisadas"]
  ].filter(([clave]) => hecho[clave] > 0).map(([clave, uno, varios]) => ({ clave, total: hecho[clave], texto: hecho[clave] === 1 ? uno : varios }));
};

const ZONA = "America/Tegucigalpa";
export const fechaLarga = (dia) => {
  const texto = new Date(`${dia}T18:00:00Z`).toLocaleDateString("es-HN", { timeZone: ZONA, weekday: "long", day: "numeric", month: "long" }).replace(",", "");
  return texto.charAt(0).toUpperCase() + texto.slice(1);
};
// "mañana" si lo es; el sábado, la próxima jornada es "el lunes".
export const cuandoJornada = (fecha, hoy) => {
  const dias = Math.round((Date.parse(fecha) - Date.parse(hoy)) / 86400000);
  return dias === 1 ? "mañana" : `el ${new Date(`${fecha}T18:00:00Z`).toLocaleDateString("es-HN", { timeZone: ZONA, weekday: "long" })}`;
};

// Las cuatro áreas, siempre en el mismo orden para encontrarlas de memoria.
export const armarAreas = (dia = {}) => {
  const { reclamos, entregas, inspecciones, clandestinos } = dia;
  const areas = [
    { clave: "reclamos", nombre: "Reclamos", destino: { tipo: "reclamos" }, dato: reclamos,
      titulo: reclamos && (reclamos.pendientes === 1 ? "reclamo por responder" : "reclamos por responder"),
      detalle: reclamos && (reclamos.equipo ? `Y ${reclamos.equipo} más del equipo` : ""),
      items: reclamos?.items.map((item) => ({ id: item.id, marca: marcaDe(item, dia.hoy), titulo: nombreReclamo(item), detalle: [item.barrio, item.motivo].filter(Boolean).join(" · "), destino: { tipo: "reclamo", id: item.id } })) },
    { clave: "entregas", nombre: "Entregas", destino: { tipo: "entregas" }, dato: entregas,
      titulo: entregas && (entregas.pendientes === 1 ? "lote abierto" : "lotes abiertos"),
      detalle: entregas?.pendientes > 1 ? `${plural(entregas.documentos, "documento", "documentos")} en la calle` : "",
      items: entregas?.items.map((item) => ({ id: item.id, marca: marcaDe(item, dia.hoy), titulo: item.barrio, detalle: documentos(item.documentos, item.tipo), destino: { tipo: "lote", id: item.id } })) },
    { clave: "inspecciones", nombre: "Inspecciones", destino: { tipo: "inspecciones" }, dato: inspecciones,
      titulo: inspecciones && (inspecciones.pendientes === 1 ? "inspección abierta" : "inspecciones abiertas"),
      detalle: inspecciones && [
        inspecciones.asignadas ? `${inspecciones.asignadas} sin empezar` : "",
        inspecciones.en_proceso ? `${inspecciones.en_proceso} en proceso` : "",
        inspecciones.seguimiento ? `${inspecciones.seguimiento} en seguimiento` : ""
      ].filter(Boolean).join(" · "),
      items: inspecciones?.items.map((item) => ({ id: item.id, marca: marcaDe(item, dia.hoy), titulo: item.motivo || item.numero, detalle: item.barrio, clave: item.clave_catastral, destino: { tipo: "inspeccion", id: item.id } })) },
    { clave: "clandestinos", nombre: "Clandestinos", destino: { tipo: "banco" }, dato: clandestinos,
      titulo: clandestinos && (clandestinos.pendientes === 1 ? "casa por revisar" : "casas por revisar"),
      detalle: clandestinos && `Llevas ${clandestinos.total - clandestinos.pendientes} de ${clandestinos.total}`,
      items: clandestinos?.items.map((item) => ({ id: item.barrio, marca: { cifra: String(item.total), unidad: item.total === 1 ? "casa" : "casas", tono: "calma" }, titulo: item.barrio, detalle: "", destino: { tipo: "banco", barrio: item.barrio } })) }
  ];
  return {
    pendientes: areas.filter((area) => area.dato?.pendientes > 0),
    // Sin ficha de personal enlazada, "cero reclamos y lotes" no significa que no tenga.
    libres: areas.filter((area) => area.dato && !area.dato.pendientes && (dia.vinculado !== false || !["reclamos", "entregas"].includes(area.clave))),
    fallidas: areas.filter((area) => !area.dato)
  };
};

// Los tres primeros del ciclo (los que ya terminaron y, si faltan, los más adelantados) y la
// felicitación de quien mira. Un servidor anterior solo manda a los que terminaron.
const LUGARES = ["", "primer", "segundo", "tercer"];
const DIA_CORTO = new Intl.DateTimeFormat("es-HN", { timeZone: ZONA, day: "numeric", month: "short" });
const detalleLugar = (fila) => (!fila.completado_en
  ? `Lleva ${fila.terminados} de ${plural(fila.barrios, "barrio", "barrios")}`
  : `Terminó ${plural(fila.barrios, "barrio", "barrios")} · ${DIA_CORTO.format(new Date(fila.completado_en)).replace(".", "")}`);
// La oficina abre la misma tarjeta desde el avance del mes, para cualquier técnico.
export const filaDeTecnico = (mes, id) => {
  const fila = mes?.tiempos?.find((item) => item.responsable_id === id);
  return fila ? { lugar: fila.lugar, nombre: fila.nombre, terminado: Boolean(fila.completado_en), tiempos: fila.tiempos, detalle: detalleLugar(fila) } : null;
};
export const armarPodio = (completados, { vistaPrevia = false } = {}) => {
  const primeros = completados?.primeros || [];
  if (!primeros.length) return null;
  const propio = completados.propio;
  const felicitacion = !propio ? "" : `${vistaPrevia ? "Terminó" : "¡Felicidades! Terminaste"} ${propio.barrios === 1 ? (vistaPrevia ? "su barrio" : "tu barrio") : `${vistaPrevia ? "sus" : "tus"} ${propio.barrios} barrios`}${LUGARES[propio.lugar] ? ` en ${LUGARES[propio.lugar]} lugar` : ""}.`;
  return {
    titulo: felicitacion || (primeros.every((fila) => fila.completado_en) ? (primeros.length === 1 ? "Ya terminó sus facturas del ciclo" : "Ya terminaron sus facturas del ciclo") : "Los que van adelante en las facturas del ciclo"),
    propio: Boolean(propio),
    lista: primeros.map((fila) => ({
      lugar: fila.lugar, propio: fila.propio, nombre: fila.propio && !vistaPrevia ? "Tú" : fila.nombre,
      terminado: Boolean(fila.completado_en),
      tiempos: fila.tiempos || null,
      detalle: detalleLugar(fila)
    }))
  };
};

// "3 h 20 min", "45 min", "2 h".
export const duracion = (minutos) => {
  const [horas, resto] = [Math.floor(minutos / 60), minutos % 60];
  return [horas ? `${horas} h` : "", resto || !horas ? `${resto} min` : ""].filter(Boolean).join(" ");
};
