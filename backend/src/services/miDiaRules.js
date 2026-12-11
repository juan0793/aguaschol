// Reglas puras de "Mi día", la portada del técnico. Sin base de datos.

const PARTES_HN = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa", year: "numeric", month: "2-digit", day: "2-digit" });
const texto = (valor) => String(valor ?? "").trim();
const entero = (valor) => Number(valor) || 0;

// Día calendario de Honduras. Un DATE de MySQL ya llega como texto "AAAA-MM-DD".
export const diaHn = (valor) => {
  if (!valor) return "";
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "" : PARTES_HN.format(fecha);
};

export const diasEntre = (desde, hoy) => {
  const a = diaHn(desde);
  if (!a || !hoy) return 0;
  return Math.max(0, Math.round((Date.parse(`${hoy}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000));
};

// La medianoche de Honduras (UTC-6, sin horario de verano) como instante real.
export const inicioDelDiaHn = (hoy) => new Date(`${hoy}T06:00:00Z`);

export const ITEMS_POR_AREA = 3;

export const armarReclamos = ({ filas = [], mios = {}, equipo = 0 }, hoy) => ({
  pendientes: entero(mios.pendientes),
  respondidos_ciclo: entero(mios.respondidos),
  equipo: entero(equipo),
  mas_antiguo_dias: filas.length ? Math.max(...filas.map((fila) => diasEntre(fila.created_at, hoy))) : null,
  items: filas.slice(0, ITEMS_POR_AREA).map((fila) => ({
    id: entero(fila.id),
    abonado_nombre: texto(fila.abonado_nombre),
    numero_abonado: texto(fila.numero_abonado),
    clave_catastral: texto(fila.clave_catastral),
    barrio: texto(fila.barrio_nombre),
    motivo: texto(fila.motivo_etiqueta),
    dias: diasEntre(fila.created_at, hoy)
  }))
});

// Lo que más espera primero; un seguimiento con fecha ya cumplida va antes que todo.
export const armarInspecciones = (filas = [], hoy) => {
  const abiertas = filas.filter((fila) => fila.estado !== "FINALIZADA").map((fila) => ({
    id: entero(fila.id),
    numero: texto(fila.numero_inspeccion),
    motivo: texto(fila.motivo),
    barrio: texto(fila.barrio_snapshot),
    clave_catastral: texto(fila.clave_catastral),
    estado: fila.estado,
    seguimiento: fila.estado === "SEGUIMIENTO" ? diaHn(fila.seguimiento_fecha_sugerida) : "",
    dias: diasEntre(fila.fecha_asignacion, hoy)
  }));
  const vencida = (item) => Boolean(item.seguimiento && item.seguimiento <= hoy);
  abiertas.sort((a, b) => vencida(b) - vencida(a) || b.dias - a.dias || a.id - b.id);
  const contar = (estado) => abiertas.filter((item) => item.estado === estado).length;
  return {
    pendientes: abiertas.length,
    asignadas: contar("ASIGNADA"),
    en_proceso: contar("EN_PROCESO"),
    seguimiento: contar("SEGUIMIENTO"),
    items: abiertas.slice(0, ITEMS_POR_AREA)
  };
};

// Lotes abiertos (el más atrasado primero) y lo anotado en el plan de hoy y de la próxima
// jornada. `barrios` es el reparto completo, para poner nombre a los códigos.
export const armarEntregas = ({ lotes = [], plan = [], barrios = [], responsableId = null }, { hoy, manana }) => {
  const nombres = new Map(barrios.map((barrio) => [String(barrio.codigo), barrio.nombre]));
  const abiertos = lotes.filter((lote) => lote.estado === "ABIERTO").map((lote) => ({
    id: entero(lote.id),
    barrio: texto(lote.barrio_nombre) || texto(lote.barrio_codigo),
    documentos: entero(lote.total_asignadas),
    tipo: lote.tipo_documento,
    fecha: diaHn(lote.fecha),
    dias: diasEntre(lote.fecha, hoy)
  })).sort((a, b) => b.dias - a.dias || a.id - b.id);
  const conLoteHoy = new Set(lotes.filter((lote) => diaHn(lote.fecha) === hoy).map((lote) => String(lote.barrio_codigo)));
  const del = (fecha) => plan.filter((fila) => diaHn(fila.fecha) === fecha)
    .map((fila) => ({ codigo: String(fila.barrio_codigo), nombre: nombres.get(String(fila.barrio_codigo)) || `Barrio ${fila.barrio_codigo}` }));
  return {
    pendientes: abiertos.length,
    documentos: abiertos.reduce((suma, lote) => suma + lote.documentos, 0),
    items: abiertos.slice(0, ITEMS_POR_AREA),
    plan_hoy: del(hoy).filter((barrio) => !conLoteHoy.has(barrio.codigo)),
    plan_manana: { fecha: manana, barrios: del(manana) },
    barrios_reparto: responsableId ? barrios.filter((barrio) => Number(barrio.responsable_id) === Number(responsableId)).length : 0
  };
};

export const armarClandestinos = (filas = []) => {
  const pendientes = filas.filter((fila) => fila.estado === "pendiente");
  const suma = (lista) => lista.reduce((total, fila) => total + entero(fila.total), 0);
  const porBarrio = new Map();
  for (const fila of pendientes) {
    const barrio = texto(fila.barrio_colonia) || "Sin barrio";
    porBarrio.set(barrio, (porBarrio.get(barrio) || 0) + entero(fila.total));
  }
  const barrios = [...porBarrio].map(([barrio, total]) => ({ barrio, total })).sort((a, b) => b.total - a.total || a.barrio.localeCompare(b.barrio, "es"));
  return { pendientes: suma(pendientes), total: suma(filas), barrios_pendientes: barrios.length, items: barrios.slice(0, ITEMS_POR_AREA) };
};
