// Salida única de los documentos: vista previa para imprimir, PDF o compartir.
// Las piezas pesadas (jsPDF, letras y logo) se bajan una vez por sesión, solo al usarlas.
import logoImpresion from "../../assets/logo-impresion.png";
import { announceReportGenerated, createReportId, saveReportPdf } from "../../utils/printDocument";
import { areaDeHoja, leerAjustes, papelInicial } from "./ajustes";
import { nombreArchivo } from "./documento";
import { LETRAS } from "./letras";
import { medidas } from "./papeles";

export { configurarImpresion } from "./ajustes";

const aBase64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let texto = "";
  for (let i = 0; i < bytes.length; i += 0x8000) texto += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  return btoa(texto);
};
// Si algo falla no se recuerda: el siguiente documento lo vuelve a intentar.
const bajados = new Map();
const bajar = (url) => {
  if (!bajados.has(url)) bajados.set(url, fetch(url).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error("sin pieza")))).then(aBase64).catch(() => { bajados.delete(url); return null; }));
  return bajados.get(url);
};
const logoBase = async (ajustes) => ajustes.logo || bajar(logoImpresion).then((datos) => (datos ? `data:image/png;base64,${datos}` : null));

// Sin la letra descargada (sin señal), Helvetica.
async function prepararLetra(pdf, area) {
  const titulo = LETRAS[area.titulos] || LETRAS.source, cuerpo = LETRAS[area.letra]?.texto ? LETRAS[area.letra] : LETRAS.source;
  const [normal, semi, bold, titular] = await Promise.all([...cuerpo.texto, titulo.titulo].map(bajar));
  if (!normal || !semi || !bold) return { familia: "helvetica", letra: (peso = "normal") => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold") };
  // Un lote puede juntar departamentos: cada letra de título lleva su propio nombre.
  const deTitulo = `HojaTitulo${area.titulos}`;
  [["Hoja", "normal", normal], ["Hoja", "bold", bold], ["HojaSemi", "normal", semi], [deTitulo, "normal", titular || bold]].forEach(([familia, estilo, datos]) => {
    pdf.addFileToVFS(`${familia}-${estilo}.ttf`, datos);
    pdf.addFont(`${familia}-${estilo}.ttf`, familia, estilo);
  });
  return { familia: "Hoja", letra: (peso = "normal") => (peso === "semi" ? pdf.setFont("HojaSemi", "normal") : peso === "titulo" ? pdf.setFont(deTitulo, "normal") : pdf.setFont("Hoja", peso)) };
}

// Se llama al pasar el cursor o al abrir una pantalla con informes: el clic ya encuentra todo.
export const prepararImpresion = (reportType = "") => {
  import("jspdf").catch(() => {}); import("./hojaPdf").catch(() => {}); import("./abrirVistaPrevia").catch(() => {});
  leerAjustes().then((ajustes) => {
    const area = areaDeHoja(reportType, ajustes, LETRAS);
    [...(LETRAS[area.letra].texto), LETRAS[area.titulos].titulo, logoImpresion].forEach(bajar);
  }).catch(() => {});
};

// Un PDF listo para dibujar con el estilo del departamento: { pdf, letra, logo, marca, familia, area }.
export async function crearPdf({ reportType = "", papel, orientacion = "portrait", area: elegida, ajustes: puestos } = {}) {
  const [{ jsPDF }, ajustes] = await Promise.all([import("jspdf"), puestos || leerAjustes()]);
  const area = elegida || areaDeHoja(reportType, ajustes, LETRAS);
  const pdf = new jsPDF({ unit: "mm", format: medidas(papel || papelInicial(ajustes), orientacion), orientation: orientacion, compress: true });
  return { pdf, ...(await estiloDe(pdf, area, ajustes)) };
}
async function estiloDe(pdf, area, ajustes) {
  const [logo, letras] = await Promise.all([logoBase(ajustes), prepararLetra(pdf, area)]);
  return { logo, marca: area.marca ? ajustes.fondo || null : null, area, ...letras };
}
// En un lote de varios departamentos, cada documento con el estilo del suyo.
async function conEstilo(pdf, docs, reportType) {
  if (!Array.isArray(docs) || docs.every((uno) => (uno.reportType || "documento") === reportType)) return docs;
  const ajustes = await leerAjustes(), estilos = new Map();
  for (const { reportType: tipo = "documento" } of docs) if (!estilos.has(tipo)) estilos.set(tipo, await estiloDe(pdf, areaDeHoja(tipo, ajustes, LETRAS), ajustes));
  return docs.map((uno) => ({ ...uno, estilo: estilos.get(uno.reportType || "documento") }));
}

// `hacer({ papel, orientacion, ajustar })` arma el PDF; se vuelve a llamar si en la vista previa
// se cambia el papel. `fija`: diseño propio, solo se elige el papel. modo: "pdf" lo guarda, "whatsapp" lo comparte y cualquier otro abre la vista previa.
export async function entregarPdf(hacer, { titulo, archivo = titulo, reportType = "documento", reportId = createReportId(), orientacion = "portrait", copia = null, fija = false }, modo) {
  const nombre = `${nombreArchivo(archivo)}-${new Date().toLocaleDateString("en-CA")}`;
  const guardar = (pdf) => saveReportPdf(pdf, nombre, { reportId, title: titulo, reportType });
  const papel = papelInicial(await leerAjustes());
  if (modo === "whatsapp" || modo === "pdf") {
    const pdf = await hacer({ papel, orientacion, ajustar: true });
    if (modo === "pdf") { guardar(pdf); return ""; }
    const files = [new File([pdf.output("blob")], `${nombre}.pdf`, { type: "application/pdf" })];
    if (navigator.share && navigator.canShare?.({ files })) {
      try { await navigator.share({ files }); return ""; } catch (error) { if (error.name === "AbortError") return ""; }
    }
    guardar(pdf);
    return "adjuntar";
  }
  const { abrirVistaPrevia } = await import("./abrirVistaPrevia");
  return abrirVistaPrevia({
    titulo, papel, orientacion, fija, hacer, guardar,
    alImprimir: async () => announceReportGenerated({ reportId, title: titulo, reportType, ...(copia ? await copia() : {}) })
  });
}

// Un documento descrito (ver documento.js), o varios seguidos en el mismo archivo. En un lote
// largo, `titulo` lo nombra y `resumen` es la hoja que queda en Auditoría en vez de todas.
export async function salida(doc, modo = "imprimir", { titulo, resumen } = {}) {
  const primero = [].concat(doc)[0], reportType = primero.reportType || "documento";
  const dibujador = import("./hojaPdf");
  const hacer = async ({ papel, orientacion, ajustar }) => {
    const [{ dibujarDocumento }, { pdf, ...piezas }] = await Promise.all([dibujador, crearPdf({ reportType, papel, orientacion })]);
    return dibujarDocumento(pdf, await conEstilo(pdf, doc, reportType), { ...piezas, ajustar });
  };
  // La copia que se guarda en Auditoría para volver a abrirla.
  const copia = async () => {
    const [{ imprimible }, ajustes] = await Promise.all([import("./hojaHtml"), leerAjustes()]);
    const { cuerpo, opciones } = imprimible(resumen || doc, { area: areaDeHoja(resumen?.reportType || reportType, ajustes, LETRAS), logo: ajustes.logo || new URL(logoImpresion, window.location.href).href, marca: ajustes.fondo, letras: LETRAS });
    return { bodyMarkup: cuerpo, ...opciones };
  };
  return entregarPdf(hacer, { titulo: titulo || primero.titulo, archivo: titulo || primero.archivo, reportType: resumen?.reportType || reportType, orientacion: primero.orientacion, copia }, modo);
}
