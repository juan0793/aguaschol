// PDF de Solares baldíos con lo que se ve en pantalla. Arma lo mismo que la hoja
// impresa (SolaresPrint): cifras, estadísticas y la lista con su saldo. Se genera en
// el navegador, como el de Exclusiones.

import { saveReportPdf } from "../../../utils/printDocument";
import { FUENTES, cuentaLinea, etiquetaSolar, sabemosDe, serviciosTexto } from "../utils/solares";
import { formatLempiras, formatNumber } from "../utils/entregasFormatters";

const AZUL_PROFUNDO = [11, 63, 115];
const GRIS = [246, 249, 252];
const TEXTO = [22, 36, 47];
const TEXTO_SUAVE = [91, 107, 122];
const REVISAR = [253, 246, 232];
const MARGEN = 40;
const ALTO_ENCABEZADO = 70;

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
// jsPDF no trae las comillas angulares en todas sus fuentes: se cambian por comillas rectas.
const limpio = (texto) => String(texto ?? "").replace(/[«»“”]/g, "\"").replace(/[\u202f\u00a0]/g, " ");

export const descargarSolaresPdf = async (hoja) => {
  const [{ jsPDF }, autoTableModulo] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const autoTable = autoTableModulo.default || autoTableModulo;
  const { filtros, totales, lista, verSaldo, orden } = hoja;
  const doc = new jsPDF({ unit: "pt", format: "letter", orientation: "landscape" });
  const ancho = doc.internal.pageSize.getWidth();

  const encabezado = () => {
    doc.setFillColor(...AZUL_PROFUNDO);
    doc.rect(0, 0, ancho, ALTO_ENCABEZADO, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.text("AGUAS DE CHOLUTECA · CONTROL DE ENTREGAS", MARGEN, 24);
    doc.setFontSize(15);
    doc.text("Solares baldíos", MARGEN, 44);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);
    doc.text(limpio(`Predios sin construcción identificados al repartir facturas, en campo y por administración · orden: ${orden}`), MARGEN, 59);
    doc.setTextColor(...TEXTO);
  };

  const tabla = (head, body, startY, opciones = {}) => {
    autoTable(doc, {
      startY,
      head: [head],
      body,
      margin: { left: MARGEN, right: MARGEN, top: ALTO_ENCABEZADO + 18, bottom: 44 },
      styles: { font: "helvetica", fontSize: 8, cellPadding: 3.5, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: 0.4, overflow: "linebreak" },
      headStyles: { fillColor: GRIS, textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } },
      footStyles: { fillColor: [255, 255, 255], textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { top: 1 } },
      showHead: "everyPage",
      showFoot: "lastPage",
      didDrawPage: () => encabezado(),
      ...opciones
    });
    return doc.lastAutoTable.finalY + 16;
  };

  encabezado();
  let y = ALTO_ENCABEZADO + 24;
  if (filtros.length) y = tabla(["Filtro", "Valor"], filtros.map((filtro) => [filtro.rotulo, limpio(filtro.valor)]), y, { columnStyles: { 0: { fontStyle: "bold", cellWidth: 110 } } });

  const cifras = [
    ["Solares", formatNumber(totales.total)],
    ["Confirmados", formatNumber(totales.confirmados)],
    ["Con saldo", formatNumber(totales.con_saldo)],
    ["Con agua activa", formatNumber(totales.con_agua)],
    verSaldo ? ["Saldo", formatLempiras(totales.saldo)] : ["Fuera del padrón", formatNumber(totales.sin_padron)]
  ];
  y = tabla(cifras.map(([rotulo]) => rotulo), [cifras.map(([, valor]) => valor)], y, {
    styles: { fontSize: 11, fontStyle: "bold", halign: "center", textColor: AZUL_PROFUNDO, cellPadding: 5, lineColor: [233, 238, 244], lineWidth: 0.4 },
    headStyles: { fillColor: GRIS, textColor: TEXTO_SUAVE, fontSize: 7.5, halign: "center", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } }
  });

  // Tres estadísticas lado a lado.
  const columnas = verSaldo ? 3 : 2;
  const anchoStat = (ancho - MARGEN * 2 - (columnas - 1) * 16) / columnas;
  const inicioStats = y;
  const stat = (indice, head, body) => {
    autoTable(doc, {
      startY: inicioStats,
      head: [head],
      body,
      margin: { left: MARGEN + indice * (anchoStat + 16), right: ancho - MARGEN - indice * (anchoStat + 16) - anchoStat, top: ALTO_ENCABEZADO + 18 },
      tableWidth: anchoStat,
      styles: { font: "helvetica", fontSize: 7.5, cellPadding: 3, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: 0.4 },
      headStyles: { fillColor: GRIS, textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } },
      columnStyles: { 1: { halign: "right" }, 2: { halign: "right" } },
      didDrawPage: () => encabezado()
    });
    return doc.lastAutoTable.finalY;
  };
  const finales = [
    stat(0, verSaldo ? ["Barrio", "Solares", "Saldo"] : ["Barrio", "Solares"], totales.por_barrio.slice(0, 10).map((fila) => [limpio(fila.barrio), formatNumber(fila.n), ...(verSaldo ? [formatLempiras(fila.saldo)] : [])])),
    ...(verSaldo ? [stat(1, ["Saldo", "Solares", "Suma"], totales.por_rango.map((rango) => [rango.etiqueta, formatNumber(rango.n), formatLempiras(rango.saldo)]))] : []),
    stat(columnas - 1, ["Identificado por", "Solares"], FUENTES.map((fuente) => [limpio(fuente.etiqueta), formatNumber(totales.por_fuente[fuente.codigo])]))
  ];
  y = Math.max(...finales) + 20;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(10.5);
  doc.setTextColor(...AZUL_PROFUNDO);
  doc.text(`Lista de solares · ${plural(totales.total, "solar", "solares")}`, MARGEN, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(...TEXTO_SUAVE);
  doc.text("\"Por revisar\": solo lo dice una observación del técnico. El saldo es el del padrón vigente.", MARGEN, y + 11);
  doc.setTextColor(...TEXTO);
  y += 22;

  const cabeza = ["N.º", "Clave / abonado", "Nombre", ...(verSaldo ? ["Capital", "Mora", "Saldo"] : []), "Servicios", "Lo que sabemos"];
  const cuerpo = lista.map((solar, indice) => {
    const monto = (campo) => (solar.cuentas.length ? formatLempiras(solar.saldo?.[campo]) : "—");
    return [
      String(indice + 1),
      `${etiquetaSolar(solar)}${solar.certeza === "por_revisar" ? "\nPor revisar" : ""}`,
      limpio(`${solar.nombre || (solar.cuentas.length ? "Sin nombre" : "No está en el padrón")}\n${cuentaLinea(solar)}`),
      ...(verSaldo ? [monto("capital"), monto("mora"), monto("total")] : []),
      serviciosTexto(solar),
      limpio(sabemosDe(solar).slice(0, 3).join("\n"))
    ];
  });
  const derecha = { halign: "right", cellWidth: 66 };
  tabla(cabeza, cuerpo, y, {
    styles: { fontSize: 7.5, cellPadding: 3, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: 0.4, overflow: "linebreak", valign: "top" },
    columnStyles: Object.fromEntries(cabeza.map((nombre, indice) => [indice, {
      "N.º": { halign: "right", cellWidth: 24 },
      "Clave / abonado": { cellWidth: 76 },
      Nombre: { cellWidth: 150 },
      Capital: derecha,
      Mora: derecha,
      Saldo: { ...derecha, fontStyle: "bold" },
      Servicios: { cellWidth: 80 }
    }[nombre] || {}])),
    foot: [[
      { content: `Total · ${plural(totales.total, "solar", "solares")}`, colSpan: 3 },
      ...(verSaldo ? [totales.capital, totales.mora, totales.saldo].map((valor) => ({ content: formatLempiras(valor), styles: { halign: "right" } })) : []),
      { content: `${formatNumber(totales.con_agua)} con agua activa · ${formatNumber(totales.sin_padron)} fuera del padrón`, colSpan: 2 }
    ]],
    didParseCell: (celda) => {
      if (celda.section === "body" && lista[celda.row.index]?.certeza === "por_revisar") celda.cell.styles.fillColor = REVISAR;
    }
  });

  const paginas = doc.internal.getNumberOfPages();
  const generado = limpio(new Date(hoja.generadoEn || Date.now()).toLocaleString("es-HN"));
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina);
    const alto = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXTO_SUAVE);
    doc.text("Uso interno · Administración y Gerencia", MARGEN, alto - 22);
    doc.text(`Generado: ${generado}`, ancho / 2, alto - 22, { align: "center" });
    doc.text(`Página ${pagina} de ${paginas}`, ancho - MARGEN, alto - 22, { align: "right" });
  }

  const fecha = new Date().toISOString().slice(0, 10);
  return saveReportPdf(doc, `solares-baldios-${fecha}`, { title: "Solares baldíos", reportType: "entregas-solares" });
};
