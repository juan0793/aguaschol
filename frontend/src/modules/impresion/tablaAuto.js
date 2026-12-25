// Tema de jspdf-autotable con el mismo aspecto de hojaPdf.js: sin rellenos ni rejilla. Lo usan
// los informes que combinan mapas, gráficas y tablas dentro del mismo dibujo.
import { LINEA, MARGEN, TINTA } from "./lienzo.js";

export const temaTabla = (familia = "helvetica", tam = 7.4, { acento = TINTA, tenue = LINEA } = {}) => ({
  theme: "plain",
  showHead: "everyPage",
  rowPageBreak: "avoid",
  margin: { left: MARGEN, right: MARGEN, top: 16, bottom: 13 },
  styles: { font: familia, fontSize: tam, cellPadding: { top: 1.15, bottom: 1.15, left: 1.3, right: 1.3 }, textColor: TINTA, lineColor: tenue, lineWidth: { bottom: 0.15 }, overflow: "linebreak", valign: "top" },
  headStyles: { fillColor: false, textColor: acento, fontStyle: "bold", fontSize: tam * 0.96, lineColor: acento, lineWidth: { bottom: 0.35 }, valign: "bottom" },
  footStyles: { fillColor: false, textColor: acento, fontStyle: "bold", lineColor: acento, lineWidth: { top: 0.4 } },
  showFoot: "lastPage"
});

// El encabezado y el total de cada columna se alinean como sus datos (autotable no lo hace).
export const alineada = (autoTable) => (pdf, opciones) => autoTable(pdf, {
  ...opciones,
  didParseCell: (data) => {
    const lado = opciones.columnStyles?.[data.column.index]?.halign;
    if (lado && data.section !== "body") data.cell.styles.halign = lado;
    opciones.didParseCell?.(data);
  }
});
