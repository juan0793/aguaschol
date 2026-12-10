// PDF de la ficha de un solar baldío (una hoja carta, sin mapa) y de los solares elegidos. Arman
// lo mismo que SolarFichaPrint y SolaresElegidosPrint. Se generan en el navegador.

import { saveReportPdf } from "../../../utils/printDocument";
import { barrioDe, etiquetaSolar, serviciosTexto } from "../utils/solares";
import { ESTADOS_DOCUMENTO, descripcionSolar, filaCiclo, motivoTexto, nombreArchivo, resumenFacturas, tomadoComoBaldio, tomadoCorto, totalesElegidos, ubicacionPartes } from "../utils/solaresFicha";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";

const AZUL_PROFUNDO = [11, 63, 115];
const GRIS = [246, 249, 252];
const BORDE = [216, 225, 234];
const TEXTO = [22, 36, 47];
const TEXTO_SUAVE = [91, 107, 122];
const ROJO = [168, 32, 45];
const VERDE = [15, 107, 79];
const MARGEN = 36;
const ALTO_ENCABEZADO = 62;

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
// jsPDF no trae las comillas angulares ni el signo menos en todas sus fuentes.
const limpio = (texto) => String(texto ?? "").replace(/[\u00ab\u00bb\u201c\u201d]/g, "\"").replace(/[\u202f\u00a0]/g, " ").replace(/\u2212/g, "-");
const cambio = (valor) => (valor == null ? "-" : `${valor > 0 ? "+" : valor < 0 ? "-" : ""}${formatLempiras(Math.abs(valor))}`);

const cargarPdf = async (orientation) => {
  const [{ jsPDF }, autoTableModulo] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  return { doc: new jsPDF({ unit: "pt", format: "letter", orientation }), autoTable: autoTableModulo.default || autoTableModulo };
};

const encabezado = (doc, titulo, subtitulo, etiqueta = null) => {
  const ancho = doc.internal.pageSize.getWidth();
  doc.setFillColor(...AZUL_PROFUNDO);
  doc.rect(0, 0, ancho, ALTO_ENCABEZADO, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(7.5);
  doc.text("AGUAS DE CHOLUTECA · CONTROL DE ENTREGAS", MARGEN, 21);
  doc.setFontSize(14);
  doc.text(limpio(titulo), MARGEN, 39);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9);
  doc.text(limpio(subtitulo), MARGEN, 52);
  if (etiqueta) {
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    const largo = doc.getTextWidth(etiqueta) + 14;
    doc.setDrawColor(255, 255, 255);
    doc.roundedRect(ancho - MARGEN - largo, 28, largo, 16, 3, 3, "S");
    doc.text(etiqueta, ancho - MARGEN - largo / 2, 39, { align: "center" });
  }
  doc.setTextColor(...TEXTO);
};

const pies = (doc, centro) => {
  const paginas = doc.internal.getNumberOfPages();
  const generado = limpio(new Date().toLocaleString("es-HN"));
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    doc.setPage(pagina);
    const ancho = doc.internal.pageSize.getWidth();
    const alto = doc.internal.pageSize.getHeight();
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXTO_SUAVE);
    doc.text(`Uso interno · Administración y Gerencia · ${limpio(centro)}`, MARGEN, alto - 20);
    doc.text(`Generado: ${generado}${paginas > 1 ? ` · Página ${pagina} de ${paginas}` : ""}`, ancho - MARGEN, alto - 20, { align: "right" });
  }
};

const titulo = (doc, texto, y, nota = "") => {
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...AZUL_PROFUNDO);
  doc.text(texto.toUpperCase(), MARGEN, y);
  if (nota) {
    const largo = doc.getTextWidth(texto.toUpperCase());
    doc.setFont("helvetica", "normal");
    doc.setFontSize(7.5);
    doc.setTextColor(...TEXTO_SUAVE);
    doc.text(limpio(nota), MARGEN + largo + 8, y);
  }
  doc.setTextColor(...TEXTO);
};

export const descargarFichaSolarPdf = async (hoja) => {
  const { doc, autoTable } = await cargarPdf("portrait");
  const { ficha, motivos = [], verSaldo } = hoja;
  const { solar, ciclos, resumen, ubicacion } = ficha;
  const ancho = doc.internal.pageSize.getWidth();
  const util = ancho - MARGEN * 2;
  encabezado(doc, "Ficha de solar baldío", `${etiquetaSolar(solar)} · ${barrioDe(solar)}`, solar.certeza === "por_revisar" ? "POR REVISAR" : "CONFIRMADO");

  // Tomado como solar baldío.
  let y = ALTO_ENCABEZADO + 14;
  const renglones = tomadoComoBaldio(solar).map((renglon) => `• ${limpio(renglon)}`);
  if (solar.certeza === "por_revisar") renglones.push("Por revisar: solo lo dice una observación del técnico; nadie eligió el motivo \"Solar baldío\".");
  doc.setFontSize(8.5);
  const lineas = renglones.flatMap((renglon) => doc.splitTextToSize(renglon, util - 20));
  const altoTomado = 22 + lineas.length * 11;
  doc.setFillColor(...GRIS);
  doc.setDrawColor(...BORDE);
  doc.roundedRect(MARGEN, y, util, altoTomado, 4, 4, "FD");
  titulo(doc, "Tomado como solar baldío", y + 14);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  lineas.forEach((linea, indice) => doc.text(linea, MARGEN + 10, y + 27 + indice * 11));
  y += altoTomado + 14;

  // Datos del padrón (izquierda); ubicación en coordenadas y deuda de hoy (derecha).
  // Sin mapa: así la ficha cabe en una hoja.
  const mitad = (util - 18) / 2;
  const derechaX = MARGEN + mitad + 18;
  titulo(doc, "Datos en el padrón", y);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9.5);
  doc.setTextColor(...AZUL_PROFUNDO);
  doc.text("UBICACIÓN", derechaX, y);
  const tablaDatos = (filas, x) => {
    autoTable(doc, {
      startY: y + 6,
      body: filas.map(([rotulo, valor]) => [rotulo.toUpperCase(), limpio(valor)]),
      margin: { left: x, right: ancho - x - mitad },
      tableWidth: mitad,
      theme: "plain",
      styles: { font: "helvetica", fontSize: 8.5, cellPadding: { top: 2.5, bottom: 2.5, left: 0, right: 4 }, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: { bottom: 0.5 } },
      columnStyles: { 0: { cellWidth: 82, fontSize: 7, fontStyle: "bold", textColor: TEXTO_SUAVE }, 1: { fontStyle: "bold" } }
    });
    return doc.lastAutoTable.finalY;
  };
  const finIzquierda = tablaDatos([
    ["Nombre", solar.nombre || (solar.cuentas.length ? "Sin nombre en el padrón" : "No está en el padrón")],
    ["Clave", solar.clave || "-"],
    ["Abonado", solar.cuentas.map((cuenta) => cuenta.abonado).filter(Boolean).join(", ") || solar.abonado || "-"],
    ["Barrio", barrioDe(solar)],
    ["Servicios activos", serviciosTexto(solar)]
  ], MARGEN);
  const lugar = ubicacionPartes(ubicacion);
  let finDerecha = tablaDatos([["Coordenadas", lugar.coordenadas], ["Origen", lugar.fuente]], derechaX) + 8;
  if (verSaldo && solar.cuentas.length) {
    doc.setDrawColor(...AZUL_PROFUNDO);
    doc.setLineWidth(1.2);
    doc.line(derechaX, finDerecha, derechaX + mitad, finDerecha);
    doc.setLineWidth(0.5);
    const tercio = mitad / 3;
    [["CAPITAL", solar.saldo?.capital, TEXTO], ["MORA", solar.saldo?.mora, ROJO], ["DEUDA HOY", solar.saldo?.total, AZUL_PROFUNDO]].forEach(([rotulo, valor, color], indice) => {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(7);
      doc.setTextColor(...TEXTO_SUAVE);
      doc.text(rotulo, derechaX + indice * tercio, finDerecha + 11);
      doc.setFontSize(indice === 2 ? 11 : 10);
      doc.setTextColor(...color);
      doc.text(limpio(formatLempiras(valor)), derechaX + indice * tercio, finDerecha + 25);
    });
    finDerecha += 32;
  }
  y = Math.max(finIzquierda, finDerecha) + 14;

  // Cifras del recorrido.
  const cifras = [
    ["CICLOS SIN ENTREGAR", `${formatNumber(resumen.sin_entregar)} de ${plural(resumen.ciclos, "ciclo", "ciclos")}`],
    ["COMO SOLAR", plural(resumen.como_solar, "ciclo", "ciclos")],
    ["RESPONSABLE", resumen.tecnicos.join(", ") || "-"],
    ...(verSaldo ? [["DEUDA CRECIÓ", resumen.crecimiento == null ? "-" : cambio(resumen.crecimiento)]] : [])
  ];
  autoTable(doc, {
    startY: y,
    head: [cifras.map(([rotulo]) => rotulo)],
    body: [cifras.map(([, valor]) => limpio(valor))],
    margin: { left: MARGEN, right: MARGEN },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, fontStyle: "bold", textColor: AZUL_PROFUNDO, cellPadding: { top: 2, bottom: 3, left: 0, right: 6 } },
    headStyles: { fontSize: 7, textColor: TEXTO_SUAVE, lineColor: AZUL_PROFUNDO, lineWidth: { top: 1.2 } },
    columnStyles: verSaldo ? { 2: { cellWidth: util * 0.38 } } : {}
  });
  y = doc.lastAutoTable.finalY + 14;

  // Ciclo por ciclo.
  titulo(doc, "Ciclo por ciclo", y, "la factura según el reporte de entregas y la deuda de la cuenta en el padrón");
  const filas = ciclos.map((ciclo) => ({ ciclo, fila: filaCiclo(ciclo, motivos) }));
  const cabeza = ["Ciclo", "Factura", "Responsable", "Motivo / observación", ...(verSaldo ? ["Capital", "Mora", "Deuda acumulada", "Cambio"] : [])];
  const mayor = Math.max(1, ...ciclos.map((ciclo) => Number(ciclo.deuda?.total || 0)));
  autoTable(doc, {
    startY: y + 6,
    head: [cabeza.map((texto) => (texto === "Deuda acumulada" ? "Deuda acum." : texto))],
    body: filas.map(({ ciclo, fila }) => [
      limpio(`${ciclo.etiqueta}${ciclo.padron && ciclo.padron !== "vigente" ? `\npadrón ${formatDate(ciclo.padron)}` : ciclo.en_curso ? "\npadrón vigente" : ""}`),
      limpio(`${fila.factura}${fila.fecha ? `\n${fila.fecha}` : ""}`),
      limpio(fila.tecnico),
      limpio(fila.detalle || "-"),
      ...(verSaldo ? [
        ciclo.deuda ? limpio(formatLempiras(ciclo.deuda.capital)) : "-",
        ciclo.deuda ? limpio(formatLempiras(ciclo.deuda.mora)) : "-",
        ciclo.deuda ? limpio(formatLempiras(ciclo.deuda.total)) : "-",
        limpio(cambio(ciclo.aumento))
      ] : [])
    ]),
    margin: { left: MARGEN, right: MARGEN, bottom: 40 },
    styles: { font: "helvetica", fontSize: 7, cellPadding: { top: 2.2, bottom: 2.2, left: 2.5, right: 2.5 }, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: 0.4, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: GRIS, textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } },
    columnStyles: {
      0: { cellWidth: 70 },
      1: { cellWidth: 66 },
      2: { cellWidth: verSaldo ? 74 : 120 },
      ...(verSaldo ? { 4: { halign: "right", cellWidth: 50 }, 5: { halign: "right", cellWidth: 50, textColor: ROJO }, 6: { halign: "right", cellWidth: 58, fontStyle: "bold", textColor: AZUL_PROFUNDO }, 7: { halign: "right", cellWidth: 46 } } : {})
    },
    didParseCell: (celda) => {
      if (celda.section !== "body") return;
      const fila = filas[celda.row.index]?.fila;
      if (fila && celda.column.index === 1) {
        celda.cell.styles.fontStyle = "bold";
        celda.cell.styles.textColor = fila.tono === "sin" ? ROJO : fila.tono === "ok" ? VERDE : TEXTO_SUAVE;
      }
    },
    willDrawCell: (celda) => {
      if (!verSaldo || celda.section !== "body" || celda.column.index !== 6) return;
      const total = Number(filas[celda.row.index]?.ciclo.deuda?.total || 0);
      if (!total) return;
      const largo = (celda.cell.width - 6) * (total / mayor);
      doc.setFillColor(227, 237, 249);
      doc.rect(celda.cell.x + celda.cell.width - 3 - largo, celda.cell.y + 2, largo, celda.cell.height - 4, "F");
    }
  });
  y = doc.lastAutoTable.finalY + 10;
  const sinCopia = ciclos.some((ciclo) => !ciclo.en_curso && !ciclo.deuda);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(7);
  doc.setTextColor(...TEXTO_SUAVE);
  doc.text(doc.splitTextToSize(limpio([
    "Una factura \"Entregada\" se deduce del reporte: el barrio tuvo lote cerrado y la cuenta no quedó de sobrante.",
    verSaldo ? "La deuda de cada ciclo es la del padrón importado hasta su cierre; el ciclo en curso usa el padrón vigente." : "",
    verSaldo && sinCopia ? "\"-\": no hay copia del padrón de ese ciclo." : ""
  ].filter(Boolean).join(" ")), util), MARGEN, y);

  pies(doc, etiquetaSolar(solar));
  return saveReportPdf(doc, `solar-baldio-${nombreArchivo(etiquetaSolar(solar))}`, { title: `Ficha de solar baldío ${etiquetaSolar(solar)}`, reportType: "entregas-solar-ficha" });
};

export const descargarElegidosPdf = async (hoja) => {
  const { doc, autoTable } = await cargarPdf("portrait");
  const { lista, verSaldo } = hoja;
  const totales = totalesElegidos(lista);
  const ancho = doc.internal.pageSize.getWidth();
  const util = ancho - MARGEN * 2;
  const sub = `${plural(totales.n, "predio registrado", "predios registrados")} como solar baldío${verSaldo ? ` · deuda ${formatLempiras(totales.total)}` : ""}`;
  encabezado(doc, "Solares baldíos", sub);

  let y = ALTO_ENCABEZADO + 16;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const porRevisar = totales.n - totales.confirmados;
  const aviso = doc.splitTextToSize(limpio(`Estos predios están tomados como solar baldío (sin construcción) en Control de entregas: el técnico no entregó la factura por ese motivo, se marcaron en campo o los agregó administración.${porRevisar ? ` ${plural(porRevisar, "está", "están")} por revisar: solo lo dice una observación del técnico.` : ""}`), util - 16);
  doc.setFillColor(...GRIS);
  doc.rect(MARGEN, y, util, aviso.length * 11 + 10, "F");
  doc.setFillColor(...AZUL_PROFUNDO);
  doc.rect(MARGEN, y, 2.5, aviso.length * 11 + 10, "F");
  doc.text(aviso, MARGEN + 10, y + 13);
  y += aviso.length * 11 + 22;

  const cabeza = ["N.º", "Clave", "Descripción", "Barrio", "Tomado como baldío", ...(verSaldo ? ["Deuda"] : [])];
  autoTable(doc, {
    startY: y,
    head: [cabeza],
    body: lista.map((solar, indice) => {
      const descripcion = descripcionSolar(solar);
      return [
        String(indice + 1),
        etiquetaSolar(solar),
        limpio([descripcion.nombre, descripcion.cuenta, solar.cuentas.length ? `Servicios: ${serviciosTexto(solar)}` : "", descripcion.observacion].filter(Boolean).join("\n")),
        limpio(barrioDe(solar)),
        limpio(`${tomadoCorto(solar) || "-"}${solar.certeza === "por_revisar" ? "\nPor revisar" : ""}`),
        ...(verSaldo ? [solar.cuentas.length ? limpio(`${formatLempiras(solar.saldo?.total)}\nmora ${formatLempiras(solar.saldo?.mora)}`) : "-"] : [])
      ];
    }),
    foot: [[
      { content: `Total · ${plural(totales.n, "solar", "solares")}`, colSpan: 5 },
      ...(verSaldo ? [{ content: limpio(`${formatLempiras(totales.total)}\nmora ${formatLempiras(totales.mora)}`), styles: { halign: "right" } }] : [])
    ]],
    showFoot: "lastPage",
    margin: { left: MARGEN, right: MARGEN, top: ALTO_ENCABEZADO + 16, bottom: 40 },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 3.5, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: { bottom: 0.5 }, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: GRIS, textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } },
    footStyles: { textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { top: 1 } },
    rowPageBreak: "avoid",
    columnStyles: {
      0: { halign: "right", cellWidth: 22 },
      1: { cellWidth: 64, fontStyle: "bold" },
      3: { cellWidth: 84 },
      4: { cellWidth: 118, textColor: AZUL_PROFUNDO },
      ...(verSaldo ? { 5: { halign: "right", cellWidth: 78, fontStyle: "bold", textColor: AZUL_PROFUNDO } } : {})
    },
    didDrawPage: () => encabezado(doc, "Solares baldíos", sub)
  });

  pies(doc, plural(totales.n, "solar", "solares"));
  const fecha = new Date().toISOString().slice(0, 10);
  return saveReportPdf(doc, `solares-baldios-elegidos-${fecha}`, { title: "Solares baldíos elegidos", reportType: "entregas-solares-elegidos" });
};


export const descargarFacturasPdf = async (hoja) => {
  const { doc, autoTable } = await cargarPdf("landscape");
  const { filas, barrio, motivos = [] } = hoja;
  const resumen = resumenFacturas(filas);
  const unBarrio = Boolean(barrio);
  const sub = `${barrio || "Todos los barrios"} · ${plural(resumen.n, "factura", "facturas")} de ${plural(resumen.solares, "solar", "solares")}${resumen.desde ? ` · ${formatDate(resumen.desde)} al ${formatDate(resumen.hasta)}` : ""}`;
  encabezado(doc, "Facturas no entregadas de solares baldíos", sub);

  autoTable(doc, {
    startY: ALTO_ENCABEZADO + 16,
    head: [["FACTURAS", "COMO SOLAR", "SOLARES", "POR TÉCNICO"]],
    body: [[formatNumber(resumen.n), formatNumber(resumen.como_solar), formatNumber(resumen.solares), limpio(resumen.por_tecnico.map((fila) => `${fila.tecnico} ${formatNumber(fila.n)}`).join(" · "))]],
    margin: { left: MARGEN, right: MARGEN },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 10, fontStyle: "bold", textColor: AZUL_PROFUNDO, cellPadding: { top: 2, bottom: 3, left: 0, right: 8 } },
    headStyles: { fontSize: 7, textColor: TEXTO_SUAVE, lineColor: AZUL_PROFUNDO, lineWidth: { top: 1.2 } },
    columnStyles: { 0: { cellWidth: 80 }, 1: { cellWidth: 80 }, 2: { cellWidth: 80 }, 3: { fontSize: 8.5 } }
  });

  const cabeza = ["N.º", "Fecha", "Clave", "Abonado y nombre", ...(unBarrio ? [] : ["Barrio"]), "Técnico", "Motivo / observación", "Estado"];
  autoTable(doc, {
    startY: doc.lastAutoTable.finalY + 12,
    head: [cabeza],
    body: filas.map((fila, indice) => [
      String(indice + 1),
      formatDate(fila.fecha),
      etiquetaSolar(fila.solar),
      limpio(`${fila.solar.nombre || "-"}${fila.solar.abonado ? `\nAbonado ${fila.solar.abonado}` : ""}`),
      ...(unBarrio ? [] : [limpio(barrioDe(fila.solar))]),
      limpio(fila.tecnico || "-"),
      limpio(`${motivoTexto(fila.motivo, motivos)}${fila.observacion ? `\n"${fila.observacion}"` : ""}`),
      limpio(ESTADOS_DOCUMENTO[fila.estado] || fila.estado || "-")
    ]),
    margin: { left: MARGEN, right: MARGEN, top: ALTO_ENCABEZADO + 16, bottom: 40 },
    theme: "plain",
    styles: { font: "helvetica", fontSize: 8, cellPadding: 3, textColor: TEXTO, lineColor: [233, 238, 244], lineWidth: { bottom: 0.5 }, overflow: "linebreak", valign: "top" },
    headStyles: { fillColor: GRIS, textColor: AZUL_PROFUNDO, fontStyle: "bold", lineColor: AZUL_PROFUNDO, lineWidth: { bottom: 1 } },
    rowPageBreak: "avoid",
    columnStyles: Object.fromEntries(cabeza.map((nombre, indice) => [indice, {
      "N.º": { halign: "right", cellWidth: 26 },
      Fecha: { cellWidth: 58 },
      Clave: { cellWidth: 72, fontStyle: "bold" },
      Barrio: { cellWidth: 110 },
      "Técnico": { cellWidth: 110 },
      Estado: { cellWidth: 70 }
    }[nombre] || {}])),
    didParseCell: (celda) => {
      if (celda.section === "body" && cabeza[celda.column.index] === "Motivo / observación" && filas[celda.row.index]?.detecta) celda.cell.styles.textColor = ROJO;
    },
    didDrawPage: () => encabezado(doc, "Facturas no entregadas de solares baldíos", sub)
  });

  pies(doc, plural(resumen.n, "factura", "facturas"));
  return saveReportPdf(doc, `solares-facturas-no-entregadas-${nombreArchivo(barrio || "todos")}`, { title: `Facturas no entregadas de solares · ${barrio || "Todos los barrios"}`, reportType: "entregas-solares-facturas" });
};
