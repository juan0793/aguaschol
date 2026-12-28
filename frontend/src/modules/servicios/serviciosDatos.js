// Reglas de los reclamos de servicio en pantalla y en el informe: la tabla barrio × problema,
// los días sin resolver y los filtros en palabras.
import { periodoHn, plural, tituloPeriodo, modoFecha } from "../reclamos/reclamosFormato.js";

export const ICONO = { AGUA: "water", ALCANTARILLADO: "sewer", BASURA: "waste", FUGA: "fallas", CALIDAD: "warning", BARRIDO: "broom", OTRO: "more" };

// Más de una semana sin resolver se marca en rojo.
export const DIAS_LARGO = 7;

const diaNumero = (iso) => Date.parse(`${periodoHn(iso)}T00:00:00Z`) / 86400000;
export const diasEntre = (desde, hasta = new Date().toISOString()) => (desde ? Math.max(0, Math.round(diaNumero(hasta) - diaNumero(desde))) : 0);
export const textoDias = (dias) => (dias ? plural(dias, "día", "días") : "hoy");
export const tardo = (item) => { const dias = diasEntre(item.created_at, item.resuelto_en); return dias ? `Tardó ${plural(dias, "día", "días")}` : "El mismo día"; };
export const promedio = (dias) => { const n = Math.round(dias * 10) / 10; return n < 1 ? "menos de 1 día" : `${n} ${n === 1 ? "día" : "días"}`; };

export const personaDe = (item) => item.abonado_nombre || (item.numero_abonado ? `Abonado ${item.numero_abonado}` : item.clave_catastral ? item.clave_catastral : "Sin nombre");

// Los mismos colores de servicios.css, para la hoja impresa.
export const COLOR = { AGUA: "#1465d9", ALCANTARILLADO: "#7b4fa3", BASURA: "#3b7d2e", FUGA: "#0a7f8c", CALIDAD: "#9a6500", BARRIDO: "#8c5a3c", OTRO: "#5b6d80" };

// Los números de la ficha de una persona: "N.º 70, 71" o "N.º 70 y 4 más".
export const numerosDe = (items) => `N.º ${items.length > 3 ? `${items[0].id} y ${items.length - 1} más` : items.map((item) => item.id).join(", ")}`;

// El recorrido de un reclamo. "En atención" solo sale si alguien lo marcó.
export const pasosDe = (item) => [
  { rotulo: "Anotado", cuando: item.created_at },
  ...(item.atendido_en ? [{ rotulo: "En atención", cuando: item.atendido_en }] : []),
  { rotulo: item.estado === "RESUELTO" ? "Resuelto" : "Sin resolver", cuando: item.estado === "RESUELTO" ? item.resuelto_en : null }
];

// Una ficha por persona, con todos sus problemas. En lo resuelto se respeta el orden de fecha.
const cuentaDe = (item) => item.numero_abonado || item.clave_catastral || `${item.barrio_codigo} ${item.abonado_nombre} ${item.created_at}`;
// El reclamo entero de una persona: todo lo que tiene abierto y lo que ya se resolvió de esas
// mismas llamadas. Si lo que se mira ya está resuelto, solo su llamada. `todos` es lo que el
// servidor halló de esa cuenta.
export const reclamoEntero = (items, todos = []) => {
  const [primero] = items;
  const suyos = [...new Map([...items, ...todos.filter((item) => cuentaDe(item) === cuentaDe(primero))].map((item) => [item.id, item])).values()];
  const abiertos = primero.estado === "RESUELTO" ? [] : suyos.filter((item) => item.estado !== "RESUELTO");
  const llamadas = new Set([...items, ...abiertos].map((item) => item.created_at));
  return suyos.filter((item) => llamadas.has(item.created_at)).sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
};
// Cómo va ese reclamo, en pocas palabras y con su color.
export const estadoDe = (items) => {
  const abiertos = items.filter((item) => item.estado !== "RESUELTO");
  if (!abiertos.length) return { texto: "Resuelto", tono: "verde" };
  if (abiertos.length < items.length) return { texto: `${abiertos.length === 1 ? "Falta" : "Faltan"} ${abiertos.length} de ${items.length}`, tono: "ocre" };
  return { texto: "Sin resolver", tono: "rojo" };
};
// Lo que se dice al anotar: cuántos van con lo mismo en ese barrio, o que ya estaba anotado.
export const textoAnotado = (reclamos) => {
  const [primero] = reclamos;
  if (reclamos.every((item) => item.repetido)) return `Ya estaba anotado; se sumó esta llamada.${reclamos.length === 1 ? ` Ha llamado ${primero.llamadas} veces.` : ""}`;
  if (reclamos.length > 1) return `${reclamos.length} problemas anotados en ${primero.barrio_nombre}.`;
  return `Reclamo anotado en ${primero.barrio_nombre}. ${primero.van > 1 ? `Con este van ${primero.van} iguales sin resolver.` : "Es el primero de ese barrio."}`;
};
export const llaveDe = (item) => (item.estado === "RESUELTO" ? String(item.id) : cuentaDe(item));
export const juntarPersonas = (items = []) => {
  const grupos = new Map();
  items.forEach((item) => { const llave = llaveDe(item); grupos.set(llave, [...(grupos.get(llave) || []), item]); });
  return [...grupos.values()];
};

// Las fichas elegidas para imprimir: un Map de persona a sus reclamos. `cambio` devuelve cada
// reclamo como quedó, o null si ya no va; si nada cambia se devuelve el mismo Map.
export const actualizarElegidas = (elegidas, cambio) => {
  let distinto = false;
  const nuevas = new Map();
  elegidas.forEach((items, llave) => {
    const quedan = items.map(cambio).filter(Boolean);
    if (quedan.length !== items.length || quedan.some((item, n) => item !== items[n])) distinto = true;
    if (quedan.length) nuevas.set(llave, quedan);
  });
  return distinto ? nuevas : elegidas;
};
// En el papel van por barrio y, dentro de él, de la más antigua a la más nueva.
export const ordenarElegidas = (elegidas) => [...elegidas.values()].sort(([a], [b]) =>
  a.barrio_nombre.localeCompare(b.barrio_nombre, "es") || a.created_at.localeCompare(b.created_at) || a.id - b.id);

// Los barrios con más reclamos primero. Con un problema elegido, solo los que lo tienen y
// ordenados por él.
export const armarTabla = (porBarrio = [], tipo = "") => {
  const filas = new Map();
  const totales = {};
  for (const celda of porBarrio) {
    if (!filas.has(celda.barrio_codigo)) filas.set(celda.barrio_codigo, { codigo: celda.barrio_codigo, nombre: celda.barrio_nombre || `Barrio ${celda.barrio_codigo}`, total: 0, mas_antiguo: null, celdas: {} });
    const fila = filas.get(celda.barrio_codigo);
    fila.celdas[celda.tipo] = celda;
    fila.total += celda.total;
    totales[celda.tipo] = (totales[celda.tipo] || 0) + celda.total;
    if (celda.mas_antiguo && (!tipo || celda.tipo === tipo) && (!fila.mas_antiguo || celda.mas_antiguo < fila.mas_antiguo)) fila.mas_antiguo = celda.mas_antiguo;
  }
  const peso = (fila) => (tipo ? fila.celdas[tipo]?.total || 0 : fila.total);
  const orden = [...filas.values()].filter((fila) => peso(fila) > 0).sort((a, b) =>
    peso(b) - peso(a) || String(a.mas_antiguo || "9").localeCompare(String(b.mas_antiguo || "9")) || a.nombre.localeCompare(b.nombre, "es"));
  return {
    filas: orden,
    totales,
    total: Object.values(totales).reduce((suma, n) => suma + n, 0),
    maximo: Math.max(1, ...porBarrio.map((celda) => celda.total)),
    mas_antiguo: orden.map((fila) => fila.mas_antiguo).filter(Boolean).sort()[0] || null
  };
};

export const ESTADOS_LISTA = { ABIERTOS: "Sin resolver", ATRASADOS: `Más de ${DIAS_LARGO} días sin resolver`, RESUELTO: "Resueltos", TODOS: "Todos, resueltos y sin resolver" };
export const filtrosEnPalabras = ({ estado = "ABIERTOS", fecha = "", q = "", tipo = "" }, tipos = []) => [
  ESTADOS_LISTA[estado],
  fecha ? tituloPeriodo(fecha, modoFecha(fecha)).replace(/^(Hoy|Ayer) · /, "") : "Todas las fechas",
  tipo ? tipos.find((item) => item.codigo === tipo)?.etiqueta : "",
  q.trim() ? `«${q.trim()}»` : ""
].filter(Boolean).join(" · ");

/* ---------- Al instante, mientras el servidor confirma ---------- */
const plano = (valor) => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
// Solo si la lista anterior llegó completa y lo escrito son letras; si no, hay que preguntar.
export const acotarNombres = (datos, texto) => {
  if (/\d/.test(texto) || datos.total > datos.coincidencias.length) return null;
  const palabras = plano(texto).split(/\s+/).filter(Boolean);
  const coincidencias = datos.coincidencias.filter((item) => { const nombre = plano(item.abonado_nombre); return palabras.every((palabra) => nombre.includes(palabra)); });
  return { total: coincidencias.length, coincidencias };
};

// Suma un reclamo nuevo a las cifras (vista sin filtros de lo que está sin resolver).
export const sumarReclamo = (data, { barrio_codigo, barrio_nombre, tipo }, ahora = new Date().toISOString()) => {
  const celda = data.por_barrio.find((fila) => fila.barrio_codigo === barrio_codigo && fila.tipo === tipo);
  const nueva = celda ? { ...celda, total: celda.total + 1, abiertos: celda.abiertos + 1 }
    : { barrio_codigo, barrio_nombre, tipo, total: 1, abiertos: 1, en_atencion: 0, mas_antiguo: ahora, hasta_id: 0 };
  return { ...data, por_barrio: celda ? data.por_barrio.map((fila) => (fila === celda ? nueva : fila)) : [...data.por_barrio, nueva], conteos: { ...data.conteos, PENDIENTE: (data.conteos.PENDIENTE || 0) + 1 } };
};

// Quita los que se acaban de resolver: uno (`estado` es el que tenía) o la celda entera.
export const restarResueltos = (data, { barrio_codigo, tipo, estado = "" }) => {
  const celda = data.por_barrio.find((fila) => fila.barrio_codigo === barrio_codigo && fila.tipo === tipo);
  if (!celda) return data;
  const n = estado ? 1 : celda.abiertos;
  const enAtencion = estado ? Number(estado === "EN_ATENCION") : celda.en_atencion;
  return {
    ...data,
    por_barrio: data.por_barrio.map((fila) => (fila === celda ? { ...fila, total: fila.total - n, abiertos: fila.abiertos - n, en_atencion: fila.en_atencion - enAtencion } : fila)).filter((fila) => fila.total > 0),
    conteos: { ...data.conteos, PENDIENTE: (data.conteos.PENDIENTE || 0) - (n - enAtencion), EN_ATENCION: (data.conteos.EN_ATENCION || 0) - enAtencion, RESUELTO: (data.conteos.RESUELTO || 0) + n }
  };
};
