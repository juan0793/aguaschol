// Agrupa los barrios por técnico conservando el orden que ya trae el servidor.
export const gruposPorTecnico = (barrios = []) => {
  const grupos = [];
  for (const barrio of barrios) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.id === barrio.responsable_id) ultimo.barrios.push(barrio);
    else grupos.push({ id: barrio.responsable_id, nombre: barrio.responsable_nombre, barrios: [barrio] });
  }
  return grupos.map((grupo) => ({ ...grupo, entregados: grupo.barrios.filter((barrio) => barrio.estado === "entregado").length }));
};

const LUGARES = ["", "Primer lugar", "Segundo lugar", "Tercer lugar"];
export const textoLugar = (lugar) => LUGARES[lugar] || `Lugar ${lugar}`;
const TERMINO = new Intl.DateTimeFormat("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "long" });
export const diaTermino = (iso) => (iso ? TERMINO.format(new Date(iso)) : "");

// Lista del avance del mes: lo entregado y lo que falta, de todos o de un técnico.
// Lo que falta empieza por los barrios con lote abierto, que ya están en camino, y
// sigue con los que el técnico anotó para los próximos días (el más cercano primero).
const turno = (barrio) => (barrio.estado === "en_curso" ? "0" : barrio.plan?.fecha ? `1${barrio.plan.fecha}` : "2");
const normalizar = (texto) => texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
export const listaAvance = (barrios = [], tecnicoId = null, busqueda = "") => {
  const texto = normalizar(busqueda.trim());
  const numero = texto.replace(/^#\s*/, "");
  const delTecnico = barrios.filter((barrio) => {
    if (tecnicoId != null && barrio.responsable_id !== tecnicoId) return false;
    if (!texto || normalizar(barrio.nombre || "").includes(texto)) return true;
    return [...(barrio.lotes_abiertos || []), ...(barrio.lotes_cerrados || [])].some((id) => String(id) === numero);
  });
  return {
    entregados: delTecnico.filter((barrio) => barrio.estado === "entregado"),
    faltan: delTecnico.filter((barrio) => barrio.estado !== "entregado").sort((a, b) => turno(a).localeCompare(turno(b)))
  };
};

// Barrios anotados para una fecha (de todos o de un técnico).
export const anotadosPara = (barrios = [], fecha = "") => barrios.filter((barrio) => fecha && barrio.plan?.fecha === fecha);

// Carga histórica de un barrio (documentos por ciclo). Los datos viejos del servidor
// no la traen: entonces vale cero.
export const cargaDe = (barrio) => Math.max(Number(barrio?.carga?.documentos) || 0, 0);

// La barra de carga se mide contra el barrio más pesado del reparto.
export const cargaMaxima = (barrios = []) => barrios.reduce((max, barrio) => Math.max(max, cargaDe(barrio)), 0);

export const ritmoPorTecnico = (ritmo = []) => new Map(ritmo.map((fila) => [fila.responsable_id, fila]));

// Jornadas que le toma a un técnico repartir `documentos`, en cuartos de jornada.
export const jornadasNecesarias = (documentos, ritmo) => {
  const porJornada = Number(ritmo?.documentos_por_jornada) || 0;
  if (!porJornada || !documentos) return 0;
  return Math.max(Math.round((documentos / porJornada) * 4), 1) / 4;
};

const CUARTOS = { 0: "", 1: "¼", 2: "½", 3: "¾" };
export const textoJornadas = (jornadas) => {
  if (!jornadas) return "";
  const enteras = Math.floor(jornadas);
  const cuarto = CUARTOS[Math.round((jornadas - enteras) * 4)];
  const numero = `${enteras || ""}${cuarto}` || "0";
  return `${numero} ${jornadas > 1 ? "jornadas" : "jornada"}`;
};

// Lo que le queda por repartir a un técnico (o a todos): documentos y jornadas.
export const cargaPendiente = (faltan = [], ritmo = null) => {
  const documentos = faltan.reduce((suma, barrio) => suma + cargaDe(barrio), 0);
  return { documentos, barrios: faltan.length, jornadas: jornadasNecesarias(documentos, ritmo) };
};

// Solo cuentan entregas confirmadas. Dos lotes en la misma fecha son una jornada.
export function actividadTecnico(lotes) {
  const fechas = new Set();
  const porFecha = new Map();
  let entregados = 0;
  let asignados = 0;
  let pendientes = 0;
  for (const lote of lotes) {
    porFecha.set(lote.fecha, (porFecha.get(lote.fecha) || 0) + 1);
    pendientes += Number(lote.pendientes || 0);
    if (lote.estado === "ABIERTO") continue;
    fechas.add(lote.fecha);
    asignados += Number(lote.total_asignadas);
    entregados += Number(lote.total_entregadas);
  }
  return {
    entregados, pendientes, porFecha, jornadas: fechas.size,
    promedio: fechas.size ? Math.round(entregados / fechas.size) : null,
    efectividad: asignados ? 100 * entregados / asignados : null
  };
}

// La API limita cada página a 100 filas. No truncar la actividad del ciclo.
export async function cargarActividad(consultar, filtros, vigente) {
  const filas = [];
  let pagina = 1;
  while (vigente()) {
    const datos = await consultar({ ...filtros, page: pagina, limit: 100 });
    filas.push(...datos.items);
    if (pagina >= (datos.total_pages || 1) || !datos.items.length) break;
    pagina += 1;
  }
  return filas;
}
