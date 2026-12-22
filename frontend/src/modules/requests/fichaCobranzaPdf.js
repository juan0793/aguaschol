// Formato carta, medidas en milímetros. Compartido por impresión, PDF y WhatsApp.
// El logo grande y tenue en el centro de la hoja; también lo usa la lista de Reclamos de servicio.
export function marcaDeAgua(pdf, logo) {
  if (!logo) return;
  const lado = 160;
  pdf.saveGraphicsState();
  pdf.setGState(new pdf.GState({ opacity: 0.085 }));
  pdf.addImage(logo, "PNG", (pdf.internal.pageSize.getWidth() - lado) / 2, (pdf.internal.pageSize.getHeight() - lado) / 2, lado, lado);
  pdf.restoreGraphicsState();
}

function formatoCarta(pdf, { letra, logo, titulo, fecha }) {
  const azul = "#103754", gris = "#49647B", verde = "#086856";
  const margen = 16, fin = pdf.internal.pageSize.getWidth() - margen;
  const ancho = fin - margen, mitad = margen + ancho / 2;


  function texto(valor, x, y, tam, peso = "normal", color = azul, limite = ancho, align = "left") {
    letra(peso);
    const s = String(valor).replace(/\s+/g, " ").trim();
    pdf.setFontSize(tam);
    const largo = pdf.getTextWidth(s);
    if (largo > limite) pdf.setFontSize(tam * limite / largo);
    pdf.setTextColor(color).text(s, x, y, { align });
  }
  function linea(y, x = margen, hasta = fin) {
    pdf.setDrawColor("#C7D8E6").setLineWidth(0.32).line(x, y, hasta, y);
  }
  function campo([etiqueta, valor], x, y, espacio, tam = 15, color = azul) {
    texto(etiqueta, x, y, 11, "semi", gris, espacio);
    texto(valor, x, y + (tam > 20 ? 13 : 9), tam, "bold", color, espacio);
  }

  if (logo) pdf.addImage(logo, "PNG", margen, 14, 17, 17);
  const inicio = margen + (logo ? 21 : 0);
  texto("Aguas de Choluteca", inicio, 20, 11, "semi", gris);
  texto(titulo, inicio, 29, 20, "bold", azul, 99);
  texto("Fecha de corte", fin, 20, 10, "semi", gris, 60, "right");
  texto(fecha, fin, 28, 12, "bold", azul, 60, "right");
  pdf.setDrawColor("#1465B5").setLineWidth(0.85).line(margen, 37, fin, 37);

  linea(253);
  texto("Control Aguas", margen, 262, 10, "bold");
  texto("Uso interno · No es un comprobante de pago", fin, 262, 10, "normal", gris, 130, "right");
  return { texto, campo, linea, margen, fin, ancho, mitad, azul, verde, gris };
}

export function dibujarFicha(pdf, opciones) {
  const { letra, nombre, identificacion, saldos, cambios } = opciones;
  const barrio = identificacion.length === 1;
  const { texto, campo, linea, margen, fin, ancho, mitad, azul, verde, gris } = formatoCarta(pdf, opciones);
  texto(barrio ? "Barrio" : "Titular registrado", margen, 49, 11, "semi", gris);
  if (opciones.impresion) texto(opciones.impresion, fin, 49, 11, "semi", gris, 75, "right");
  if (opciones.reporte) texto("Reporte #"+opciones.reporte, fin, 49, 11, "semi", gris, 75, "right");
  letra("bold");
  let tam = 20, lineas;
  do {
    pdf.setFontSize(tam);
    lineas = pdf.splitTextToSize(nombre, ancho - 1);
    if (lineas.length <= 3) break;
    tam--;
  } while (tam >= 10);
  lineas.forEach((s, i) => texto(s, margen, 60 + i * 9, tam, "bold"));
  let y = 75 + (lineas.length - 1) * 9;
  if (barrio) {
    campo(["Cuentas desde L 1,000", identificacion[0][1]], margen, y, ancho);
  } else {
    campo(identificacion[0], margen, y, 55);
    campo(identificacion[1], margen + 63, y, ancho - 63);
    campo(identificacion[2], margen, y + 21, ancho);
    y += 21;
  }

  y += 19;
  pdf.setFillColor("#EAF4FF").roundedRect(margen, y, ancho, 60, 4, 4, "F");
  marcaDeAgua(pdf, opciones.logo);
  campo(saldos[2], margen + 9, y + 10, ancho - 18, 28);
  linea(y + 31, margen + 9, fin - 9);
  campo(saldos[0], margen + 9, y + 42, ancho / 2 - 16, 17);
  campo(saldos[1], mitad + 5, y + 42, ancho / 2 - 16, 17);
  y += 76;
  if (opciones.nota) {
    texto("Nota de cobranza", margen, y, 12, "bold");
    letra("normal");
    pdf.setFontSize(10);
    const notas = pdf.splitTextToSize(opciones.nota.replace(/\s+/g, " "), ancho - 1);
    notas.forEach((s,i)=>texto(s, margen, y+7+i*5, 10));
  }
  if (opciones.reporte) texto("Documento de revisión. No autoriza suspensiones.", margen, 248, 10, "normal", gris);
  if (cambios.length) {
    texto("Movimiento entre cortes", margen, y, 15, "bold");
    linea(y + 5);
    campo(cambios[0], margen, y + 15, ancho / 2 - 6, 16);
    campo(cambios[1], mitad + 5, y + 15, ancho / 2 - 6, 16, verde);
    texto("Una reducción del saldo puede deberse a un pago o a un ajuste.", margen, y + 36, 10.5, "normal", gris);
  }
}

export function dibujarResumen(pdf, opciones) {
  const { cifras, detalle, columnas, hojas } = opciones;
  const { texto, margen, ancho, azul, gris, verde } = formatoCarta(pdf, opciones);
  pdf.setFillColor("#EAF4FF").roundedRect(margen, 44, ancho, 27, 4, 4, "F");
  marcaDeAgua(pdf, opciones.logo);
  const espacio = (ancho - 6) / cifras.length;
  cifras.forEach(([nombre, valor], i) => {
    const x = margen + 6 + i * espacio;
    texto(nombre, x, 54, 9.5, "semi", gris, espacio - 5);
    texto(valor, x, 64, 14, "bold", i === cifras.length - 1 ? verde : azul, espacio - 5);
  });
  texto(detalle, margen, 80, 10, "semi", gris);
  hojas.columnas(86, columnas, { margen, fondoLista: 240 });
  texto("Los montos de las listas están redondeados. Una baja del saldo también puede ser un ajuste.", margen, 248, 9, "normal", gris);
}
