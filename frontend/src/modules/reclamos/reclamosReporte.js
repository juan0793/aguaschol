// Junta los datos de las hojas de Reclamos (los de todas las páginas y los sobrantes) y las
// manda a la vista previa de la app o las guarda en PDF. Se carga solo al usarlo.
import { crearPdf, entregarPdf } from "../impresion/salida";
import { leerJson } from "./reclamosFormato";
import { parametrosDe } from "./reclamosMesa";
import { crearReporteReclamos } from "./reclamosPdf";

const EN_LOTE = 60;
const FILAS = 200;

const enTandas = async (lista, tamano, trabajo) => {
  const salida = [];
  for (let i = 0; i < lista.length; i += tamano) salida.push(...await Promise.all(lista.slice(i, i + tamano).map(trabajo)));
  return salida;
};

// La pantalla trae una página; el reporte lleva todo lo que cumple los filtros.
export const leerTodos = async (apiFetch, filtros) => {
  const pagina = async (numero) => leerJson(await apiFetch(`/entregas/reclamos?${parametrosDe(filtros, { pagina: numero, filas: FILAS })}`), "No se pudieron cargar los reclamos del reporte.");
  const primera = await pagina(1);
  const paginas = Math.ceil(primera.total / (primera.por_pagina || 30));
  const resto = await enTandas(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => i + 2), 4, pagina);
  // Si entra un reclamo entre una página y otra, ninguno sale dos veces.
  return [...new Map([primera, ...resto].flatMap((cuerpo) => cuerpo.items).map((item) => [item.id, item])).values()];
};

const leerSobrantes = async (apiFetch, lista) => {
  const tandas = Array.from({ length: Math.ceil(lista.length / EN_LOTE) }, (_, i) => lista.slice(i * EN_LOTE, (i + 1) * EN_LOTE).map((reclamo) => reclamo.id).join(","));
  const pedir = (ids) => apiFetch(`/entregas/reclamos/sobrantes?${new URLSearchParams({ ids })}`).then((respuesta) => leerJson(respuesta, "")).then((cuerpo) => cuerpo.sobrantes || {}).catch(() => ({}));
  return Object.assign({}, ...await enTandas(tandas, 4, pedir));
};

const reportType = "entregas-reclamos";
const entregar = (titulo, datos, modo) => entregarPdf(async ({ papel, orientacion }) => {
  const { pdf, ...piezas } = await crearPdf({ reportType, papel, orientacion });
  return crearReporteReclamos(pdf, { ...piezas, ...datos });
}, { titulo, reportType }, modo);

export async function generarReporteReclamos({ apiFetch, lista, formato, porTecnico, filtros, impresoPor, modo, onPaso }) {
  onPaso?.("Preparando…");
  const sobrantes = formato === "fichas" ? await leerSobrantes(apiFetch, lista) : {};
  const titulo = lista.length === 1 && formato === "fichas" ? `Reclamo ${lista[0].id}` : formato === "fichas" ? "Fichas de reclamos" : "Reclamos de entrega";
  await entregar(titulo, { lista, formato, porTecnico, filtros, impresoPor, sobrantes }, modo);
}

export const generarInformeReclamos = ({ lista, resumen, partes, periodo, impresoPor, modo }) =>
  entregar(`Reclamos de entrega, ${periodo}`, { formato: "informe", lista, resumen, partes, periodo: `${periodo[0].toUpperCase()}${periodo.slice(1)}`, impresoPor }, modo);
