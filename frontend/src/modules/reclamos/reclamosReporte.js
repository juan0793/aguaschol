// Junta los datos del reporte de Reclamos (los de todas las páginas, los sobrantes y los
// mapas) y lo imprime o lo guarda en PDF. Se carga solo al usarlo.
import logoAguasCholuteca from "../../assets/logo-aguas-choluteca.png";
import { API_URL } from "../../config/api";
import { urlToDataUrl } from "../../utils/imageUtils";
import { imprimirPdf } from "../../utils/imprimirPdf";
import { announceReportGenerated, createReportId, saveReportPdf } from "../../utils/printDocument";
import { dibujarMapaPuntos } from "../reports/utils/reportMapImage";
import { cargarFuentesPdf, prepararLetra } from "../requests/padronDocumento";
import { leerJson } from "./reclamosFormato";
import { crearReporteReclamos } from "./reclamosPdf";

export const MAX_MAPAS = 60;
const EN_LOTE = 60;

const enTandas = async (lista, tamano, trabajo) => {
  const salida = [];
  for (let i = 0; i < lista.length; i += tamano) salida.push(...await Promise.all(lista.slice(i, i + tamano).map(trabajo)));
  return salida;
};

// La pantalla trae una página; el reporte lleva todo lo que cumple los filtros.
export const leerTodos = async (apiFetch, filtros) => {
  const pagina = async (numero) => {
    const params = new URLSearchParams({ estado: filtros.estado, pagina: String(numero) });
    if (filtros.responsable) params.set("responsable", filtros.responsable);
    if (filtros.q) params.set("q", filtros.q);
    if (filtros.registro) params.set("registro", filtros.registro);
    if (filtros.fecha) params.set("fecha", filtros.fecha);
    if (filtros.orden === "RECIENTES" && filtros.estado !== "CERRADO") params.set("orden", filtros.orden);
    return leerJson(await apiFetch(`/entregas/reclamos?${params}`), "No se pudieron cargar los reclamos del reporte.");
  };
  const primera = await pagina(1);
  const paginas = Math.ceil(primera.total / (primera.por_pagina || 30));
  const resto = await enTandas(Array.from({ length: Math.max(0, paginas - 1) }, (_, i) => i + 2), 4, pagina);
  // Si entra un reclamo entre una página y otra, ninguno sale dos veces.
  return [...new Map([primera, ...resto].flatMap((cuerpo) => cuerpo.items).map((item) => [item.id, item])).values()];
};

const datosDeFichas = async (apiFetch, lista, onPaso) => {
  const pedir = (ruta, campo) => apiFetch(ruta).then((respuesta) => leerJson(respuesta, "")).then((cuerpo) => cuerpo[campo] || {}).catch(() => ({}));
  const partes = (valores) => Array.from({ length: Math.ceil(valores.length / EN_LOTE) }, (_, i) => valores.slice(i * EN_LOTE, (i + 1) * EN_LOTE).join(","));
  const claves = [...new Set(lista.map((reclamo) => reclamo.clave_catastral).filter(Boolean))];
  const [ubicaciones, sobrantes] = (await Promise.all([
    Promise.all(claves.length <= MAX_MAPAS ? partes(claves).map((valor) => pedir(`/entregas/reclamos/ubicaciones?${new URLSearchParams({ claves: valor })}`, "ubicaciones")) : []),
    Promise.all(partes(lista.map((reclamo) => reclamo.id)).map((valor) => pedir(`/entregas/reclamos/sobrantes?${new URLSearchParams({ ids: valor })}`, "sobrantes")))
  ])).map((grupos) => Object.assign({}, ...grupos));
  const conMapa = claves.filter((clave) => ubicaciones[clave]);
  if (conMapa.length) onPaso?.("Dibujando mapas…");
  const mapas = Object.fromEntries(await enTandas(conMapa, 4, async (clave) => [clave, await dibujarMapaPuntos({
    points: [{ latitude: ubicaciones[clave].lat, longitude: ubicaciones[clave].lng }], apiUrl: API_URL, ancho: 750, alto: 510, colorDe: () => "#c0392b"
  }).catch(() => "")]));
  return { ubicaciones, sobrantes, mapas };
};

export async function generarReporteReclamos({ apiFetch, lista, formato, porTecnico, filtros, impresoPor, modo, onPaso }) {
  onPaso?.("Preparando…");
  const [{ jsPDF }, logo, fuentes, extras] = await Promise.all([
    import("jspdf"), urlToDataUrl(logoAguasCholuteca).catch(() => null), cargarFuentesPdf(),
    formato === "fichas" ? datosDeFichas(apiFetch, lista, onPaso) : {}
  ]);
  const pdf = new jsPDF({ unit: "mm", format: "letter", compress: true });
  crearReporteReclamos(pdf, { letra: prepararLetra(pdf, fuentes), logo, lista, formato, porTecnico, filtros, impresoPor, ...extras });
  const titulo = lista.length === 1 && formato === "fichas" ? `Reclamo ${lista[0].id}` : formato === "fichas" ? "Fichas de reclamos" : "Reclamos de entrega";
  const nombre = `${titulo.toLowerCase().replaceAll(" ", "-")}-${new Date().toLocaleDateString("en-CA")}`;
  const guardar = () => saveReportPdf(pdf, nombre, { title: titulo, reportType: "entregas-reclamos" });
  if (modo === "pdf") { guardar(); return; }
  let guardado = false;
  await imprimirPdf(pdf, () => { guardado = true; guardar(); });
  if (!guardado) announceReportGenerated({ reportId: createReportId(), title: titulo, reportType: "entregas-reclamos" });
}
