import logoAguasCholuteca from "../../../assets/logo-aguas-choluteca.png";
import { formatCurrency } from "../../../utils/formatting";
import { urlToDataUrl } from "../../../utils/imageUtils";
import { saveReportPdf } from "../../../utils/printDocument";
import { nombreArchivo } from "./estadoCuentaDatos";

// PDF del estado de cuenta: el mismo diseño de la hoja impresa (EstadoCuentaImpresion),
// dibujado en carta vertical. Medidas en milímetros.
const AZUL = [20, 101, 217];
const PROFUNDO = [11, 63, 115];
const TINTA = [22, 36, 47];
const SUAVE = [86, 102, 118];
const FILETE = [211, 221, 231];
const FONDO = [242, 247, 253];
const BORDE_SALDO = [207, 224, 243];
const OCRE = [192, 127, 21];
const OCRE_TEXTO = [138, 90, 12];
const VERDE = [15, 122, 99];
const PISTA = [223, 232, 242];

const money = (valor) => formatCurrency(Number(valor) || 0).replace(/ /g, " ");

export const descargarEstadoCuentaPdf = async (datos, compartir = false) => {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), urlToDataUrl(logoAguasCholuteca).catch(() => "")]);
  const pdf = new jsPDF({ orientation: "portrait", unit: "mm", format: "letter" });
  const M = 16;
  const ancho = pdf.internal.pageSize.getWidth();
  const util = ancho - M * 2;
  const derecha = ancho - M;
  const texto = (contenido, x, y, { tam = 9, peso = "normal", color = TINTA, alinear = "left", maximo } = {}) => {
    pdf.setFont("helvetica", peso);
    pdf.setFontSize(tam);
    pdf.setTextColor(...color);
    pdf.text(String(contenido ?? ""), x, y, { align: alinear, maxWidth: maximo });
  };
  const linea = (x1, y1, x2, y2, color = FILETE, grosor = 0.25) => {
    pdf.setDrawColor(...color);
    pdf.setLineWidth(grosor);
    pdf.line(x1, y1, x2, y2);
  };

  if (datos.cuentas) {
    const mitad = pdf.internal.pageSize.getHeight() / 2;
    pdf.setLineDashPattern([2, 1], 0);
    linea(M, mitad, derecha, mitad, SUAVE);
    pdf.setLineDashPattern([], 0);
    datos.cuentas.forEach((cuenta, indice) => {
      const inicio = indice * mitad + 12;
      const pie = (indice + 1) * mitad - 11;
      let y = inicio;
      if (logo) pdf.addImage(logo, "PNG", M, y, 10, 10);
      texto("Aguas de Choluteca, S.A. de C.V.", M + 13, y + 3, { tam: 8, color: SUAVE });
      texto(cuenta.titulo, M + 13, y + 9, { tam: 14, peso: "bold", color: PROFUNDO });
      const meta = { tam: 8, color: SUAVE, alinear: "right" };
      texto("Emitido  " + cuenta.emitido, derecha, y + 3, meta);
      if (cuenta.padron) texto("Padrón  " + cuenta.padron, derecha, y + 8, meta);
      y += 13;
      linea(M, y, derecha, y, PROFUNDO, 0.5);
      y += 7;

      const parrafo = (contenido, tam, peso = "normal", color = TINTA) => {
        pdf.setFont("helvetica", peso).setFontSize(tam);
        for (const parte of pdf.splitTextToSize(contenido, util)) {
          texto(parte, M, y, { tam, peso, color });
          y += tam * 0.45;
        }
      };
      if (!cuenta.soloMunicipal) {
        parrafo(cuenta.nombre, 12, "bold");
        parrafo(["Abonado " + cuenta.abonado, "Clave " + cuenta.clave, cuenta.barrio].join("    ·    "), 9);
        y += 2;
        pdf.setFillColor(...FONDO);
        pdf.roundedRect(M, y, util, 25, 2, 2, "F");
        texto(cuenta.rotuloSaldo, M + 5, y + 6, { tam: 8, color: SUAVE });
        texto(money(Math.abs(cuenta.total)), M + 5, y + 15, { tam: 18, peso: "bold", color: cuenta.estado === "a-favor" ? VERDE : PROFUNDO });
        texto(cuenta.notaSaldo, M + 5, y + 21, { tam: 8, color: SUAVE });
        const x = M + util / 2;
        const anchoBarra = derecha - x - 5;
        if (cuenta.estado === "deuda") {
          const capital = anchoBarra * cuenta.parteCapital / 100;
          pdf.setFillColor(...AZUL);
          pdf.rect(x, y + 5, capital, 2, "F");
          pdf.setFillColor(...OCRE);
          pdf.rect(x + capital, y + 5, anchoBarra - capital, 2, "F");
        }
        for (const [etiqueta, valor, dy, color] of [["Capital", cuenta.capital, 13, PROFUNDO], ["Intereses", cuenta.intereses, 20, OCRE_TEXTO]]) {
          texto(etiqueta, x, y + dy, { color });
          texto(money(valor), derecha - 5, y + dy, { peso: "bold", alinear: "right", color });
        }
        y += 31;
        const activos = cuenta.servicios.filter(s => s.activo).map(s => s.etiqueta);
        parrafo("Servicios activos    " + (activos.join("   ·   ") || "Ninguno"), 8.5, "bold", PROFUNDO);
        y += 1;
        linea(M, y, derecha, y);
        y += 6;
      }
      const { fecha, nota, filas } = cuenta.municipio;
      texto(fecha, derecha, y, meta);
      parrafo("Alcaldía Municipal", 10, "bold", VERDE);
      if (nota) parrafo(nota, 8, "normal", SUAVE);
      for (const [nombre, ...detalle] of filas) {
        parrafo(nombre, 9, "bold");
        parrafo(detalle.join("    ·    "), 8.5);
      }
      if (y > pie) throw new Error("El detalle supera media hoja. Usá Imprimir ambas o descargá las fichas individuales.");
      linea(M, pie - 3, derecha, pie - 3);
      texto("Información confidencial. Uso interno de Aguas de Choluteca.", M, pie + 1, { tam: 7, color: SUAVE });
      texto("ID " + datos.reportId, derecha, pie + 1, { ...meta, tam: 7 });
    });
    return saveReportPdf(pdf, "consulta-doble", { reportId: datos.reportId, title: datos.titulo + " · " + datos.nombre, reportType: "estado-cuenta-abonado" });
  }

  // Cabecera: logo, empresa y título; a la derecha emisión y padrón.
  let y = 16;
  if (logo) pdf.addImage(logo, "PNG", M, y - 1, 13, 13);
  texto("Aguas de Choluteca, S.A. de C.V.", M + 17, y + 3, { tam: 8, peso: "bold", color: SUAVE });
  texto(datos.titulo || "Estado de cuenta", M + 17, y + 10, { tam: 17, peso: "bold", color: PROFUNDO });
  texto(`Emitido  ${datos.emitido || "--"}`, derecha, y + 3, { tam: 8, color: SUAVE, alinear: "right" });
  if (datos.padron) texto(`Padrón  ${datos.padron}`, derecha, y + 7.5, { tam: 8, color: SUAVE, alinear: "right" });
  y += 16;
  linea(M, y, derecha, y, PROFUNDO, 0.6);

  if (!datos.soloMunicipal) {
    // Abonado y sus datos en tres columnas con filetes.
    y += 9;
    texto("Abonado", M, y, { tam: 7.5, peso: "bold", color: SUAVE });
    y += 6.5;
    texto(datos.nombre, M, y, { tam: 14, peso: "bold", maximo: util });
    y += 6 + (pdf.splitTextToSize(datos.nombre,util).length-1)*5.8;
    linea(M, y, derecha, y);
    const columnas = [["Número de abonado", datos.abonado, 0.26], ["Clave catastral", datos.clave, 0.32], ["Barrio o colonia", datos.barrio, 0.42]];
    pdf.setFont("helvetica","bold").setFontSize(9.5);
    const altoDatos = 13+4*Math.max(...columnas.map(([,valor,parte])=>pdf.splitTextToSize(String(valor),util*parte-6).length-1));
    let x = M;
    columnas.forEach(([rotulo, valor, parte], indice) => {
      const anchoCol = util * parte;
      if (indice) linea(x, y, x, y + altoDatos);
      const dentro = indice ? x + 4 : x;
      texto(rotulo, dentro, y + 5, { tam: 7.5, peso: "bold", color: SUAVE });
      texto(valor, dentro, y + 10.5, { tam: 9.5, peso: "bold", maximo: anchoCol - 6 });
      x += anchoCol;
    });
    y += altoDatos;
    linea(M, y, derecha, y);

    // Saldo: recuadro azul muy claro; la cifra grande a la izquierda, el desglose a la derecha.
    y += 8;
    const altoSaldo = 40;
    pdf.setFillColor(...FONDO);
    pdf.setDrawColor(...BORDE_SALDO);
    pdf.setLineWidth(0.3);
    pdf.roundedRect(M, y, util, altoSaldo, 2, 2, "FD");
    const aFavor = datos.estado === "a-favor";
    const totalVisible = money(aFavor ? Math.abs(datos.total) : datos.total);
    texto(datos.rotuloSaldo, M + 7, y + 10, { tam: 8, peso: "bold", color: SUAVE });
    texto(totalVisible, M + 7, y + 22, { tam: 23, peso: "bold", color: aFavor ? VERDE : datos.estado === "al-dia" ? SUAVE : PROFUNDO });
    texto(datos.notaSaldo, M + 7, y + 30, { tam: 8, color: SUAVE, maximo: util * 0.42 });

    const px = M + util * 0.5;
    const pAncho = util * 0.5 - 7;
    let py = y + 8;
    if (datos.estado === "deuda") {
      pdf.setFillColor(...PISTA);
      pdf.roundedRect(px, py, pAncho, 3, 1.5, 1.5, "F");
      const capitalAncho = (pAncho * datos.parteCapital) / 100;
      if (capitalAncho > 0) { pdf.setFillColor(...AZUL); pdf.rect(px, py, capitalAncho, 3, "F"); }
      if (datos.parteIntereses > 0) { pdf.setFillColor(...OCRE); pdf.rect(px + capitalAncho, py, pAncho - capitalAncho, 3, "F"); }
      py += 9;
    } else {
      py += 4;
    }
    const filaParte = (rotulo, valor, pct, colorCuadro, colorValor) => {
      if (colorCuadro) { pdf.setFillColor(...colorCuadro); pdf.rect(px, py - 2.6, 2.6, 2.6, "F"); }
      texto(rotulo, px + (colorCuadro ? 4.5 : 0), py, { tam: 9 });
      texto(valor, px + pAncho - 12, py, { tam: 9.5, peso: "bold", color: colorValor, alinear: "right" });
      if (pct) texto(pct, px + pAncho, py, { tam: 8, color: SUAVE, alinear: "right" });
      py += 6;
    };
    const deuda = datos.estado === "deuda";
    filaParte("Capital", money(datos.capital), deuda ? `${datos.parteCapital} %` : "", AZUL, TINTA);
    filaParte("Intereses", money(datos.intereses), deuda ? `${datos.parteIntereses} %` : "", OCRE, OCRE_TEXTO);
    linea(px, py - 3.5, px + pAncho, py - 3.5, BORDE_SALDO);
    py += 1;
    texto(aFavor ? "Saldo a favor" : "Saldo total", px, py, { tam: 9.5, peso: "bold", color: PROFUNDO });
    texto(totalVisible, px + pAncho - 12, py, { tam: 10, peso: "bold", color: PROFUNDO, alinear: "right" });
    y += altoSaldo + 11;

    // Servicios: cinco casillas iguales; la activa en azul muy claro.
    texto("Servicios del inmueble", M, y, { tam: 9.5, peso: "bold", color: PROFUNDO });
    y += 4;
    const hueco = 2;
    const casilla = (util - hueco * 4) / 5;
    datos.servicios.forEach((servicio, indice) => {
      const cx = M + indice * (casilla + hueco);
      pdf.setLineWidth(0.25);
      if (servicio.activo) { pdf.setFillColor(...FONDO); pdf.setDrawColor(185, 209, 239); pdf.roundedRect(cx, y, casilla, 17, 1.5, 1.5, "FD"); }
      else { pdf.setDrawColor(...FILETE); pdf.roundedRect(cx, y, casilla, 17, 1.5, 1.5, "S"); }
      texto(servicio.etiqueta, cx + 3, y + 5.5, { tam: 7.5, peso: "bold", maximo: casilla - 5 });
      texto(servicio.activo ? "Activo" : "No tiene", cx + 3, y + 14, { tam: 7.5, peso: "bold", color: servicio.activo ? PROFUNDO : SUAVE });
    });
    y += 17;
  }

  if (datos.municipio) {
    const {fecha,nota,filas} = datos.municipio;
    const encabezado = () => {
      y += 8;
      linea(M,y,derecha,y);
      y += 7;
      texto("Alcaldía Municipal",M,y,{tam:11,peso:"bold",color:VERDE});
      texto(fecha,derecha,y,{tam:8,alinear:"right",color:SUAVE});
      y += 6;
    };
    encabezado();
    if (nota) { texto(nota,M,y,{tam:9,color:SUAVE}); y += 6; }
    for (const fila of filas) {
      const lineas = fila.flatMap((contenido,i)=>{
        const estilo = {tam:i?9:10,peso:i?"normal":"bold"};
        pdf.setFont("helvetica",estilo.peso).setFontSize(estilo.tam);
        return pdf.splitTextToSize(contenido.replace(/\u00a0/g," "),util).map(t=>[t,estilo]);
      });
      if(y+lineas.length*5>250) { pdf.addPage(); y=10; encabezado(); }
      for (const [contenido,estilo] of lineas) { texto(contenido,M,y,estilo); y+=5; }
      y+=2;
    }
  }
  if (!datos.municipio) {
    if (y>226) { pdf.addPage(); y=16; }
    y+=26;

    // Firmas.
    const mitad = (util - 14) / 2;
    linea(M, y, M + mitad, y, TINTA, 0.3);
    linea(derecha - mitad, y, derecha, y, TINTA, 0.3);
    texto("Atendido por (nombre y firma)", M, y + 4.5, { tam: 8, color: SUAVE });
    texto("Recibido por el abonado", derecha - mitad, y + 4.5, { tam: 8, color: SUAVE });
  }

  // Pie al final de cada hoja; con más de una, también "Página X de Y".
  const pieY = pdf.internal.pageSize.getHeight() - 14;
  const hojas = pdf.getNumberOfPages();
  for (let hoja = 1; hoja <= hojas; hoja++) {
    pdf.setPage(hoja);
    linea(M, pieY - 4, derecha, pieY - 4);
    texto("Información confidencial.", M, pieY, { tam: 7, peso: "bold" });
    texto("Uso interno de Aguas de Choluteca; montos según el padrón maestro.", M + 31, pieY, { tam: 7, color: SUAVE });
    const derechaPie = [hojas > 1 && `Página ${hoja} de ${hojas}`, datos.reportId && `ID ${datos.reportId}`].filter(Boolean).join("  ·  ");
    if (derechaPie) texto(derechaPie, derecha, pieY, { tam: 7, color: SUAVE, alinear: "right" });
  }

  const nombre = datos.soloMunicipal ? "consulta-catastral-"+datos.clave : nombreArchivo(datos);
  if (compartir && navigator.share && navigator.canShare) {
    const files = [new File([pdf.output("blob")],nombre+".pdf",{type:"application/pdf"})];
    if (navigator.canShare({files})) {
      try { await navigator.share({files}); return; }
      catch (e) { if(e.name==="AbortError") return; }
    }
  }
  const id = saveReportPdf(pdf,nombre,{reportId:datos.reportId,title:(datos.titulo || "Estado de cuenta")+" · "+datos.nombre,reportType:"estado-cuenta-abonado"});
  return compartir ? "adjuntar" : id;
};
