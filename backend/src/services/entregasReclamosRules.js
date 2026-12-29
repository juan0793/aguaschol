// Reglas puras de los reclamos de entrega: buscar al abonado en el padron, decidir
// que tecnico responde por esa entrega y validar lo que llega por la API. Sin BD,
// para probarlas sin MySQL.

import { codigoBarrioDeClave } from "./entregasRepartoRules.js";
import { fail, toEntero } from "./entregasRules.js";
import { pushReclamoNuevo, pushReclamoRespondido } from "./pushTextos.js";
import { buscarPorNombre } from "./serviciosReclamosRules.js";

const clean = (value) => String(value ?? "").trim();
const soloDigitos = (value) => clean(value).replace(/\D/g, "");

export const MOTIVOS_RECLAMO = [
  { codigo: "NO_LLEGO", etiqueta: "No le llegó" },
  { codigo: "LA_DE_OTRO", etiqueta: "Le llega la de otro" },
  { codigo: "OTRA_CASA", etiqueta: "La dejaron en otra casa" },
  { codigo: "TARDE", etiqueta: "Le llegó tarde" },
  { codigo: "DANADA", etiqueta: "Llegó dañada o mojada" },
  { codigo: "OTRO", etiqueta: "Otro" }
];
const CODIGOS_MOTIVO = new Set(MOTIVOS_RECLAMO.map((motivo) => motivo.codigo));

// Cómo terminó el reclamo. No tiene columna propia: se guarda en el movimiento
// "entrega_reclamo_cerrado" del historial (audit_logs) y de ahí se lee.
export const SOLUCIONES_RECLAMO = [
  { codigo: "ENTREGADA", etiqueta: "Se entregó la factura" },
  { codigo: "DIRECCION", etiqueta: "Se corrigió la dirección" },
  { codigo: "NO_PROCEDIA", etiqueta: "No procedía", pide_nota: true }
];
export const etiquetaSolucion = (codigo) => SOLUCIONES_RECLAMO.find((solucion) => solucion.codigo === codigo)?.etiqueta || "";

export const ESTADOS_RECLAMO = ["SIN_RESPUESTA", "RESPONDIDO", "CERRADO"];
export const MAX_COINCIDENCIAS = 8;
export const MAX_CANTIDAD = 24;

const porNombre = (registros, entrada) => {
  const { total, hallados } = buscarPorNombre(registros, entrada, MAX_COINCIDENCIAS);
  return { coincidencias: hallados, total };
};

// Una clave lleva guiones o tiene 3-4 bloques; un abonado son solo digitos. Con solo
// digitos primero se busca como abonado y, si no aparece, como clave sin guiones.
export const buscarEnPadron = (registros = [], texto = "", normalizarClave = (valor) => valor) => {
  const entrada = clean(texto);
  if (!entrada) throw fail("Escribe la clave catastral, el número de abonado o el nombre.");
  // Tres letras seguidas son un nombre; las claves de aldea llevan dos ("JC-41-01").
  if (/\p{L}{3}/u.test(entrada)) return { campo: "nombre", consulta: entrada, ...porNombre(registros, entrada) };
  const digitos = soloDigitos(entrada);
  if (!digitos) throw fail("La clave o el abonado deben llevar números.");

  const porAbonado = () => registros.filter((item) => soloDigitos(item?.abonado) === digitos);
  const porClave = () => {
    let clave;
    try { clave = normalizarClave(entrada); } catch { return { clave: "", coincidencias: [] }; }
    const exacta = clave.split("-").length === 4;
    return {
      clave,
      coincidencias: registros.filter((item) => (exacta ? item?.clave_catastral === clave : item?.clave_base === clave))
    };
  };

  if (!entrada.includes("-")) {
    const abonados = porAbonado();
    if (abonados.length) return { campo: "abonado", consulta: digitos, coincidencias: abonados };
  }
  const { clave, coincidencias } = porClave();
  if (coincidencias.length || clave) return { campo: "clave", consulta: clave || entrada, coincidencias };
  return { campo: "abonado", consulta: digitos, coincidencias: [] };
};

// Datos del abonado que viajan al reclamo y a la pantalla. Nunca la deuda.
export const resumirAbonado = (registro = {}) => ({
  clave_catastral: clean(registro.clave_catastral),
  numero_abonado: clean(registro.abonado),
  abonado_nombre: clean(registro.inquilino || registro.nombre),
  barrio_colonia: clean(registro.barrio_colonia),
  barrio_codigo: codigoBarrioDeClave(registro.clave_catastral)
});

// Quien responde por la entrega: quien entrego ese barrio en el ciclo (el lote mas
// reciente, primero los ya cerrados) y, si no hay lote, quien lo tiene en el reparto.
// lotes: [{ id, fecha, estado, responsable_id, tipo_documento }]
export const elegirResponsable = ({ lotes = [], repartoResponsableId = null, tipoDocumento = "" } = {}) => {
  const delTipo = tipoDocumento ? lotes.filter((lote) => lote.tipo_documento === tipoDocumento) : [];
  const candidatos = delTipo.length ? delTipo : lotes;
  const ordenados = [...candidatos].sort((a, b) => {
    const cerradoA = a.estado === "ABIERTO" ? 0 : 1;
    const cerradoB = b.estado === "ABIERTO" ? 0 : 1;
    if (cerradoA !== cerradoB) return cerradoB - cerradoA;
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? 1 : -1;
    return toEntero(b.id) - toEntero(a.id);
  });
  const lote = ordenados[0];
  if (lote?.responsable_id) return { origen: "LOTE", responsable_id: toEntero(lote.responsable_id), lote_id: toEntero(lote.id) };
  if (repartoResponsableId) return { origen: "REPARTO", responsable_id: toEntero(repartoResponsableId), lote_id: null };
  return { origen: "NINGUNO", responsable_id: null, lote_id: null };
};

const texto = (value, max) => clean(value).slice(0, max);

export const normalizarReclamo = (payload = {}) => {
  const clave = texto(payload.clave_catastral, 30);
  const abonado = texto(payload.numero_abonado, 80);
  if (!clave && !abonado) throw fail("El reclamo necesita la clave catastral o el número de abonado.");
  const motivo = clean(payload.motivo).toUpperCase();
  if (!CODIGOS_MOTIVO.has(motivo)) throw fail("Elige el motivo del reclamo.");
  const detalle = texto(payload.detalle, 1000);
  if (motivo === "OTRO" && detalle.length < 5) throw fail("Con el motivo «Otro», cuenta qué pasó (mínimo 5 caracteres).");
  const tipo = clean(payload.tipo_documento).toUpperCase() || "FACTURA";
  if (!["FACTURA", "NOTA_COBRO"].includes(tipo)) throw fail("El tipo de documento no es válido.");
  const cantidad = payload.cantidad === undefined || payload.cantidad === "" ? 1 : toEntero(payload.cantidad);
  if (!(cantidad >= 1 && cantidad <= MAX_CANTIDAD)) throw fail(`La cantidad debe ser de 1 a ${MAX_CANTIDAD} documentos.`);
  const responsableTexto = clean(payload.responsable_id);
  const responsable_id = responsableTexto ? toEntero(responsableTexto) : null;
  if (responsableTexto && !(responsable_id > 0)) throw fail("El técnico indicado no es válido.");
  return {
    clave_catastral: clave,
    numero_abonado: abonado,
    tipo_documento: tipo,
    cantidad,
    motivo,
    detalle,
    responsable_id
  };
};

export const normalizarRespuesta = (payload = {}) => {
  const respuesta = texto(payload.respuesta, 1000);
  if (respuesta.length < 5) throw fail("Escribe qué pasó con la entrega (mínimo 5 caracteres).");
  return respuesta;
};

// Un cierre sin solución sigue valiendo: así archivan los teléfonos con la versión anterior.
export const normalizarCierre = (payload = {}) => {
  const codigo = clean(payload?.solucion).toUpperCase();
  const solucion = SOLUCIONES_RECLAMO.find((item) => item.codigo === codigo);
  if (codigo && !solucion) throw fail("Elige cómo se solucionó el reclamo.");
  const nota = texto(payload?.nota, 500);
  if (solucion?.pide_nota && nota.length < 5) throw fail("Escribe por qué no procedía (mínimo 5 caracteres).");
  return { solucion: solucion?.codigo || "", nota, avisado: payload?.avisado === true };
};

export const normalizarDevolucion = (payload = {}) => {
  const nota = texto(payload?.nota, 500);
  if (nota.length < 5) throw fail("Escribe qué le falta hacer al técnico (mínimo 5 caracteres).");
  return nota;
};

// Lo que el historial dice del estado de ahora: la solución si está archivado, o por qué se
// devolvió si volvió a esperar respuesta. movimientos: [{ action, details, actor, created_at }]
// del más viejo al más nuevo.
export const estadoDesdeMovimientos = (estado, movimientos = []) => {
  if (estado === "CERRADO") {
    const lugar = movimientos.findLastIndex((item) => item.action === "entrega_reclamo_cerrado");
    if (lugar < 0) return {};
    const { solucion = "", nota = "", avisado = false } = movimientos[lugar].details || {};
    const luego = movimientos.slice(lugar + 1).some((item) => item.action === "entrega_reclamo_avisado");
    return { solucion: solucion ? { codigo: solucion, etiqueta: etiquetaSolucion(solucion) } : null, nota_cierre: nota, avisado: Boolean(avisado) || luego };
  }
  if (estado === "SIN_RESPUESTA") {
    const devuelto = movimientos.findLast((item) => item.action === "entrega_reclamo_devuelto");
    if (devuelto) return { devuelto: { nota: devuelto.details?.nota || "", respuesta: devuelto.details?.respuesta || "", por: devuelto.actor || "", en: devuelto.created_at } };
  }
  return {};
};

// Los movimientos en palabras. Un archivado que se deshizo al momento no aparece. `extra` marca
// lo que no se ve en los tres pasos del reclamo: por eso se ofrece el historial.
const EXTRAS = new Set(["recordado", "devuelto", "reabierto"]);
export const armarHistorial = (movimientos = []) => {
  const eventos = [];
  for (const { action, actor, en, details } of movimientos) {
    const tipo = String(action).replace("entrega_reclamo_", "");
    const datos = details || {};
    if (tipo === "reabierto" && datos.deshacer) {
      const lugar = eventos.findLastIndex((evento) => evento.tipo === "cerrado");
      if (lugar >= 0) eventos.splice(lugar);
      continue;
    }
    const solucion = etiquetaSolucion(datos.solucion);
    const texto = {
      creado: "registró el reclamo",
      asignado: datos.nombre ? `se lo asignó a ${datos.nombre}` : "le quitó el técnico",
      recordado: `le recordó a ${datos.nombre || "el técnico"}`,
      respondido: `respondió${datos.respuesta ? `: ${datos.respuesta}` : ""}`,
      devuelto: `lo devolvió al técnico: ${datos.nota || ""}`,
      cerrado: `lo archivó${solucion ? `: ${solucion}` : ""}${datos.nota ? `. ${datos.nota}` : ""}`,
      avisado: "le avisó al abonado",
      reabierto: "lo reabrió"
    }[tipo];
    if (texto) eventos.push({ tipo, en, quien: actor || "La oficina", texto, extra: EXTRAS.has(tipo) });
  }
  return eventos;
};

// Medianoche de Honduras (UTC-6) del día de `ahora`, corrida `dias`.
export const medianocheHn = (dias = 0, ahora = new Date()) => {
  const [a, m, d] = periodoDe(ahora).split("-").map(Number);
  return new Date(Date.UTC(a, m - 1, d + dias, 6));
};

// Llave del periodo de una fecha en hora de Honduras: "2026-10-15", "2026-10" o "2026".
const PARTES_HN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" });
export const periodoDe = (fecha, agrupar = "dia") => {
  const instante = fecha instanceof Date ? fecha : new Date(fecha);
  if (!fecha || Number.isNaN(instante.getTime())) return "";
  const dia = PARTES_HN.format(instante);
  return agrupar === "anio" ? dia.slice(0, 4) : agrupar === "mes" ? dia.slice(0, 7) : dia;
};

// Un día, mes o año ("2026-10-15", "2026-10", "2026") como instantes [desde, hasta), de
// medianoche a medianoche de Honduras (UTC-6, sin horario de verano). Nulo si no es válido.
export const rangoDeFecha = (periodo) => {
  const [, anio, mes, dia] = /^(20\d{2})(?:-(\d{2})(?:-(\d{2}))?)?$/.exec(String(periodo ?? "").trim()) || [];
  if (!anio) return null;
  const instante = (a, m, d) => new Date(Date.UTC(a, m, d, 6));
  const [a, m, d] = [Number(anio), Number(mes || 1) - 1, Number(dia || 1)];
  const desde = instante(a, m, d);
  if (desde.getUTCMonth() !== m || desde.getUTCDate() !== d) return null; // 31 de febrero, mes 13
  return { desde, hasta: dia ? instante(a, m, d + 1) : mes ? instante(a, m + 1, 1) : instante(a + 1, 0, 1) };
};

// [{ periodo, total }] del más reciente al más antiguo.
export const contarPorPeriodo = (fechas = [], agrupar = "dia") => {
  const conteo = new Map();
  for (const fecha of fechas) {
    const periodo = periodoDe(fecha, agrupar);
    if (periodo) conteo.set(periodo, (conteo.get(periodo) || 0) + 1);
  }
  return [...conteo].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([periodo, total]) => ({ periodo, total }));
};

export const etiquetaMotivo = (codigo) => MOTIVOS_RECLAMO.find((motivo) => motivo.codigo === codigo)?.etiqueta || codigo;

// Cuando el técnico responde se enteran quien registró el reclamo y los supervisores
// (perfil Reclamos), una vez por persona y nunca quien respondió.
export const armarAvisosRespuesta = ({ reclamo, supervisores = [], autorId = null } = {}) => {
  const quien = reclamo.abonado_nombre || (reclamo.numero_abonado ? `abonado ${reclamo.numero_abonado}` : reclamo.clave_catastral || "sin clave");
  const body = `${reclamo.respondido_por_nombre || "El técnico"} respondió el reclamo #${reclamo.id} de ${quien}${reclamo.clave_catastral && quien !== reclamo.clave_catastral ? ` (${reclamo.clave_catastral})` : ""}: ${reclamo.respuesta}`.slice(0, 2000);
  const destinos = new Set([reclamo.created_by, ...supervisores.map((fila) => fila.id)].map(toEntero).filter((id) => id > 0 && id !== toEntero(autorId)));
  return [...destinos].map((recipient_user_id) => ({ recipient_user_id, body, push: pushReclamoRespondido(reclamo) }));
};

const quienReclama = (reclamo) => {
  const nombre = reclamo.abonado_nombre || (reclamo.numero_abonado ? `abonado ${reclamo.numero_abonado}` : "");
  return [nombre, nombre && reclamo.clave_catastral ? `(${reclamo.clave_catastral})` : reclamo.clave_catastral].filter(Boolean).join(" ") || "sin clave";
};
// Un aviso solo para el técnico: se lo asignaron o se lo devolvieron.
export const avisoAlTecnico = (tipo, reclamo, nota = "") => (tipo === "devuelto"
  ? `Te devolvieron el reclamo #${reclamo.id} de ${quienReclama(reclamo)}: ${nota}`
  : `Te asignaron el reclamo #${reclamo.id} de ${quienReclama(reclamo)}${reclamo.barrio_nombre ? `, ${reclamo.barrio_nombre}` : ""} · ${reclamo.motivo_etiqueta}. Escribe qué pasó en Reclamos de entrega.`).slice(0, 2000);

// Un recordatorio por técnico, aunque le falten varios. reclamos: del más antiguo al más nuevo.
export const avisoRecordatorio = (reclamos = []) => {
  if (reclamos.length === 1) return `Recordatorio: falta tu respuesta en el reclamo #${reclamos[0].id} de ${quienReclama(reclamos[0])}. Escribe qué pasó en Reclamos de entrega.`.slice(0, 2000);
  const cuatro = reclamos.slice(0, 4).map((reclamo) => `#${reclamo.id} de ${quienReclama(reclamo)}`).join("; ");
  return `Recordatorio: falta tu respuesta en ${reclamos.length} reclamos: ${cuatro}${reclamos.length > 4 ? ` y ${reclamos.length - 4} más` : ""}. Escribe qué pasó en Reclamos de entrega.`.slice(0, 2000);
};

// A quién avisa la campana al registrar un reclamo: al responsable (si tiene usuario)
// y a todo el equipo de campo, una vez por persona y nunca a quien lo registró.
// tecnicos: [{ id }] usuarios activos de campo y del perfil Reclamos.
export const armarAvisosReclamo = ({ reclamo, responsableUserId = null, tecnicos = [], autorId = null } = {}) => {
  const quien = [
    reclamo.numero_abonado ? `abonado ${reclamo.numero_abonado}` : "",
    reclamo.clave_catastral ? `(${reclamo.clave_catastral})` : ""
  ].filter(Boolean).join(" ") || "sin clave";
  const documentos = reclamo.tipo_documento === "NOTA_COBRO"
    ? `${reclamo.cantidad} ${reclamo.cantidad === 1 ? "nota de cobro" : "notas de cobro"}`
    : `${reclamo.cantidad} ${reclamo.cantidad === 1 ? "factura" : "facturas"}`;
  const resumen = `${quien}${reclamo.barrio_nombre ? `, ${reclamo.barrio_nombre}` : ""} · ${reclamo.motivo_etiqueta} · ${documentos}`;
  const nombre = reclamo.responsable?.nombre;
  const responsable = toEntero(responsableUserId) || null;
  const destinos = new Map();
  if (responsable && responsable !== toEntero(autorId)) {
    destinos.set(responsable, `Reclamo de entrega para ti: ${resumen}. Escribe qué pasó en Reclamos de entrega.`);
  }
  const paraEquipo = nombre
    ? `Nuevo reclamo de entrega para ${nombre}${responsable ? "" : " (no tiene usuario en la app)"}: ${resumen}.`
    : `Nuevo reclamo de entrega sin técnico asignado: ${resumen}.`;
  for (const tecnico of tecnicos) {
    const id = toEntero(tecnico?.id);
    if (!id || id === toEntero(autorId) || destinos.has(id)) continue;
    destinos.set(id, paraEquipo);
  }
  return [...destinos].map(([recipient_user_id, body]) => ({ recipient_user_id, body: body.slice(0, 2000), push: pushReclamoNuevo(reclamo, recipient_user_id === responsable) }));
};
