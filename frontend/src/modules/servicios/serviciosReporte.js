// Pide los datos del informe con sus propios filtros y lo imprime o lo guarda en PDF.
import logoAguasCholuteca from "../../assets/logo-aguas-choluteca.png";
import { urlToDataUrl } from "../../utils/imageUtils";
import { imprimirPdf } from "../../utils/imprimirPdf";
import { announceReportGenerated, createReportId, saveReportPdf } from "../../utils/printDocument";
import { cargarFuentesPdf, prepararLetra } from "../requests/padronDocumento";
import { leerJson } from "../reclamos/reclamosFormato";
import { filtrosEnPalabras } from "./serviciosDatos";
import { crearInformeServicios } from "./serviciosPdf";

const TITULO = "Reclamos de servicio";

export async function generarInformeServicios({ apiFetch, filtros, conLista, impresoPor, modo }) {
  const leer = async (pagina) => {
    const params = new URLSearchParams({ pagina: String(pagina) });
    ["estado", "fecha", "q", "tipo"].forEach((campo) => { if (filtros[campo]?.trim()) params.set(campo, filtros[campo].trim()); });
    return leerJson(await apiFetch(`/reclamos-servicio?${params}`), "No se pudieron cargar los reclamos del informe.");
  };
  const [{ jsPDF }, logo, fuentes, data] = await Promise.all([import("jspdf"), urlToDataUrl(logoAguasCholuteca).catch(() => null), cargarFuentesPdf(), leer(1)]);
  let items = null;
  if (conLista) {
    const juntos = [...data.items];
    const paginas = Math.ceil(data.total / data.por_pagina);
    for (let i = 2; i <= paginas; i += 4) juntos.push(...(await Promise.all(Array.from({ length: Math.min(4, paginas - i + 1) }, (_, n) => leer(i + n)))).flatMap((cuerpo) => cuerpo.items));
    items = [...new Map(juntos.map((item) => [item.id, item])).values()];
  }
  const pdf = new jsPDF({ unit: "mm", format: "letter", compress: true });
  crearInformeServicios(pdf, { letra: prepararLetra(pdf, fuentes), logo, data, tipo: filtros.tipo, items, filtros: filtrosEnPalabras(filtros, data.tipos), impresoPor });
  const nombre = `reclamos-de-servicio-${filtros.fecha || new Date().toLocaleDateString("en-CA")}`;
  const guardar = () => saveReportPdf(pdf, nombre, { title: TITULO, reportType: "reclamos-servicio" });
  if (modo === "pdf") { guardar(); return; }
  let guardado = false;
  await imprimirPdf(pdf, () => { guardado = true; guardar(); });
  if (!guardado) announceReportGenerated({ reportId: createReportId(), title: TITULO, reportType: "reclamos-servicio" });
}
