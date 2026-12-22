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
