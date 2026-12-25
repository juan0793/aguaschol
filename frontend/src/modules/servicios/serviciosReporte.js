// Pide los datos del informe con sus propios filtros y lo imprime o lo guarda en PDF.
import { crearPdf, entregarPdf } from "../impresion/salida";
import { leerJson } from "../reclamos/reclamosFormato";
import { filtrosEnPalabras } from "./serviciosDatos";
import { crearFichaServicio } from "./serviciosFichaPdf";
import { crearListaServicios } from "./serviciosListaPdf";
import { crearInformeServicios } from "./serviciosPdf";

const TITULO = "Reclamos de servicio";

const reportType = "reclamos-servicio";
const entregar = (dibujar, datos, archivo, titulo, modo) => entregarPdf(async ({ papel, orientacion }) => {
  const { pdf, ...piezas } = await crearPdf({ reportType, papel, orientacion });
  return dibujar(pdf, { ...piezas, ...datos });
}, { titulo, archivo, reportType }, modo);

// Una persona: su hoja con todo. Varias: una lista con lo básico. Sale de lo que ya está en pantalla, sin pedir nada al servidor.
export async function generarFichaServicio({ personas, tipos, impresoPor, modo }) {
  const una = personas.length === 1;
  await entregar(una ? crearFichaServicio : crearListaServicios, una ? { items: personas[0], impresoPor } : { personas, tipos, impresoPor },
    una ? `reclamo-de-servicio-${personas[0].map((item) => item.id).join("-")}` : `reclamos-de-servicio-${personas.length}-personas`, una ? "Reclamo de servicio" : TITULO, modo);
}

export async function generarInformeServicios({ apiFetch, filtros, conLista, impresoPor, modo }) {
  const leer = async (pagina) => {
    const params = new URLSearchParams({ pagina: String(pagina) });
    ["estado", "fecha", "q", "tipo"].forEach((campo) => { if (filtros[campo]?.trim()) params.set(campo, filtros[campo].trim()); });
    return leerJson(await apiFetch(`/reclamos-servicio?${params}`), "No se pudieron cargar los reclamos del informe.");
  };
  const data = await leer(1);
  let items = null;
  if (conLista) {
    const juntos = [...data.items];
    const paginas = Math.ceil(data.total / data.por_pagina);
    for (let i = 2; i <= paginas; i += 4) juntos.push(...(await Promise.all(Array.from({ length: Math.min(4, paginas - i + 1) }, (_, n) => leer(i + n)))).flatMap((cuerpo) => cuerpo.items));
    items = [...new Map(juntos.map((item) => [item.id, item])).values()];
  }
  await entregar(crearInformeServicios, { data, tipo: filtros.tipo, items, filtros: filtrosEnPalabras(filtros, data.tipos), impresoPor }, `reclamos-de-servicio-${filtros.fecha || new Date().toLocaleDateString("en-CA")}`, TITULO, modo);
}
