// La constancia en carta, con la misma forma de la hoja de Word. Recibe un jsPDF en milímetros.
import { FIRMA, MEMBRETE, parrafosDe } from "./constanciaTexto.js";

const X = 32, RENGLON = 9.4, CUERPO = 12;

export function crearConstanciaPdf(pdf, { datos, logo = null, firma = FIRMA }) {
  const ancho = pdf.internal.pageSize.getWidth(), centro = ancho / 2, util = ancho - X * 2;
  const letra = (negrita, tam) => pdf.setFont("times", negrita ? "bold" : "normal").setFontSize(tam);
  // Letra por letra: jsPDF mide con ajuste entre pares ("TA") pero dibuja sin él.
  const medir = (texto) => [...texto].reduce((suma, signo) => suma + pdf.getTextWidth(signo), 0);
  const centrado = (texto, y, negrita, tam) => { letra(negrita, tam); pdf.text(texto, centro, y, { align: "center" }); };
  pdf.setTextColor("#1f2328");

  // El logo trae un cuadro casi blanco alrededor del sello: se recorta en círculo.
  if (logo) {
    pdf.saveGraphicsState();
    pdf.circle(24, 19.5, 9.25, null).clip().discardPath();
    pdf.addImage(logo, "PNG", 11.5, 7.5, 25, 25, "logo", "FAST");
    pdf.restoreGraphicsState();
  }
  letra(true, 21); pdf.text(MEMBRETE.empresa, centro + 8, 18, { align: "center" });
  letra(true, 10); MEMBRETE.lineas.forEach((linea, i) => pdf.text(linea, centro + 8, 24 + i * 4.4, { align: "center" }));

  centrado("CONSTANCIA", 66, true, 13);

  let y = 80;
  for (const parrafo of parrafosDe(datos)) {
    const palabras = parrafo.flatMap(({ t, b }) => t.split(" ").filter(Boolean).map((palabra) => {
      letra(b, CUERPO);
      return { palabra, b, w: medir(palabra) };
    }));
    letra(false, CUERPO);
    const espacio = pdf.getTextWidth(" ");
    const lineas = [[]];
    let usado = 0;
    for (const item of palabras) {
      if (usado && usado + espacio + item.w > util) { lineas.push([]); usado = 0; }
      usado += (usado ? espacio : 0) + item.w;
      lineas.at(-1).push(item);
    }
    lineas.forEach((linea, n) => {
      const libre = util - linea.reduce((suma, item) => suma + item.w, 0);
      const hueco = n === lineas.length - 1 || linea.length < 2 ? espacio : libre / (linea.length - 1);
      let x = X;
      for (const { palabra, b, w } of linea) { letra(b, CUERPO); pdf.text(palabra, x, y); x += w + hueco; }
      y += RENGLON;
    });
    y += 3.4;
  }

  const raya = Math.max(y + 24, 190);
  pdf.setDrawColor("#1f2328").setLineWidth(0.3).line(centro - 24, raya, centro + 24, raya);
  centrado(firma.nombre, raya + 10, false, 12);
  centrado(firma.cargo, raya + 19, true, 12);
  return pdf;
}
