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
export const promedio = (dias) => (dias < 1 ? "menos de 1 día" : `${String(Math.round(dias * 10) / 10)} ${dias === 1 ? "día" : "días"}`);

export const personaDe = (item) => item.abonado_nombre || (item.numero_abonado ? `Abonado ${item.numero_abonado}` : item.clave_catastral ? item.clave_catastral : "Sin nombre");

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

export const ESTADOS_LISTA = { ABIERTOS: "Sin resolver", RESUELTO: "Resueltos", TODOS: "Todos, resueltos y sin resolver" };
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
