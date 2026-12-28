// Reglas puras de la oficina de Reclamos: qué va en cada columna y grupo, y las cuentas del informe.
import { diasCalendario } from "../midia/miDiaDatos.js";
import { DIAS_ATRASO, modoFecha, nombrePropio, periodoHn, plural, tituloPeriodo } from "./reclamosFormato.js";

// Los días se cuentan por calendario de Honduras, igual que en la pantalla del técnico.
export const diasDe = (reclamo, ahora = new Date()) => diasCalendario(reclamo.created_at, ahora);

export const tonoDe = (reclamo, ahora = new Date()) => {
  if (reclamo.estado === "CERRADO") return "verde";
  if (reclamo.estado === "RESPONDIDO") return "azul";
  return diasDe(reclamo, ahora) > DIAS_ATRASO ? "rojo" : "ocre";
};

export const nombreDe = (reclamo) => (reclamo.abonado_nombre ? nombrePropio(reclamo.abonado_nombre) : "Sin nombre en el padrón");
export const tecnicoDe = (reclamo) => reclamo.responsable?.nombre || "Sin técnico";
export const textoDias = (dias) => (dias === 0 ? "hoy" : plural(dias, "día", "días"));

// Lo que se le pide al servidor. La pantalla trae una página; el reporte, páginas más grandes.
export const parametrosDe = (filtros, { pagina = filtros.pagina || 1, filas } = {}) => {
  const params = new URLSearchParams({ estado: filtros.estado, pagina: String(pagina) });
  if (filas) params.set("filas", String(filas));
  ["responsable", "q", "registro", "fecha"].forEach((campo) => { if (filtros[campo]) params.set(campo, filtros[campo]); });
  if (filtros.atrasados) params.set("atrasados", "1");
  // En el archivo la fecha es la del cierre.
  if (filtros.estado === "CERRADO") { params.set("agrupar", filtros.agrupar || "dia"); params.set("segun", "cierre"); }
  else if (filtros.orden === "RECIENTES") params.set("orden", filtros.orden);
  return params;
};

const plano = (texto) => String(texto || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const atrasado = (reclamo, ahora = new Date()) => reclamo.estado === "SIN_RESPUESTA" && diasDe(reclamo, ahora) > DIAS_ATRASO;

// El tablero filtra lo que ya está en la pantalla: todos los abiertos y lo archivado hoy.
export const cumpleFiltros = (reclamo, { q = "", responsable = "", registro = "", fecha = "", atrasados = false } = {}, ahora = new Date()) => {
  if (responsable && String(reclamo.responsable?.id ?? "sin") !== responsable) return false;
  if (registro && reclamo.created_by_nombre !== registro) return false;
  if (fecha && !periodoHn(reclamo.created_at).startsWith(fecha)) return false;
  if (atrasados && !atrasado(reclamo, ahora)) return false;
  const texto = plano([reclamo.abonado_nombre, reclamo.clave_catastral, reclamo.numero_abonado, reclamo.barrio_nombre].join(" "));
  return plano(q).split(/\s+/).every((palabra) => texto.includes(palabra));
};
// Cada reclamo está en una sola columna, según lo que le falta.
export const columnasTablero = (abiertos = [], cerradosHoy = [], filtros = {}, ahora = new Date()) => {
  const vistos = abiertos.filter((reclamo) => cumpleFiltros(reclamo, filtros, ahora));
  return [
    { llave: "sin", titulo: "Sin técnico", icono: "users", tono: "rojo", items: vistos.filter((r) => r.estado === "SIN_RESPUESTA" && !r.responsable), ver: { estado: "SIN_RESPUESTA", responsable: "sin" } },
    { llave: "espera", titulo: "Esperando al técnico", icono: "history", tono: "ocre", items: vistos.filter((r) => r.estado === "SIN_RESPUESTA" && r.responsable), ver: { estado: "SIN_RESPUESTA" } },
    { llave: "revisar", titulo: "Por archivar", icono: "reclamos", tono: "azul", items: vistos.filter((r) => r.estado === "RESPONDIDO"), ver: { estado: "RESPONDIDO" } },
    { llave: "hoy", titulo: "Archivados hoy", icono: "check", tono: "verde", items: cerradosHoy.filter((r) => cumpleFiltros(r, filtros, ahora)), ver: { estado: "CERRADO", fecha: periodoHn(ahora.toISOString()) } }
  ];
};

// La lista va por lo que hay que hacer: primero reclamar respuesta, luego archivar.
export const TRAMOS = [
  { llave: "atrasados", titulo: `Atrasados: más de ${DIAS_ATRASO} días sin respuesta`, rojo: true },
  { llave: "por_archivar", titulo: "Ya respondieron: falta archivarlos" },
  { llave: "a_tiempo", titulo: `Sin respuesta, de 1 a ${DIAS_ATRASO} días` },
  { llave: "hoy", titulo: "Entraron hoy, sin respuesta" }
];
export const tramoDe = (reclamo, ahora = new Date()) => {
  if (reclamo.estado === "RESPONDIDO") return "por_archivar";
  const dias = diasDe(reclamo, ahora);
  return dias > DIAS_ATRASO ? "atrasados" : dias ? "a_tiempo" : "hoy";
};
export const gruposPorTramo = (items = [], totales = {}, ahora = new Date()) => TRAMOS
  .map((tramo) => ({ ...tramo, items: items.filter((item) => tramoDe(item, ahora) === tramo.llave) }))
  .filter((tramo) => tramo.items.length)
  .map((tramo) => ({ ...tramo, total: Math.max(totales?.[tramo.llave] || 0, tramo.items.length) }));

// Días que tardó un reclamo archivado, por calendario de Honduras.
export const diasEnResolver = (reclamo) => (reclamo.cerrado_en ? diasCalendario(reclamo.created_at, new Date(reclamo.cerrado_en)) : null);
export const unDecimal = (numero) => (numero == null ? "–" : numero.toLocaleString("es-HN", { maximumFractionDigits: 1 }));

const contarPor = (lista, llaveDe, crear) => {
  const grupos = new Map();
  lista.forEach((reclamo) => {
    const llave = llaveDe(reclamo);
    if (!llave) return;
    if (!grupos.has(llave)) grupos.set(llave, { ...crear(reclamo), total: 0 });
    grupos.get(llave).total += 1;
  });
  return [...grupos.values()].sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
};
// Lo que contesta el informe: dónde, quién y por qué reclaman, y cómo va cada técnico.
export const resumirReclamos = (lista = []) => {
  const cerrados = lista.filter((reclamo) => reclamo.estado === "CERRADO");
  const minutos = cerrados.reduce((suma, reclamo) => suma + (Date.parse(reclamo.cerrado_en) - Date.parse(reclamo.created_at)), 0);
  const barrios = contarPor(lista, (r) => r.barrio_nombre || "Sin barrio", (r) => ({ nombre: r.barrio_nombre || "Sin barrio" }));
  const motivos = contarPor(lista, (r) => r.motivo_etiqueta, (r) => ({ nombre: r.motivo_etiqueta }));
  // Una clave puede tener varios abonados: cada persona se cuenta por su número de abonado.
  const personas = contarPor(lista, (r) => r.numero_abonado || r.clave_catastral, (r) => ({ nombre: nombreDe(r), clave: r.clave_catastral, abonado: r.numero_abonado, barrio: r.barrio_nombre })).filter((persona) => persona.total > 1);
  const tecnicos = gruposPorTecnico(lista).map((grupo) => ({ nombre: grupo.nombre, ...totalesReclamos(grupo.items) })).sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es"));
  const [primero, segundo] = barrios.filter((barrio) => barrio.nombre !== "Sin barrio");
  const frase = !lista.length ? "No entraron reclamos en estas fechas."
    : !primero ? "Ninguno de estos reclamos tiene barrio."
      : segundo?.total === primero.total ? (primero.total === 1 ? `${plural(barrios.length, "barrio", "barrios")} con reclamos, sin que ninguno se repita más que otro.` : `${primero.nombre} y ${segundo.nombre} fueron los barrios con más reclamos: ${primero.total} cada uno.`)
        : `${primero.nombre} fue el barrio con más reclamos: ${primero.total} de ${lista.length}.`;
  return {
    total: lista.length, archivados: cerrados.length, abiertos: lista.length - cerrados.length,
    dias_promedio: cerrados.length ? Math.round((minutos / cerrados.length / 86400000) * 10) / 10 : null,
    barrios, motivos, personas, tecnicos, frase
  };
};

export const gruposPorTecnico = (lista = []) => {
  const grupos = new Map();
  lista.forEach((reclamo) => {
    const llave = reclamo.responsable?.id ?? "sin";
    if (!grupos.has(llave)) grupos.set(llave, { id: llave, nombre: tecnicoDe(reclamo), items: [] });
    grupos.get(llave).items.push(reclamo);
  });
  return [...grupos.values()].sort((a, b) => (a.id === "sin") - (b.id === "sin") || a.nombre.localeCompare(b.nombre, "es"));
};

export const totalesReclamos = (lista = [], ahora = new Date()) => {
  const contar = (estado) => lista.filter((reclamo) => reclamo.estado === estado).length;
  const espera = lista.filter((reclamo) => reclamo.estado === "SIN_RESPUESTA").map((reclamo) => diasDe(reclamo, ahora));
  return {
    total: lista.length,
    sin_respuesta: espera.length,
    respondidos: contar("RESPONDIDO"),
    archivados: contar("CERRADO"),
    mas_antiguo: espera.length ? Math.max(...espera) : null
  };
};

export const TITULOS_ESTADO = { TODOS: "Todos", ABIERTOS: "Abiertos", SIN_RESPUESTA: "Sin respuesta", RESPONDIDO: "Respondidos", CERRADO: "Archivados" };
export const filtrosEnPalabras = ({ estado, q, registro, fecha, atrasados }, tecnico) =>
  [TITULOS_ESTADO[estado], atrasados ? `más de ${DIAS_ATRASO} días sin respuesta` : "", fecha ? `${estado === "CERRADO" ? "archivados" : "entraron"}: ${tituloPeriodo(fecha, modoFecha(fecha)).replace(" · ", ", ").toLowerCase()}` : "", tecnico, registro ? `registrados por ${registro}` : "", q ? `búsqueda “${q}”` : ""].filter(Boolean).join(" · ");
