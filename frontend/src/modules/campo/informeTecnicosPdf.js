// Informe de trabajo de campo por técnico (Puntos GPS, administración). Sin React: lo arma
// informeTecnicos.js con jsPDF, autotable, el logo y los mapas ya dibujados.
//
// Hoja 1: cifras del equipo y rendimiento por técnico.
// Hoja 2: puntos por hora (barras apiladas por técnico + tabla técnico × hora) y mapa general
//         con un color por técnico.
// Una hoja (o más) por técnico: sus cifras, su mapa, puntos por tipo y por hora, y el detalle
// de cada punto en orden de hora.
import {
  ESTADOS_VALIDACION,
  TIPOS_PUNTO,
  matrizPorHora,
  resumenEquipo,
  textoDuracion,
  textoHora,
  textoHoraCorta,
  textoHoraRedonda,
  textoPuntos,
  textoRitmo,
  textoTecnicos
} from "./supervisionDatos.js";
import { rgb } from "../impresion/areas.js";
import { GRIS as TENUE, LINEA, MARGEN, TINTA, TONOS, crearLienzo } from "../impresion/lienzo.js";
import { alineada, temaTabla } from "../impresion/tablaAuto.js";

const TEXTO = TINTA;

const LAVADO = [238, 242, 246];
const OCRE = TONOS.ocre;
const OCRE_FONDO = [255, 245, 220];
const ALTO_ENCABEZADO = 8;
const ALTO_PIE = 1;
// Una pausa de más de una hora sin marcar se resalta en ocre.
export const PAUSA_LARGA_MIN = 60;

const mezclar = (color, fondo, peso) => color.map((canal, indice) => Math.round(canal * peso + fondo[indice] * (1 - peso)));

// Las fuentes estándar de jsPDF no traen los espacios finos que usa Intl ("8:05 a. m.").
export const limpio = (texto) => String(texto ?? "").replace(/[   ]/g, " ").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"');

const horario = (medidas) => (medidas.primero ? `${textoHora(medidas.primero)} a ${textoHora(medidas.ultimo)}` : "-");
const precision = (valor) => (valor === null || valor === undefined ? "-" : `±${textoRitmo(valor)} m`);

/** Nombre de archivo: informe-tecnicos-2026-12-02[-luis-paz].pdf */
export const nombreArchivoTecnicos = (fechaClave, tecnicos = []) => {
  const base = `informe-tecnicos-${fechaClave || "jornada"}`;
  if (tecnicos.length !== 1) return `${base}.pdf`;
  const nombre = tecnicos[0].nombre.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  return `${base}-${nombre || "tecnico"}.pdf`;
};

/**
 * @param {object} o
 * @param {object} o.pdf        jsPDF horizontal en milímetros, con `letra`, `logo`, `familia` y `area` (crearPdf)
 * @param {Function} o.autoTable
 * @param {object[]} o.tecnicos      tecnicosDeJornada() de los puntos ya filtrados
 * @param {string} o.jornada         "02 de dic de 2026"
 * @param {string} o.rango           textoRangoHoras(filtro)
 * @param {boolean} [o.todosLosTecnicos]  sin filtro de técnicos (para el subtítulo)
 * @param {(tipo) => { label: string, short: string, color: string }} o.tipoDe
 * @param {(punto) => { descripcion: string, referencia: string }} o.describir
 * @param {string} [o.mapaGeneral]   JPEG con un color por técnico
 * @param {Map<string,string>} [o.mapas]  JPEG por clave de técnico
 * @param {boolean} [o.detalle=true] incluir la tabla de cada punto
 * @param {string} [o.generadoPor]
 */
export function crearInformeTecnicos({
  pdf: doc,
  letra,
  logo,
  marca,
  familia,
  area,
  autoTable: autoTableBase,
  tecnicos,
  jornada,
  rango,
  todosLosTecnicos = true,
  tipoDe,
  describir,
  mapaGeneral = "",
  mapas = new Map(),
  detalle = true,
  generadoPor = ""
}) {
  const lienzo = crearLienzo(doc, { letra, logo, marca, area });
  const autoTable = alineada(autoTableBase);
  const PROFUNDO = lienzo.acento, AZUL = lienzo.acento;
  const ancho = doc.internal.pageSize.getWidth();
  const alto = doc.internal.pageSize.getHeight();
  const util = ancho - MARGEN * 2;
  const resumen = resumenEquipo(tecnicos);
  const alcance = todosLosTecnicos ? "Todo el equipo" : tecnicos.length === 1 ? tecnicos[0].nombre : textoTecnicos(tecnicos.length);
  const subtitulo = limpio(`Jornada del ${jornada} · ${rango} · ${alcance}`);
  const inicioContenido = MARGEN + ALTO_ENCABEZADO;

  const texto = (valor, x, y, { tamano = 9, estilo = "normal", color = TINTA, alinear = "left", maxAncho } = {}) => {
    doc.setFont(familia, estilo);
    doc.setFontSize(tamano);
    doc.setTextColor(...color);
    const contenido = maxAncho ? doc.splitTextToSize(limpio(valor), maxAncho) : limpio(valor);
    doc.text(contenido, x, y, { align: alinear, baseline: "alphabetic" });
  };

  const encabezado = () => lienzo.continuacion("Trabajo de campo por técnico", subtitulo);

  const nuevaHoja = () => {
    doc.addPage();
    encabezado();
    return inicioContenido;
  };

  const tituloSeccion = (valor, y, nota = "") => {
    texto(valor, MARGEN, y, { tamano: 10.5, estilo: "bold", color: TINTA });
    if (nota) texto(nota, ancho - MARGEN, y, { tamano: 7.5, color: TENUE, alinear: "right" });
    return y + 3.5;
  };

  const cifras = (items, y) => lienzo.cifras(y, items.map(({ valor, etiqueta, nota }) => [limpio(valor), etiqueta, limpio(nota)]));

  const puntoColor = (x, y, color, radio = 1.5) => {
    doc.setFillColor(...rgb(color));
    doc.circle(x, y, radio, "F");
  };

  const estiloTabla = {
    ...temaTabla(familia, 8.6, lienzo),
    margin: { left: MARGEN, right: MARGEN, top: inicioContenido, bottom: 13 },
    willDrawPage: (data) => {
      if (data.pageNumber > 1) encabezado();
    }
  };

  // ── Hoja 1: equipo ──────────────────────────────────────────────────────
  let y = lienzo.membrete(11.2, { titulo: "Trabajo de campo por técnico", detalle: subtitulo });
  y = cifras([
    { etiqueta: "Puntos marcados", valor: resumen.total.toLocaleString("es-HN"), nota: `${resumen.viviendas.toLocaleString("es-HN")} viviendas` },
    { etiqueta: "Técnicos con puntos", valor: String(resumen.tecnicos), nota: resumen.tecnicos ? `${textoRitmo(resumen.promedioPorTecnico)} por técnico` : "" },
    { etiqueta: "Horario del equipo", valor: limpio(horario(resumen)), nota: resumen.duracionMin ? textoDuracion(resumen.duracionMin) : "" },
    { etiqueta: "Hora con más puntos", valor: resumen.horaPico === null ? "-" : limpio(`${textoHoraRedonda(resumen.horaPico)} a ${textoHoraRedonda(resumen.horaPico + 1)}`), nota: resumen.horaPico === null ? "" : textoPuntos(Math.max(0, ...matrizPorHora(tecnicos).totales)) },
    { etiqueta: "Más puntos", valor: resumen.masPuntos ? limpio(resumen.masPuntos.nombre) : "-", nota: resumen.masPuntos ? String(resumen.masPuntos.total) : "" }
  ], y);

  y = tituloSeccion("Rendimiento por técnico", y + 9, "Prom./hora = puntos ÷ horas del reloj en que marcó. Precisión = error medio del GPS.");
  // "Observado" no cabe en la columna: va abreviado.
  const tiposCortos = TIPOS_PUNTO.map((tipo) => (tipo === "punto_observado" ? "Observ." : tipoDe(tipo).short));
  const filasTecnicos = tecnicos.map((tecnico, indice) => [
    String(indice + 1),
    tecnico.nombre,
    String(tecnico.total),
    resumen.total ? `${Math.round((tecnico.total / resumen.total) * 100)} %` : "-",
    ...TIPOS_PUNTO.map((tipo) => (tecnico.porTipo[tipo] ? String(tecnico.porTipo[tipo]) : "")),
    limpio(horario(tecnico)),
    textoDuracion(tecnico.duracionMin),
    String(tecnico.horasActivas),
    textoRitmo(tecnico.ritmo),
    tecnico.total > 1 ? textoDuracion(tecnico.mayorPausaMin) : "-",
    precision(tecnico.precisionMedia)
  ]);
  autoTable(doc, {
    ...estiloTabla,
    startY: y,
    head: [["#", "Técnico", "Puntos", "%", ...tiposCortos, "Horario", "En campo", "Horas", "Prom./hora", "Mayor pausa", "Precisión"]],
    body: filasTecnicos,
    foot: [[
      "", "Equipo", String(resumen.total), resumen.total ? "100 %" : "-",
      ...TIPOS_PUNTO.map((tipo) => (resumen.porTipo[tipo] ? String(resumen.porTipo[tipo]) : "")),
      limpio(horario(resumen)), textoDuracion(resumen.duracionMin),
      String(resumen.horasActivas), textoRitmo(resumen.ritmo), "", precision(resumen.precisionMedia)
    ]],
    headStyles: { ...estiloTabla.headStyles, fontSize: 8, cellPadding: { top: 1.6, bottom: 1.6, left: 0.8, right: 0.8 } },
    columnStyles: {
      0: { cellWidth: 6, halign: "center", textColor: TENUE },
      1: { cellWidth: 36, cellPadding: { top: 1.4, bottom: 1.4, left: 5.4, right: 1.6 }, fontStyle: "bold" },
      2: { cellWidth: 13, halign: "right", fontStyle: "bold" },
      3: { cellWidth: 11, halign: "right" },
      ...Object.fromEntries(TIPOS_PUNTO.map((_, indice) => [4 + indice, { halign: "center", cellWidth: 13 }])),
      10: { cellWidth: 35, halign: "center" },
      11: { cellWidth: 18, halign: "center" },
      12: { cellWidth: 11, halign: "center" },
      13: { cellWidth: 17, halign: "right", fontStyle: "bold" },
      14: { cellWidth: 16, halign: "center" },
      15: { halign: "right" }
    },
    didParseCell: (data) => {
      if (data.section !== "body") return;
      const tecnico = tecnicos[data.row.index];
      if (data.column.index === 14 && tecnico?.total > 1 && tecnico.mayorPausaMin > PAUSA_LARGA_MIN) {
        data.cell.styles.fillColor = OCRE_FONDO;
        data.cell.styles.textColor = OCRE;
        data.cell.styles.fontStyle = "bold";
      }
    },
    didDrawCell: (data) => {
      if (data.section === "body" && data.column.index === 1) {
        const tecnico = tecnicos[data.row.index];
        if (tecnico) puntoColor(data.cell.x + 2.6, data.cell.y + data.cell.height / 2, tecnico.color, 1.4);
      }
    }
  });
  y = doc.lastAutoTable.finalY;
  const largas = tecnicos.filter((tecnico) => tecnico.total > 1 && tecnico.mayorPausaMin > PAUSA_LARGA_MIN);
  if (largas.length && y + 10 < alto - MARGEN - ALTO_PIE) {
    texto(`En ocre, más de ${PAUSA_LARGA_MIN} minutos seguidos sin marcar puntos: ${largas.map((tecnico) => `${tecnico.nombre} (desde las ${textoHora(tecnico.pausaDesde)})`).join("; ")}. Puede ser traslado, almuerzo o una zona sin trabajo; conviene confirmarlo con el técnico.`, MARGEN, y + 6, { tamano: 7.5, color: OCRE, maxAncho: util });
  }

  // ── Hoja 2: por hora y mapa del equipo ─────────────────────────────────
  const matriz = matrizPorHora(tecnicos);
  if (matriz.horas.length) {
    y = nuevaHoja();
    const anchoGrafico = mapaGeneral ? util * 0.52 : util;
    const altoGrafico = 78;
    y = tituloSeccion("Puntos del equipo por hora", y + 2, mapaGeneral ? "" : "Cada color es un técnico.");
    const graficoY = y + 1;
    // Barras apiladas por técnico.
    const ejeX = MARGEN + 8;
    const base = graficoY + altoGrafico - 8;
    const altoUtil = altoGrafico - 16;
    const anchoBarras = anchoGrafico - 10;
    const paso = anchoBarras / matriz.horas.length;
    const barra = Math.min(16, paso * 0.68);
    const tope = Math.max(1, matriz.maximoTotal);
    const marcas = tope <= 5 ? tope : 4;
    doc.setLineWidth(0.15);
    for (let indice = 0; indice <= marcas; indice += 1) {
      const valor = Math.round((tope / marcas) * indice);
      const lineaY = base - (valor / tope) * altoUtil;
      doc.setDrawColor(...LINEA);
      doc.line(ejeX, lineaY, ejeX + anchoBarras, lineaY);
      texto(String(valor), ejeX - 1.5, lineaY + 1, { tamano: 6.5, color: TENUE, alinear: "right" });
    }
    matriz.horas.forEach((hora, columna) => {
      const x = ejeX + paso * columna + (paso - barra) / 2;
      let acumulado = 0;
      matriz.filas.forEach((fila) => {
        const valor = fila.conteos[columna];
        if (!valor) return;
        const altoSegmento = (valor / tope) * altoUtil;
        doc.setFillColor(...rgb(fila.tecnico.color));
        doc.rect(x, base - acumulado - altoSegmento, barra, altoSegmento, "F");
        acumulado += altoSegmento;
      });
      if (matriz.totales[columna]) texto(String(matriz.totales[columna]), x + barra / 2, base - acumulado - 1.2, { tamano: 6.8, estilo: "bold", color: TEXTO, alinear: "center" });
      texto(textoHoraCorta(hora), x + barra / 2, base + 3.6, { tamano: 6.8, color: TENUE, alinear: "center" });
    });
    texto("Hora del día (inicio de cada hora; 12 = mediodía)", ejeX + anchoBarras / 2, base + 7.4, { tamano: 6.5, color: TENUE, alinear: "center" });

    if (mapaGeneral) {
      const mapaX = MARGEN + anchoGrafico + 6;
      const mapaAncho = util - anchoGrafico - 6;
      const mapaAlto = mapaAncho * (880 / 1400);
      texto("Mapa del equipo", mapaX, y - 3.5, { tamano: 10.5, estilo: "bold" });
      try {
        doc.addImage(mapaGeneral, "JPEG", mapaX, graficoY, mapaAncho, mapaAlto);
        doc.setDrawColor(...LINEA);
        doc.rect(mapaX, graficoY, mapaAncho, mapaAlto);
      } catch {
        // Mapa no disponible: queda el resto de la hoja.
      }
    }

    // Leyenda de colores.
    let leyendaX = MARGEN;
    let leyendaY = graficoY + altoGrafico + 4;
    tecnicos.forEach((tecnico) => {
      const etiqueta = limpio(`${tecnico.nombre} (${tecnico.total})`);
      doc.setFontSize(7.5);
      const anchoEtiqueta = doc.getTextWidth(etiqueta) + 8;
      if (leyendaX + anchoEtiqueta > ancho - MARGEN) {
        leyendaX = MARGEN;
        leyendaY += 4.6;
      }
      puntoColor(leyendaX + 1.5, leyendaY - 1, tecnico.color, 1.5);
      texto(etiqueta, leyendaX + 4.5, leyendaY, { tamano: 7.5, color: TEXTO });
      leyendaX += anchoEtiqueta;
    });

    y = tituloSeccion("Técnico × hora", leyendaY + 8, "Cada casilla: puntos marcados entre esa hora y la siguiente.");
    autoTable(doc, {
      ...estiloTabla,
      startY: y,
      head: [["Técnico", ...matriz.horas.map((hora) => limpio(textoHoraRedonda(hora))), "Total"]],
      body: matriz.filas.map((fila) => [fila.tecnico.nombre, ...fila.conteos.map((valor) => (valor ? String(valor) : "")), String(fila.tecnico.total)]),
      foot: [["Equipo", ...matriz.totales.map((valor) => (valor ? String(valor) : "")), String(resumen.total)]],
      footStyles: { ...estiloTabla.footStyles, halign: "center" },
      columnStyles: { 0: { cellWidth: 44, fontStyle: "bold", cellPadding: { top: 1.4, bottom: 1.4, left: 5.4, right: 1.6 } } },
      didParseCell: (data) => {
        if (data.column.index > 0) data.cell.styles.halign = "center";
        if (data.section === "foot" && data.column.index === 0) data.cell.styles.halign = "left";
        if (data.section !== "body" || data.column.index === 0 || data.column.index > matriz.horas.length) return;
        const valor = matriz.filas[data.row.index]?.conteos[data.column.index - 1] || 0;
        if (!valor) return;
        const peso = 0.12 + 0.6 * (valor / Math.max(1, matriz.maximo));
        data.cell.styles.fillColor = mezclar(AZUL, [255, 255, 255], peso);
        data.cell.styles.textColor = peso > 0.45 ? [255, 255, 255] : PROFUNDO;
        data.cell.styles.fontStyle = "bold";
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 0) {
          const fila = matriz.filas[data.row.index];
          if (fila) puntoColor(data.cell.x + 2.6, data.cell.y + data.cell.height / 2, fila.tecnico.color, 1.4);
        }
      }
    });
  }

  // ── Una sección por técnico ────────────────────────────────────────────
  tecnicos.forEach((tecnico) => {
    y = nuevaHoja();
    puntoColor(MARGEN + 2.4, y + 0.6, tecnico.color, 2.4);
    texto(tecnico.nombre, MARGEN + 7, y + 2, { tamano: 13, estilo: "bold" });
    texto(limpio(`${textoPuntos(tecnico.total)} · ${horario(tecnico)}`), ancho - MARGEN, y + 2, { tamano: 9, color: TEXTO, alinear: "right" });
    y = cifras([
      { etiqueta: "Puntos", valor: String(tecnico.total), nota: resumen.total ? `${Math.round((tecnico.total / resumen.total) * 100)} % del equipo` : "" },
      { etiqueta: "Tiempo en campo", valor: textoDuracion(tecnico.duracionMin), nota: `${tecnico.horasActivas} h con puntos` },
      { etiqueta: "Promedio por hora", valor: textoRitmo(tecnico.ritmo), nota: resumen.ritmo ? `equipo ${textoRitmo(resumen.ritmo)}` : "" },
      { etiqueta: "Mayor pausa", valor: tecnico.total > 1 ? textoDuracion(tecnico.mayorPausaMin) : "-", nota: tecnico.pausaDesde && tecnico.total > 1 ? limpio(`desde ${textoHora(tecnico.pausaDesde)}`) : "" },
      { etiqueta: "Precisión media", valor: precision(tecnico.precisionMedia), nota: tecnico.aMano ? `${tecnico.aMano} a mano` : "todos con GPS" }
    ], y + 4);

    const mapa = mapas.get(tecnico.clave);
    const bloqueY = y + 5;
    let bloqueAlto = 0;
    const ladoX = mapa ? MARGEN + 150 + 6 : MARGEN;
    const ladoAncho = mapa ? util - 150 - 6 : util;
    if (mapa) {
      const mapaAlto = 150 * (560 / 1000);
      try {
        doc.addImage(mapa, "JPEG", MARGEN, bloqueY, 150, mapaAlto);
        doc.setDrawColor(...LINEA);
        doc.rect(MARGEN, bloqueY, 150, mapaAlto);
        bloqueAlto = mapaAlto;
      } catch {
        bloqueAlto = 0;
      }
    }
    // Por tipo.
    let ladoY = bloqueY + 3;
    texto("Por tipo", ladoX, ladoY, { tamano: 8.5, estilo: "bold" });
    ladoY += 2;
    const maxTipo = Math.max(1, ...TIPOS_PUNTO.map((tipo) => tecnico.porTipo[tipo]));
    TIPOS_PUNTO.forEach((tipo) => {
      const cantidad = tecnico.porTipo[tipo];
      ladoY += 5;
      const estilo = tipoDe(tipo);
      puntoColor(ladoX + 1.4, ladoY - 1.1, estilo.color, 1.3);
      texto(estilo.label, ladoX + 4.5, ladoY, { tamano: 7.5, color: cantidad ? TEXTO : TENUE });
      const barraX = ladoX + 42;
      const barraAncho = ladoAncho - 42 - 10;
      doc.setFillColor(...LAVADO);
      doc.rect(barraX, ladoY - 2.6, barraAncho, 3, "F");
      if (cantidad) {
        doc.setFillColor(...rgb(estilo.color));
        doc.rect(barraX, ladoY - 2.6, Math.max(0.8, barraAncho * (cantidad / maxTipo)), 3, "F");
      }
      texto(String(cantidad), ladoX + ladoAncho, ladoY, { tamano: 7.5, estilo: "bold", color: cantidad ? TINTA : TENUE, alinear: "right" });
    });
    // Por hora (columnas pequeñas, mismas horas del equipo).
    ladoY += 9;
    texto("Por hora", ladoX, ladoY, { tamano: 8.5, estilo: "bold" });
    const fila = matriz.filas.find((item) => item.tecnico.clave === tecnico.clave);
    if (fila) {
      const altoBarras = 20;
      const baseY = ladoY + 4 + altoBarras;
      const pasoHora = ladoAncho / matriz.horas.length;
      const maxHora = Math.max(1, ...fila.conteos);
      fila.conteos.forEach((valor, indice) => {
        const x = ladoX + pasoHora * indice + pasoHora * 0.15;
        const anchoBarra = pasoHora * 0.7;
        doc.setFillColor(...LAVADO);
        doc.rect(x, baseY - altoBarras, anchoBarra, altoBarras, "F");
        if (valor) {
          const altoValor = (valor / maxHora) * altoBarras;
          doc.setFillColor(...rgb(tecnico.color));
          doc.rect(x, baseY - altoValor, anchoBarra, altoValor, "F");
          texto(String(valor), x + anchoBarra / 2, baseY - altoValor - 0.8, { tamano: 6, estilo: "bold", color: TEXTO, alinear: "center" });
        }
        texto(textoHoraCorta(matriz.horas[indice]), x + anchoBarra / 2, baseY + 3, { tamano: 6, color: TENUE, alinear: "center" });
      });
      ladoY = baseY + 4;
    }
    // Revisión de la oficina.
    ladoY += 6;
    const estados = Object.entries(tecnico.porEstado).filter(([, cantidad]) => cantidad);
    if (estados.length) {
      texto(`Revisión: ${estados.map(([estado, cantidad]) => `${ESTADOS_VALIDACION[estado]} ${cantidad}`).join(" · ")}`, ladoX, ladoY, { tamano: 7.5, color: TEXTO, maxAncho: ladoAncho });
      ladoY += 4;
    }

    y = Math.max(bloqueY + bloqueAlto, ladoY) + 6;
    if (!detalle) return;
    const ordenados = [...tecnico.puntos].sort((a, b) => new Date(a.created_at) - new Date(b.created_at) || Number(a.id || 0) - Number(b.id || 0));
    if (y > alto - MARGEN - ALTO_PIE - 24) y = nuevaHoja();
    y = tituloSeccion(`Detalle de puntos de ${tecnico.nombre}`, y, "En orden de hora.");
    autoTable(doc, {
      ...estiloTabla,
      startY: y,
      head: [["#", "Hora", "Tipo", "Clave / descripción técnica", "Referencia", "Coordenadas", "±", "Viv.", "Revisión"]],
      body: ordenados.map((punto, indice) => {
        const { descripcion, referencia } = describir(punto);
        return [
          String(indice + 1),
          limpio(textoHora(new Date(punto.created_at))),
          tipoDe(punto.point_type).label,
          limpio(descripcion || "-"),
          limpio(referencia || ""),
          `${Number(punto.latitude).toFixed(6)}, ${Number(punto.longitude).toFixed(6)}`,
          punto.accuracy_meters ? `${Math.round(Number(punto.accuracy_meters))} m` : "a mano",
          String(Math.max(1, Number(punto.housing_units) || 1)),
          punto.pending ? "Por enviar" : ESTADOS_VALIDACION[punto.validation_status] || ESTADOS_VALIDACION.pending
        ];
      }),
      columnStyles: {
        0: { cellWidth: 8, halign: "center", textColor: TENUE },
        1: { cellWidth: 19, halign: "center" },
        2: { cellWidth: 32, cellPadding: { top: 1.4, bottom: 1.4, left: 4.6, right: 1.6 } },
        3: { cellWidth: 70 },
        4: { cellWidth: 46 },
        5: { cellWidth: 34, fontSize: 7, halign: "center" },
        6: { cellWidth: 12, halign: "center" },
        7: { cellWidth: 9, halign: "center" },
        8: { halign: "center" }
      },
      didDrawCell: (data) => {
        if (data.section === "body" && data.column.index === 2) {
          const punto = ordenados[data.row.index];
          if (punto) puntoColor(data.cell.x + 2.2, data.cell.y + data.cell.height / 2, tipoDe(punto.point_type).color, 1.2);
        }
      }
    });
  });

  lienzo.pie(limpio(generadoPor));
  return doc;
}
