// Supervisión de Puntos GPS (solo administración): quién marcó cada punto, a qué hora y
// cuánto rindió cada técnico en la jornada. Reglas puras, sin React, para la pantalla y el
// informe en PDF (informeTecnicosPdf.js). Las horas son las del navegador (Honduras).
// Mismo orden que POINT_TYPE_ORDER de pointTypes.js (no se importa: ese archivo trae
// constantes de la app y estas reglas se prueban con node --test).
export const TIPOS_PUNTO = ["caja_registro", "descarga", "pozo", "negocio_local_comercial", "alerta", "punto_observado"];
const POINT_TYPE_ORDER = TIPOS_PUNTO;

// Un color por técnico. Se asigna por orden alfabético dentro de la jornada, así no cambia
// al filtrar. Evita los tonos de los tipos de punto para no confundir el anillo con la figura.
export const COLORES_TECNICO = ["#1465d9", "#e07b00", "#0f9d76", "#c2417f", "#7c4ddb", "#d23c3c", "#0e8fb0", "#5f8a12", "#a0620a", "#55657a"];

export const ESTADOS_VALIDACION = {
  pending: "Sin revisar",
  approved: "Aprobado",
  needs_correction: "Por corregir",
  corrected: "Corregido"
};

export const claveTecnico = (point = {}) => {
  if (point.created_by !== null && point.created_by !== undefined && point.created_by !== "") return `u${point.created_by}`;
  const nombre = String(point.created_by_name || "").trim();
  if (nombre) return `n${nombre}`;
  return point.pending ? "local" : "sin";
};

export const nombreTecnico = (point = {}) => {
  const nombre = String(point.created_by_name || "").trim();
  if (nombre) return nombre;
  if (point.pending) return "Este equipo (por enviar)";
  if (point.created_by) return `Usuario ${point.created_by}`;
  return "Sin técnico";
};

export const inicialesDe = (nombre = "") => {
  const partes = String(nombre).trim().split(/\s+/).filter((parte) => /^[\p{L}\d]/u.test(parte));
  if (!partes.length) return "?";
  if (partes.length === 1) return partes[0].slice(0, 2).toUpperCase();
  return `${partes[0][0]}${partes[partes.length > 2 ? 2 : 1][0]}`.toUpperCase();
};

export const fechaDe = (point = {}) => {
  const fecha = new Date(point.created_at);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
};

export const horaDe = (point) => fechaDe(point)?.getHours() ?? null;

const precisionDe = (point) => {
  const valor = Number(point?.accuracy_meters);
  return point?.accuracy_meters !== null && point?.accuracy_meters !== undefined && point?.accuracy_meters !== "" && Number.isFinite(valor) ? valor : null;
};

/** Cifras de un grupo de puntos (de un técnico o de todo el equipo). */
export function medirPuntos(puntos = []) {
  const fechas = puntos.map(fechaDe).filter(Boolean).sort((a, b) => a - b);
  const porTipo = Object.fromEntries(POINT_TYPE_ORDER.map((tipo) => [tipo, 0]));
  const porHora = new Map();
  let sumaPrecision = 0;
  let conPrecision = 0;
  let viviendas = 0;
  const porEstado = { pending: 0, approved: 0, needs_correction: 0, corrected: 0 };
  for (const punto of puntos) {
    const tipo = POINT_TYPE_ORDER.includes(punto.point_type) ? punto.point_type : "punto_observado";
    porTipo[tipo] += 1;
    const hora = horaDe(punto);
    if (hora !== null) porHora.set(hora, (porHora.get(hora) || 0) + 1);
    const precision = precisionDe(punto);
    if (precision !== null) {
      sumaPrecision += precision;
      conPrecision += 1;
    }
    viviendas += Math.max(1, Number(punto.housing_units) || 1);
    const estado = punto.validation_status in porEstado ? punto.validation_status : "pending";
    porEstado[estado] += 1;
  }
  let mayorPausaMin = 0;
  let pausaDesde = null;
  for (let indice = 1; indice < fechas.length; indice += 1) {
    const pausa = (fechas[indice] - fechas[indice - 1]) / 60000;
    if (pausa > mayorPausaMin) {
      mayorPausaMin = pausa;
      pausaDesde = fechas[indice - 1];
    }
  }
  const primero = fechas[0] || null;
  const ultimo = fechas[fechas.length - 1] || null;
  const horasActivas = porHora.size;
  return {
    total: puntos.length,
    porTipo,
    porHora,
    porEstado,
    viviendas,
    primero,
    ultimo,
    duracionMin: primero && ultimo ? Math.round((ultimo - primero) / 60000) : 0,
    horasActivas,
    // Puntos por cada hora del reloj en que marcó algo.
    ritmo: horasActivas ? puntos.length / horasActivas : 0,
    mayorPausaMin: Math.round(mayorPausaMin),
    pausaDesde,
    precisionMedia: conPrecision ? sumaPrecision / conPrecision : null,
    conGps: conPrecision,
    aMano: puntos.length - conPrecision
  };
}

/**
 * Técnicos de la jornada, en orden alfabético, con su color y sus cifras.
 * `colores` (clave → color) conserva los colores de la jornada completa al medir un filtro.
 */
export function tecnicosDeJornada(puntos = [], colores = null) {
  const grupos = new Map();
  for (const punto of puntos) {
    const clave = claveTecnico(punto);
    if (!grupos.has(clave)) grupos.set(clave, { clave, nombre: nombreTecnico(punto), puntos: [] });
    grupos.get(clave).puntos.push(punto);
  }
  return [...grupos.values()]
    .sort((a, b) => a.nombre.localeCompare(b.nombre, "es", { sensitivity: "base" }))
    .map((grupo, indice) => ({
      ...grupo,
      iniciales: inicialesDe(grupo.nombre),
      color: colores?.get(grupo.clave) || COLORES_TECNICO[indice % COLORES_TECNICO.length],
      ...medirPuntos(grupo.puntos)
    }));
}

export const FILTRO_VACIO = Object.freeze({ tecnicos: [], desde: null, hasta: null });

export const hayFiltro = (filtro = FILTRO_VACIO) => Boolean(filtro.tecnicos?.length) || filtro.desde !== null || filtro.hasta !== null;

/** Puntos que cumplen el filtro: técnicos elegidos (ninguno = todos) y rango de horas (inclusivo). */
export function filtrarPuntos(puntos = [], filtro = FILTRO_VACIO) {
  const elegidos = new Set(filtro.tecnicos || []);
  const desde = filtro.desde ?? null;
  const hasta = filtro.hasta ?? null;
  return puntos.filter((punto) => {
    if (elegidos.size && !elegidos.has(claveTecnico(punto))) return false;
    if (desde === null && hasta === null) return true;
    const hora = horaDe(punto);
    if (hora === null) return false;
    if (desde !== null && hora < desde) return false;
    if (hasta !== null && hora > hasta) return false;
    return true;
  });
}

export const alternarTecnico = (filtro, clave) => {
  const actuales = filtro.tecnicos || [];
  const tecnicos = actuales.includes(clave) ? actuales.filter((item) => item !== clave) : [...actuales, clave];
  return { ...filtro, tecnicos };
};

/**
 * Tabla técnico × hora. `horas` va de la primera a la última hora con puntos (sin huecos),
 * `filas` trae los conteos por hora de cada técnico y `totales` los del equipo.
 */
export function matrizPorHora(tecnicos = []) {
  const todas = tecnicos.flatMap((tecnico) => [...tecnico.porHora.keys()]);
  if (!todas.length) return { horas: [], filas: [], totales: [], maximo: 0, maximoTotal: 0 };
  const inicio = Math.min(...todas);
  const fin = Math.max(...todas);
  const horas = Array.from({ length: fin - inicio + 1 }, (_, indice) => inicio + indice);
  const filas = tecnicos.map((tecnico) => ({ tecnico, conteos: horas.map((hora) => tecnico.porHora.get(hora) || 0) }));
  const totales = horas.map((_, indice) => filas.reduce((suma, fila) => suma + fila.conteos[indice], 0));
  return {
    horas,
    filas,
    totales,
    maximo: Math.max(0, ...filas.flatMap((fila) => fila.conteos)),
    maximoTotal: Math.max(0, ...totales)
  };
}

/** Resumen del equipo para la franja de cifras y la primera hoja del informe. */
export function resumenEquipo(tecnicos = []) {
  const puntos = tecnicos.flatMap((tecnico) => tecnico.puntos);
  const equipo = medirPuntos(puntos);
  const conPuntos = tecnicos.filter((tecnico) => tecnico.total > 0);
  const masPuntos = [...conPuntos].sort((a, b) => b.total - a.total)[0] || null;
  const matriz = matrizPorHora(tecnicos);
  const horaPico = matriz.totales.length ? matriz.horas[matriz.totales.indexOf(matriz.maximoTotal)] : null;
  return {
    ...equipo,
    tecnicos: conPuntos.length,
    promedioPorTecnico: conPuntos.length ? equipo.total / conPuntos.length : 0,
    masPuntos,
    horaPico
  };
}

// ── Textos ────────────────────────────────────────────────────────────────

const FORMATO_HORA = new Intl.DateTimeFormat("es-HN", { hour: "numeric", minute: "2-digit" });

export const textoHora = (fecha) => (fecha ? FORMATO_HORA.format(fecha) : "—");

export const textoHoraRedonda = (hora) => {
  if (hora === null || hora === undefined) return "—";
  const sufijo = hora < 12 ? "a. m." : "p. m.";
  const doce = hora % 12 === 0 ? 12 : hora % 12;
  return `${doce} ${sufijo}`;
};

export const textoHoraCorta = (hora) => {
  if (hora === null || hora === undefined) return "";
  return String(hora % 12 === 0 ? 12 : hora % 12);
};

export const textoDuracion = (minutos = 0) => {
  const total = Math.max(0, Math.round(minutos));
  const horas = Math.floor(total / 60);
  const resto = total % 60;
  if (!horas) return `${resto} min`;
  return resto ? `${horas} h ${resto} min` : `${horas} h`;
};

export const textoRitmo = (valor = 0) => (valor ? valor.toLocaleString("es-HN", { maximumFractionDigits: 1 }) : "0");

export const textoRangoHoras = (filtro = FILTRO_VACIO) => {
  const { desde, hasta } = filtro;
  if (desde === null && hasta === null) return "Todo el día";
  if (desde !== null && hasta !== null) return desde === hasta ? `De ${textoHoraRedonda(desde)} a ${textoHoraRedonda(desde + 1)}` : `De ${textoHoraRedonda(desde)} a ${textoHoraRedonda(hasta + 1)}`;
  if (desde !== null) return `Desde las ${textoHoraRedonda(desde)}`;
  return `Hasta las ${textoHoraRedonda(hasta + 1)}`;
};

const plural = (n, uno, varios) => `${n.toLocaleString("es-HN")} ${n === 1 ? uno : varios}`;
export const textoPuntos = (n) => plural(n, "punto", "puntos");
export const textoTecnicos = (n) => plural(n, "técnico", "técnicos");
