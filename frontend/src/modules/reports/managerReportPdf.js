import { saveReportPdf } from "../../utils/printDocument.js";
import { dibujarDocumento } from "../impresion/hojaPdf.js";
import { AREAS } from "../impresion/areas.js";

const dia = (valor) => new Date(valor).toLocaleDateString("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "short", year: "numeric" });
const esNumero = (valor) => /^(L\s)?-?[\d.,]+\s?%?$/.test(String(valor ?? "").trim());

export const hojaGerencial = (report) => ({
  titulo: report.title,
  detalle: [report.period ? `${dia(`${report.period.from}T12:00:00`)} al ${dia(`${report.period.to}T12:00:00`)}` : "Estado actual", report.filters.barrio].filter(Boolean).join(" · "),
  reportType: `manager.${report.type}`,
  secciones: report.sections.map(({ title, columns, rows }) => ({
    titulo: title,
    // Una columna va a la derecha si todo lo que trae son cifras.
    columnas: columns.map((titulo, i) => ({ titulo, alinear: rows.length && rows.every((fila) => fila[i] == null || fila[i] === "" || esNumero(fila[i])) ? "num" : undefined })),
    filas: rows.map((fila) => fila.map((valor) => (typeof valor === "number" ? valor.toLocaleString("en-US") : String(valor ?? "")))),
    vacio: "Sin registros para los filtros elegidos."
  })),
  nota: report.notes,
  pie: [report.cutoff ? `Datos del ${dia(report.cutoff)}` : "", report.report_id].filter(Boolean).join("  ·  ")
});

// `crear` da el PDF con el estilo del departamento; sin él (en las pruebas) sale en carta y Helvetica.
export const buildManagerReportPdf = async (report, { crear } = {}) => {
  let piezas = await crear?.();
  if (!piezas) {
    const { jsPDF } = await import("jspdf"), pdf = new jsPDF({ unit: "mm", format: "letter" });
    piezas = { pdf, area: AREAS.gerencia, letra: (peso) => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold") };
  }
  const { pdf, ...estilo } = piezas;
  dibujarDocumento(pdf, hojaGerencial(report), { ...estilo, ahora: new Date(report.created_at) });
  pdf.setProperties({ title: report.title, subject: `ID de reporte: ${report.report_id}`, author: "Aguas de Choluteca" });
  return pdf;
};

export const downloadManagerReport = async (report, apiFetch, options = {}) => {
  const doc = await buildManagerReportPdf(report, options);
  const bytes = doc.output("arraybuffer");
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const sha256 = Array.from(new Uint8Array(hash), (value) => value.toString(16).padStart(2, "0")).join("");
  for (const event of ["pdf_generated", "download_requested"]) {
    const response = await apiFetch(`/reports/manager/${report.report_id}/events`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ event, bytes: bytes.byteLength, sha256 }) });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message || "No se pudo registrar la exportación. El PDF no se descargó.");
  }
  if (options.isActive && !options.isActive()) throw new Error("La consulta se cerró antes de descargar el informe.");
  (options.save || saveReportPdf)(doc, `gerencia-${report.type}.pdf`, { reportId: report.report_id, title: report.title, reportType: `manager.${report.type}` });
};
