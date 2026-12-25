import { PDFDocument } from "pdf-lib";
import { celda, num } from "../impresion/documento.js";
import { FUENTE_MAPA } from "./mapasTecnico.js";

// Un solo PDF con los mapas de un técnico: portada con el índice (ruta, barrio, claves,
// qué mapa va y en qué hoja empieza) y después el mapa de cada barrio en su orden de
// ruta. `cargar(mapa)` devuelve el PDF del barrio (Blob o bytes) o null.
const hojaPortada = ({ tecnico, mapas, cargados, inicioDe }) => {
  const impresos = cargados.filter(Boolean).length;
  return {
    titulo: `Mapas de ${tecnico}`,
    detalle: "Barrios del reparto en su orden de ruta",
    cifras: [[mapas.length, "Barrios"], [mapas.reduce((suma, mapa) => suma + Number(mapa.claves || 0), 0).toLocaleString("en-US"), "Claves"], [impresos, "Con mapa"], [mapas.length - impresos, "Sin mapa"]],
    secciones: [{
      columnas: [num("Ruta"), "Código", { titulo: "Barrio", fuerte: true }, num("Claves"), "Mapa", num("Hoja")],
      filas: mapas.map((mapa, indice) => {
        const falta = !cargados[indice];
        const estado = mapa.fuente !== "sin_plano" && falta ? "No se pudo cargar" : mapa.fuente === "actualizado" ? `${FUENTE_MAPA.actualizado}, versión ${mapa.version?.numero_version || 1}` : FUENTE_MAPA[mapa.fuente];
        return [mapa.orden_ruta || "—", mapa.codigo, mapa.nombre, Number(mapa.claves || 0).toLocaleString("en-US"), falta ? celda(estado, { tono: "ocre" }) : estado, inicioDe[indice] || "—"];
      })
    }],
    nota: "Mapa actualizado: la última versión aprobada o publicada en Planos y croquis. Plano base: el PDF original del barrio."
  };
};

export const armarMapasTecnicoPdf = async ({ tecnico, mapas = [], cargar, onAvance }) => {
  // 1. Se cargan los mapas (de tres en tres) para saber cuántas hojas ocupa cada uno.
  const cargados = new Array(mapas.length).fill(null);
  const conMapa = mapas.map((mapa, indice) => ({ mapa, indice })).filter(({ mapa }) => mapa.fuente !== "sin_plano");
  let hechos = 0;
  for (let inicio = 0; inicio < conMapa.length; inicio += 3) {
    await Promise.all(conMapa.slice(inicio, inicio + 3).map(async ({ mapa, indice }) => {
      try {
        const contenido = await cargar(mapa);
        const bytes = contenido instanceof Blob ? await contenido.arrayBuffer() : contenido;
        cargados[indice] = bytes ? await PDFDocument.load(bytes, { ignoreEncryption: true }) : null;
      } catch {
        cargados[indice] = null;
      }
      hechos += 1;
      onAvance?.(hechos, conMapa.length);
    }));
  }

  // 2. La portada dice en qué hoja empieza cada mapa: se dibuja otra vez si ocupa más de una.
  const [{ crearPdf }, { dibujarDocumento }] = await Promise.all([import("../impresion/salida"), import("../impresion/hojaPdf")]);
  const portada = async (hojas) => {
    let siguiente = hojas + 1;
    const inicioDe = cargados.map((mapa) => { if (!mapa) return null; const inicio = siguiente; siguiente += mapa.getPageCount(); return inicio; });
    const { pdf, ...estilo } = await crearPdf({ reportType: "mapas-tecnico" });
    dibujarDocumento(pdf, hojaPortada({ tecnico, mapas, cargados, inicioDe }), estilo);
    return pdf.getNumberOfPages() === hojas ? pdf : portada(pdf.getNumberOfPages());
  };
  const doc = await PDFDocument.load((await portada(1)).output("arraybuffer"));
  doc.setTitle(`Mapas de ${tecnico}`);
  const impresos = cargados.filter(Boolean).length;

  // 3. Los mapas, en el mismo orden.
  for (const pdf of cargados) {
    if (!pdf) continue;
    const paginas = await doc.copyPages(pdf, pdf.getPageIndices());
    paginas.forEach((pagina) => doc.addPage(pagina));
  }

  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: "application/pdf" }), impresos, sinMapa: mapas.length - impresos, hojas: doc.getPageCount() };
};
