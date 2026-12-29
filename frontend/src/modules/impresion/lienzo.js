// Piezas de dibujo que comparten todas las hojas en PDF: letra, líneas, encabezado, cifras,
// pestaña, pie y logo de fondo. Recibe un jsPDF en milímetros y `letra(peso)`: no toca el navegador.
import { AREAS, aclarar, rgb } from "./areas.js";
import { dibujo, pintarDibujo } from "./dibujos.js";
import { etiquetaCifra, fechaEmision, limpio, mayuscula } from "./documento.js";

export const TINTA = [28, 41, 51], GRIS = [74, 89, 101], LINEA = [218, 226, 233], GUIA = [158, 172, 184], CERO = [132, 146, 158];
export const TONOS = { rojo: [176, 38, 30], verde: [30, 112, 74], ocre: [146, 84, 12], azul: [20, 91, 178] };
export const MARGEN = 11.6;
const MM = 0.3528;

export function crearLienzo(pdf, { letra, logo = null, marca = null, area = AREAS.administracion, x: X = MARGEN, k = 1, ahora = new Date() } = {}) {
  const ancho = pdf.internal.pageSize.getWidth();
  const alto = pdf.internal.pageSize.getHeight();
  const util = ancho - X * 2;
  const fondo = alto - 12.5;
  const acento = rgb(area.acento);
  const tenue = aclarar(area.acento, 0.24);

  const fijar = (peso, tam, color = TINTA) => { letra(peso); pdf.setFontSize(tam).setTextColor(...color); };
  const medir = (contenido, peso = "normal", tam = 8) => { letra(peso); return pdf.setFontSize(tam).getTextWidth(limpio(contenido)); };
  const partir = (contenido, w, peso = "normal", tam = 8) => { letra(peso); return pdf.setFontSize(tam).splitTextToSize(limpio(contenido).replace(/\bL (?=-?\d)/g, "L\u00a0"), Math.max(w, 4)).map(limpio); }; // "L 90.00" no se parte
  const texto = (contenido, x, y, { peso = "normal", tam = 8.6, color = TINTA, alinear = "left", cabe = null, minimo = 5 } = {}) => {
    let t = tam;
    if (cabe) while (t > minimo && medir(contenido, peso, t) > cabe) t -= 0.2;
    fijar(peso, t, color);
    pdf.text(limpio(contenido), x, y, { align: alinear });
  };
  const raya = (y, color = LINEA, grosor = 0.2, x = X, largo = util) => pdf.setDrawColor(...color).setLineWidth(grosor).line(x, y, x + largo, y);

  const sello = (x, y, lado) => { if (logo) pdf.addImage(logo, "PNG", x, y, lado, lado, "logo", "FAST"); };
  const detalles = (detalle, derecha) => [detalle, (derecha || []).filter(Boolean).join("  ·  ")].filter(Boolean);

  // Encabezado bajo, para dos fichas en una hoja: sin dibujo.
  function membreteCompacto(y, { titulo, detalle, derecha }) {
    const lado = 8.4, x = X + (logo ? lado + 2.6 : 0);
    sello(X, y, lado);
    const w = medir(area.nombre, "semi", 9);
    texto(titulo, x, y + 4.6, { peso: "titulo", tam: 15, cabe: util - (x - X) - w - 6, minimo: 10 });
    texto(area.nombre, X + util, y + 4.4, { peso: "semi", tam: 9, color: acento, alinear: "right" });
    texto(detalles(detalle, derecha).join("  ·  "), x, y + 8.6, { tam: 8.6, color: GRIS, cabe: util - (x - X), minimo: 6 });
    return y + lado + 2;
  }

  // Encabezado de la primera hoja: departamento, título, detalle y el dibujo del departamento.
  function membrete(y, { titulo, detalle = "", derecha = [], compacto = false }) {
    if (compacto) return membreteCompacto(y, { titulo, detalle, derecha });
    const figura = dibujo(area.dibujo);
    if (figura?.regla) {
      for (let i = 0; i <= 100; i += 1) pdf.setDrawColor(...acento).setLineWidth(i % 10 ? 0.16 : 0.34).line(X + (util * i) / 100, 6.6, X + (util * i) / 100, 6.6 + (i % 10 === 0 ? 3.2 : i % 5 ? 1.3 : 2.1));
      y = Math.max(y, 12.4);
    }
    const completo = Boolean(figura?.completo), lado = 8.4 * k;
    const altoFigura = completo ? 9.4 * k : 25 * k;
    const anchoFigura = !figura ? 0 : completo ? util : Math.min((altoFigura * figura.ancho) / figura.alto, util * 0.44);
    const w = util - (figura && !completo ? anchoFigura + 7 : completo ? 46 : 0);
    let tam = 22 * k;
    while (tam > 15 * k && partir(titulo, w, "titulo", tam).length > 1) tam -= 0.5;
    const lineas = partir(titulo, w, "titulo", tam).slice(0, 2);
    if (!figura || !completo) {
      sello(X, y, lado);
      texto(area.nombre, X + (logo ? lado + 2.4 : 0), y + lado / 2 + 1.4 * k, { peso: "semi", tam: 11 * k, color: acento });
    } else {
      sello(X + util - lado, y, lado);
      texto(area.nombre, X + util - (logo ? lado + 2.4 : 0), y + lado / 2 + 1.4 * k, { peso: "semi", tam: 11 * k, color: acento, alinear: "right" });
    }
    let py = y + (completo ? 0 : lado + 2.4 * k);
    lineas.forEach((linea) => { py += tam * MM * 1.06; texto(linea, X, py - tam * MM * 0.16, { peso: "titulo", tam }); });
    const td = 9.8 * k;
    detalles(detalle, derecha).forEach((parte) => partir(parte, w, "normal", td).slice(0, 4).forEach((linea) => { py += td * MM * 1.32; texto(linea, X, py + 0.5, { tam: td, color: GRIS }); }));
    if (completo) {
      py = Math.max(py, y + lado) + 3;
      pintarDibujo(pdf, area.dibujo, area.acento, X, py, util, altoFigura);
      return py + altoFigura + 1.5;
    }
    if (figura) {
      const altoReal = (anchoFigura * figura.alto) / figura.ancho;
      pintarDibujo(pdf, area.dibujo, area.acento, X + util - anchoFigura, y, anchoFigura, altoReal);
      py = Math.max(py, y + altoReal);
    }
    return py + 2;
  }

  // "46 puntos   1 barrio   24 cajas": la cifra en color y su nombre al lado, en las líneas que ocupe.
  function frase(y, lista, { tam = 13 * k } = {}) {
    const chico = Math.max(8, tam * 0.76), paso = tam * MM * 1.5;
    let x = X, py = y + tam * MM * 1.05;
    lista.forEach(([valor, etiqueta, nota]) => {
      const rotulo = `${mayuscula(etiqueta).replace(/^\p{Lu}(?=\p{Ll}|\s|$)/u, (l) => l.toLowerCase())}${nota ? ` (${nota})` : ""}`;
      const wv = medir(valor, "titulo", tam), w = wv + 1.3 + medir(rotulo, "normal", chico);
      if (x > X && x + w > X + util) { x = X; py += paso; }
      texto(valor, x, py, { peso: "titulo", tam, color: acento });
      texto(rotulo, x + wv + 1.3, py, { tam: chico, color: GRIS, cabe: X + util - x - wv - 1.3 });
      x += w + 7;
    });
    return py + 2.4;
  }

  function cifras(y, crudas = []) {
    const lista = crudas.map(([valor, etiqueta, nota]) => [valor, etiquetaCifra(valor, etiqueta), nota]);
    if (!lista.length) return y;
    if (area.cifras === "principal") {
      const [[valor, etiqueta, nota], ...resto] = lista, tam = 30 * k;
      texto(mayuscula(etiqueta), X, y + 4.6, { tam: 10 * k, color: GRIS });
      texto(valor, X, y + 5.4 + tam * MM * 0.86, { peso: "titulo", tam, color: acento, cabe: util });
      let py = y + 6.6 + tam * MM * 0.9;
      if (nota) { py += 3.4; texto(nota, X, py, { tam: 9.6 * k, color: GRIS, cabe: util }); py += 1; }
      return resto.length ? frase(py + 0.6, resto, { tam: 12 * k }) : py + 1.5;
    }
    return area.cifras === "grandes" && lista.length <= 4 ? frase(y, lista, { tam: 23 * k }) : frase(y + 1, lista);
  }

  // Encabezado corto de las hojas que siguen.
  function continuacion(titulo, derecha = "") {
    const w = derecha ? Math.min(medir(derecha, "normal", 8), util * 0.5) : 0;
    texto(titulo, X, 11, { peso: "titulo", tam: 10, color: acento, cabe: util - w - 5, minimo: 7 });
    texto(derecha, X + util, 11, { tam: 8, color: GRIS, alinear: "right", cabe: w || null });
    raya(13, tenue, 0.25);
    return 14.6;
  }

  // La pestaña del borde: siempre a la misma altura en el mismo departamento.
  const pestana = () => {
    const w = 5, h = 38, x = ancho - 4.2 - w, y = 12 + (alto - h - 30) * area.pestana;
    pdf.setFillColor(...acento).roundedRect(x, y, w, h, 1, 1, "F");
    fijar("semi", 8.6, [255, 255, 255]);
    pdf.text(area.nombre, x + w / 2 - 1.05, y + h / 2 - pdf.getTextWidth(area.nombre) / 2, { angle: -90 });
    if (area.confidencial) candado(x, y + h + 1.6, w);
  };
  // "Confidencial": otra pestaña debajo, solo de contorno y con un candado. No ocupa la hoja.
  const candado = (x, y, w) => {
    fijar("titulo", 8.8, acento);
    const largo = pdf.getTextWidth("Confidencial"), h = largo + 9.4, cx = x + w / 2;
    pdf.setDrawColor(...acento).setLineWidth(0.3).roundedRect(x + 0.15, y, w - 0.3, h, 1, 1, "S");
    pdf.setLineWidth(0.38).roundedRect(cx - 0.72, y + 1.9, 1.44, 2.2, 0.72, 0.72, "S");
    pdf.setFillColor(...acento).roundedRect(cx - 1.2, y + 3.1, 2.4, 1.9, 0.35, 0.35, "F");
    pdf.text("Confidencial", cx - 1.05, y + 6.8, { angle: -90 });
  };

  function pie(nota = "", desde = 1) {
    const total = pdf.getNumberOfPages();
    const linea = [`Aguas de Choluteca, ${area.nombre}. Impreso el ${fechaEmision(ahora)}`, nota].filter(Boolean).join("  ·  ");
    for (let i = desde; i <= total; i += 1) {
      pdf.setPage(i);
      pestana();
      texto(linea, X, alto - 6.4, { tam: 7.8, color: GRIS, cabe: util - 16, minimo: 5.5 });
      texto(`${i - desde + 1} de ${total - desde + 1}`, X + util, alto - 6.4, { tam: 7.8, color: GRIS, alinear: "right" });
    }
  }

  const deFondo = () => {
    const imagen = marca || logo;
    if (!area.marca || !imagen) return;
    const lado = Math.min(114, util * 0.6);
    pdf.saveGraphicsState();
    pdf.setGState(new pdf.GState({ opacity: area.fuerza || 0.06 }));
    pdf.addImage(imagen, "PNG", (ancho - lado) / 2, (alto - lado) / 2 + 8, lado, lado, marca ? "marca" : "logo", "FAST");
    pdf.restoreGraphicsState();
  };

  return { pdf, area, acento, tenue, logo, X, ancho, alto, util, fondo, k, fijar, medir, partir, texto, raya, membrete, cifras, frase, continuacion, pie, marca: deFondo };
}
