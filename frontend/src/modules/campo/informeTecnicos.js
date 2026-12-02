// Arma el informe de trabajo por técnico (Puntos GPS, administración): carga jsPDF, el logo y
// los mapas y le pasa todo a informeTecnicosPdf.js. Descargar e Imprimir usan el mismo PDF.
// Los mapas usan los mosaicos de /api/map-tiles con la caché de Puntos GPS; sin red salen sobre
// un fondo claro, igual que en los informes de campo.
import logoAguasCholuteca from "../../assets/logo-aguas-choluteca.png";
import { API_URL } from "../../config/api";
import { formatDateTime } from "../../utils/datesAndBusiness";
import { urlToDataUrl } from "../../utils/imageUtils";
import { getMapPointReferenceNote, getMapPointTechnicalDescription } from "../../utils/mapReport";
import { saveReportPdf } from "../../utils/printDocument";
import { dibujarMapaPuntos } from "../reports/utils/reportMapImage";
import { getPointTypeStyle } from "./pointTypes";
import { claveTecnico } from "./supervisionDatos";
import { crearInformeTecnicos, nombreArchivoTecnicos } from "./informeTecnicosPdf";

const describir = (punto) => ({
  descripcion: getMapPointTechnicalDescription(punto),
  referencia: getMapPointReferenceNote(punto)
});

// De tres en tres, para no pedir todos los mosaicos de golpe.
const enTandas = async (items, hacer, onAvance) => {
  const resultados = [];
  for (let inicio = 0; inicio < items.length; inicio += 3) {
    resultados.push(...await Promise.all(items.slice(inicio, inicio + 3).map(hacer)));
    onAvance?.(Math.min(inicio + 3, items.length), items.length);
  }
  return resultados;
};

// El PDF se carga en un marco oculto y se abre el diálogo de impresión (sin ventanas
// emergentes que el navegador bloquee). Si no se puede, se descarga.
const imprimirPdf = (doc, nombre) => new Promise((resolve) => {
  doc.setProperties?.({ title: nombre.replace(/\.pdf$/i, "") });
  const url = URL.createObjectURL(doc.output("blob"));
  const marco = document.createElement("iframe");
  marco.setAttribute("aria-hidden", "true");
  marco.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;visibility:hidden";
  const limpiar = () => setTimeout(() => { marco.remove(); URL.revokeObjectURL(url); }, 120000);
  marco.onload = () => {
    try {
      marco.contentWindow.focus();
      marco.contentWindow.print();
    } catch {
      saveReportPdf(doc, nombre, { title: "Informe de trabajo por técnico", reportType: "puntos-gps-tecnicos" });
    }
    limpiar();
    resolve();
  };
  marco.onerror = () => {
    saveReportPdf(doc, nombre, { title: "Informe de trabajo por técnico", reportType: "puntos-gps-tecnicos" });
    limpiar();
    resolve();
  };
  marco.src = url;
  document.body.append(marco);
});

/**
 * @param {object} o
 * @param {object[]} o.tecnicos        tecnicosDeJornada() de los puntos filtrados (con color de la jornada)
 * @param {string} o.fechaClave        "2026-12-02"
 * @param {string} o.jornada           texto de la jornada
 * @param {string} o.rango             textoRangoHoras(filtro)
 * @param {boolean} o.todosLosTecnicos
 * @param {boolean} [o.mapas=true]
 * @param {boolean} [o.detalle=true]
 * @param {boolean} [o.imprimir=false]
 * @param {string} [o.generadoPor]
 * @param {(texto: string) => void} [o.onProgreso]
 */
export async function generarInformeTecnicos({ tecnicos, fechaClave, jornada, rango, todosLosTecnicos, mapas = true, detalle = true, imprimir = false, generadoPor = "", onProgreso }) {
  const modulos = Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const logo = urlToDataUrl(logoAguasCholuteca).catch(() => "");

  let mapaGeneral = "";
  const mapasTecnico = new Map();
  if (mapas) {
    onProgreso?.("Dibujando el mapa del equipo…");
    const colores = new Map(tecnicos.map((tecnico) => [tecnico.clave, tecnico.color]));
    const todos = tecnicos.flatMap((tecnico) => tecnico.puntos);
    mapaGeneral = await dibujarMapaPuntos({ points: todos, apiUrl: API_URL, ancho: 1400, alto: 880, colorDe: (punto) => colores.get(claveTecnico(punto)) }).catch(() => "");
    const imagenes = await enTandas(
      tecnicos,
      (tecnico) => dibujarMapaPuntos({ points: tecnico.puntos, apiUrl: API_URL, ancho: 1000, alto: 560, calidad: 0.8 }).catch(() => ""),
      (hechos, total) => onProgreso?.(`Mapas de técnicos: ${hechos} de ${total}…`)
    );
    tecnicos.forEach((tecnico, indice) => {
      if (imagenes[indice]) mapasTecnico.set(tecnico.clave, imagenes[indice]);
    });
  }

  onProgreso?.("Armando el PDF…");
  const [[{ jsPDF }, autoTableModulo], logoDataUrl] = await Promise.all([modulos, logo]);
  const doc = crearInformeTecnicos({
    jsPDF,
    autoTable: autoTableModulo.default,
    tecnicos,
    jornada,
    rango,
    todosLosTecnicos,
    tipoDe: getPointTypeStyle,
    describir,
    logoDataUrl,
    mapaGeneral,
    mapas: mapasTecnico,
    detalle,
    generadoEn: formatDateTime(new Date().toISOString()),
    generadoPor
  });
  const nombre = nombreArchivoTecnicos(fechaClave, todosLosTecnicos ? [] : tecnicos);
  if (imprimir) await imprimirPdf(doc, nombre);
  else saveReportPdf(doc, nombre, { title: "Informe de trabajo por técnico", reportType: "puntos-gps-tecnicos" });
}
