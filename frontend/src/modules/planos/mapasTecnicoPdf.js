import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { FUENTE_MAPA, textoPdf } from "./mapasTecnico.js";

// Un solo PDF con los mapas de un técnico: portada con el índice (ruta, barrio, claves,
// qué mapa va y en qué hoja empieza) y después el mapa de cada barrio en su orden de
// ruta. `cargar(mapa)` devuelve el PDF del barrio (Blob o bytes) o null.

const CARTA = [612, 792];
const MARGEN = 42;
const FILAS_POR_HOJA = 30;
const AZUL = rgb(11 / 255, 63 / 255, 115 / 255);
const TINTA = rgb(21 / 255, 33 / 255, 43 / 255);
const SUAVE = rgb(75 / 255, 90 / 255, 102 / 255);
const FILETE = rgb(201 / 255, 216 / 255, 230 / 255);
const AMBAR = rgb(138 / 255, 90 / 255, 12 / 255);

const COLUMNAS = [
  { titulo: "Ruta", x: 0, ancho: 34, derecha: true },
  { titulo: "Código", x: 44, ancho: 40 },
  { titulo: "Barrio", x: 90, ancho: 190 },
  { titulo: "Claves", x: 284, ancho: 50, derecha: true },
  { titulo: "Mapa", x: 346, ancho: 150 },
  { titulo: "Hoja", x: 494, ancho: 34, derecha: true }
];

const recortar = (fuente, texto, tamano, ancho) => {
  let valor = textoPdf(texto);
  if (fuente.widthOfTextAtSize(valor, tamano) <= ancho) return valor;
  while (valor.length > 1 && fuente.widthOfTextAtSize(`${valor}…`, tamano) > ancho) valor = valor.slice(0, -1);
  return `${valor}…`;
};

export const armarMapasTecnicoPdf = async ({ tecnico, mapas = [], cargar, onAvance, generado = new Date() }) => {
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

  const doc = await PDFDocument.create();
  doc.setTitle(textoPdf(`Mapas de ${tecnico}`));
  doc.setCreator("Control Aguas");
  const normal = await doc.embedFont(StandardFonts.Helvetica);
  const negrita = await doc.embedFont(StandardFonts.HelveticaBold);
  const hojasPortada = Math.max(1, Math.ceil(mapas.length / FILAS_POR_HOJA));

  // 2. Hoja de inicio de cada mapa (después de la portada).
  let siguiente = hojasPortada + 1;
  const inicioDe = cargados.map((pdf) => {
    if (!pdf) return null;
    const inicio = siguiente;
    siguiente += pdf.getPageCount();
    return inicio;
  });
  const impresos = cargados.filter(Boolean).length;
  const totalClaves = mapas.reduce((suma, mapa) => suma + Number(mapa.claves || 0), 0);
  const fecha = generado.toLocaleString("es-HN", { day: "numeric", month: "long", year: "numeric", hour: "numeric", minute: "2-digit" });

  // 3. Portada (una o más hojas, 30 barrios por hoja).
  for (let hoja = 0; hoja < hojasPortada; hoja += 1) {
    const pagina = doc.addPage(CARTA);
    const [, alto] = CARTA;
    let y = alto - MARGEN;
    pagina.drawText("AGUAS DE CHOLUTECA · PLANOS Y CROQUIS", { x: MARGEN, y: y - 8, size: 8, font: negrita, color: SUAVE });
    pagina.drawText(textoPdf(`Mapas de ${tecnico}`), { x: MARGEN, y: y - 30, size: 20, font: negrita, color: AZUL });
    pagina.drawText(textoPdf(`Barrios del reparto en su orden de ruta · ${fecha}`), { x: MARGEN, y: y - 46, size: 9.5, font: normal, color: SUAVE });
    y -= 60;
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: CARTA[0] - MARGEN, y }, thickness: 1.5, color: AZUL });
    if (hoja === 0) {
      y -= 26;
      const cifras = [
        ["Barrios", String(mapas.length)],
        ["Claves", totalClaves.toLocaleString("es-HN")],
        ["Mapas en este PDF", String(impresos)],
        ["Sin mapa", String(mapas.length - impresos)]
      ];
      cifras.forEach(([rotulo, valor], indice) => {
        const x = MARGEN + indice * 132;
        pagina.drawText(textoPdf(rotulo), { x, y: y + 12, size: 8, font: negrita, color: SUAVE });
        pagina.drawText(textoPdf(valor), { x, y: y - 6, size: 16, font: negrita, color: indice === 3 && mapas.length - impresos ? AMBAR : TINTA });
      });
      y -= 22;
      pagina.drawLine({ start: { x: MARGEN, y }, end: { x: CARTA[0] - MARGEN, y }, thickness: 0.6, color: FILETE });
    }
    y -= 22;
    COLUMNAS.forEach((columna) => {
      const ancho = negrita.widthOfTextAtSize(columna.titulo, 8);
      pagina.drawText(columna.titulo.toUpperCase(), { x: MARGEN + columna.x + (columna.derecha ? columna.ancho - ancho - 4 : 0), y, size: 8, font: negrita, color: AZUL });
    });
    y -= 6;
    pagina.drawLine({ start: { x: MARGEN, y }, end: { x: CARTA[0] - MARGEN, y }, thickness: 1, color: AZUL });
    const filas = mapas.slice(hoja * FILAS_POR_HOJA, (hoja + 1) * FILAS_POR_HOJA);
    filas.forEach((mapa, posicion) => {
      const indice = hoja * FILAS_POR_HOJA + posicion;
      y -= 17;
      const falla = mapa.fuente !== "sin_plano" && !cargados[indice];
      const estado = falla ? "No se pudo cargar" : mapa.fuente === "actualizado" ? `${FUENTE_MAPA.actualizado} v${mapa.version?.numero_version || 1}` : FUENTE_MAPA[mapa.fuente];
      const valores = [mapa.orden_ruta ? String(mapa.orden_ruta) : "—", String(mapa.codigo), mapa.nombre, Number(mapa.claves || 0).toLocaleString("es-HN"), estado, inicioDe[indice] ? String(inicioDe[indice]) : "—"];
      COLUMNAS.forEach((columna, c) => {
        const fuente = c === 2 ? negrita : normal;
        const texto = recortar(fuente, valores[c], 9.5, columna.ancho - 4);
        const ancho = fuente.widthOfTextAtSize(texto, 9.5);
        const color = c === 4 && (mapa.fuente === "sin_plano" || falla) ? AMBAR : TINTA;
        pagina.drawText(texto, { x: MARGEN + columna.x + (columna.derecha ? columna.ancho - ancho - 4 : 0), y, size: 9.5, font: fuente, color });
      });
      pagina.drawLine({ start: { x: MARGEN, y: y - 6 }, end: { x: CARTA[0] - MARGEN, y: y - 6 }, thickness: 0.4, color: FILETE });
    });
    const pie = textoPdf(`Mapa actualizado: última versión aprobada o publicada en Planos y croquis. Plano base: el PDF original del barrio. Hoja ${hoja + 1} de ${hojasPortada} del índice.`);
    pagina.drawText(recortar(normal, pie, 7.5, CARTA[0] - MARGEN * 2), { x: MARGEN, y: MARGEN - 14, size: 7.5, font: normal, color: SUAVE });
  }

  // 4. Los mapas, en el mismo orden.
  for (const pdf of cargados) {
    if (!pdf) continue;
    const paginas = await doc.copyPages(pdf, pdf.getPageIndices());
    paginas.forEach((pagina) => doc.addPage(pagina));
  }

  const bytes = await doc.save();
  return { blob: new Blob([bytes], { type: "application/pdf" }), impresos, sinMapa: mapas.length - impresos, hojas: doc.getPageCount() };
};
