// La hoja de un reclamo de servicio (carta): quién, qué problema, cómo ha ido y, si sigue
// pendiente, dónde escribir lo que se hizo. Recibe un jsPDF en milímetros: se prueba en Node.
import { nombrePropio, plural, textoLegible } from "../reclamos/reclamosFormato.js";
import { COLOR, DIAS_LARGO, diasEntre, numerosDe, pasosDe, personaDe, tardo, textoDias } from "./serviciosDatos.js";

const TINTA = "#12232f", GRIS = "#4b5d6c", LINEA = "#d6dfe7", AZUL = "#0b3f73", ROJO = "#a32a1d", VERDE = "#11735f", OCRE = "#8a5206";
const X = 18;
const FECHA = new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Tegucigalpa" });
const FECHA_CORTA = new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "short", year: "numeric", timeZone: "America/Tegucigalpa" });
const HORA = new Intl.DateTimeFormat("es-HN", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: "America/Tegucigalpa" });
const fechaDe = (iso) => FECHA.format(new Date(iso));
const horaDe = (iso) => HORA.format(new Date(iso));
const limpio = (texto) => String(texto ?? "").replace(/[\u00a0\u202f\u2009]/g, " ");

export function crearFichaServicio(pdf, { letra, logo = null, items, impresoPor = "", ahora = new Date() }) {
  const ancho = pdf.internal.pageSize.getWidth(), alto = pdf.internal.pageSize.getHeight();
  const util = ancho - X * 2, derecha = X + util, fondo = alto - 18;
  const hoy = ahora.toISOString();
  const [primero] = items;
  const pendiente = primero.estado !== "RESUELTO";
  const numeros = numerosDe(items);
  const fijar = (peso, tam, color = TINTA) => { letra(peso); pdf.setFontSize(tam).setTextColor(color); };
  const texto = (contenido, x, y, { peso = "normal", tam = 10, color = TINTA, alinear = "left" } = {}) => { fijar(peso, tam, color); pdf.text(limpio(contenido), x, y, { align: alinear }); };
  const partir = (contenido, w, { peso = "normal", tam = 10 } = {}) => { fijar(peso, tam); return pdf.splitTextToSize(limpio(contenido), w); };
  const raya = (y, x = X, hasta = derecha, color = LINEA, grosor = 0.25) => pdf.setDrawColor(color).setLineWidth(grosor).line(x, y, hasta, y);
  let y = 0;
  const cabe = (h) => {
    if (y + h <= fondo) return;
    pdf.addPage();
    texto(`Reclamo de servicio ${numeros}`, X, 16, { peso: "semi", tam: 9 });
    texto(partir(nombrePropio(personaDe(primero)), util - 75, { tam: 9 })[0], derecha, 16, { tam: 9, color: GRIS, alinear: "right" });
    raya(19); y = 28;
  };
  const altoDe = (item) => 34 + (item.detalle ? 10 + partir(textoLegible(item.detalle), util, { tam: 11 }).length * 5 : 0)
    + (item.nota ? 10 + partir(item.nota, util, { tam: 11 }).length * 5 : 0) + (item.estado !== "RESUELTO" ? 26 : 0);

  if (logo) pdf.addImage(logo, "PNG", X, 14, 14, 14, "logo", "FAST");
  const xt = X + (logo ? 18 : 0);
  texto("Aguas de Choluteca", xt, 18.5, { tam: 9, color: GRIS });
  texto("Reclamo de servicio", xt, 26, { peso: "bold", tam: 18, color: AZUL });
  texto(numeros, derecha, 26, { peso: "bold", tam: 13, alinear: "right" });
  raya(32, X, derecha, AZUL, 0.6);

  // La persona y cómo está su reclamo.
  const dias = Math.max(...items.map((item) => diasEntre(item.created_at, hoy)));
  const estado = pendiente ? dias ? `Sin resolver, ${textoDias(dias)}` : "Sin resolver, de hoy" : `Resuelto. ${tardo(primero)}`;
  const nombre = partir(nombrePropio(personaDe(primero)), util - 58, { peso: "bold", tam: 16 });
  nombre.forEach((linea, n) => texto(linea, X, 43 + n * 6.6, { peso: "bold", tam: 16 }));
  texto(estado, derecha, 43, { peso: "bold", tam: 11, color: pendiente ? dias > DIAS_LARGO ? ROJO : TINTA : VERDE, alinear: "right" });
  y = 43 + (nombre.length - 1) * 6.6 + 6;
  partir(primero.barrio_nombre || "Sin barrio", util, { tam: 11.5 }).forEach((linea) => { texto(linea, X, y, { tam: 11.5 }); y += 5; });
  y += 5;
  [["Abonado", primero.numero_abonado], ["Clave catastral", primero.clave_catastral], ["Teléfono", primero.telefono], ["Fecha del reclamo", FECHA_CORTA.format(new Date(primero.created_at))], ["Lo anotó", primero.created_by_nombre]].forEach(([rotulo, valor], n) => {
    const columnas = [0, 27, 67, 97, 134, util], x = X + columnas[n];
    texto(rotulo, x, y, { tam: 8.5, color: GRIS });
    partir(valor || "—", columnas[n + 1] - columnas[n] - 3, { peso: "semi", tam: 11 }).slice(0, 2).forEach((linea, i) => texto(linea, x, y + 5.4 + i * 4.8, { peso: "semi", tam: 11 }));
  });
  y += 14;

  items.forEach((item, indice) => {
    const parrafo = (rotulo, contenido) => {
      const lineas = partir(contenido, util, { tam: 11 });
      cabe(6 + lineas.length * 5);
      texto(rotulo, X, y, { tam: 8.5, color: GRIS }); y += 5.4;
      lineas.forEach((linea) => { cabe(5); texto(linea, X, y, { tam: 11 }); y += 5; });
      y += 4;
    };
    // El problema entero en la misma hoja. Tras los renglones para escribir no va otra raya.
    cabe(altoDe(item));
    if (indice && pendiente) y += 8; else { raya(y); y += 9; }
    pdf.setFillColor(COLOR[item.tipo] || GRIS).circle(X + 1.9, y - 1.6, 1.9, "F");
    texto(item.tipo_etiqueta, X + 6.5, y, { peso: "bold", tam: 14 });
    if (item.llamadas > 1) texto(`Llamó ${plural(item.llamadas, "vez", "veces")}`, derecha, y, { peso: "semi", tam: 10, color: OCRE, alinear: "right" });
    y += 9;

    // El recorrido: anotado, en atención y resuelto, con un punto por paso.
    const pasos = pasosDe(item), paso = util / 3;
    pasos.forEach(({ rotulo, cuando }, n) => {
      const x = X + n * paso;
      if (n < pasos.length - 1) pdf.setDrawColor(cuando && pasos[n + 1].cuando ? AZUL : LINEA).setLineWidth(0.6).line(x + 1.6, y, x + paso, y);
      if (cuando) pdf.setFillColor(rotulo === "Resuelto" ? VERDE : AZUL).circle(x + 1.6, y, 1.6, "F");
      else pdf.setDrawColor(GRIS).setLineWidth(0.4).setFillColor("#ffffff").circle(x + 1.6, y, 1.6, "FD");
      texto(rotulo, x, y + 6.6, { peso: "semi", tam: 10.5, color: cuando ? TINTA : GRIS });
      if (cuando) { texto(fechaDe(cuando), x, y + 11.2, { tam: 9, color: GRIS }); texto(horaDe(cuando), x, y + 15.2, { tam: 9, color: GRIS }); }
      // Arriba va quien anotó el primero; si este lo anotó otra persona, se dice aquí.
      if (!n && item.created_by_nombre !== primero.created_by_nombre) texto(`por ${item.created_by_nombre || "la oficina"}`, x + 17, y + 6.6, { tam: 9, color: GRIS });
    });
    y += 24;
    if (item.detalle) parrafo("Lo que contó", textoLegible(item.detalle));
    if (item.nota) parrafo("Qué se hizo", item.nota);
    if (pendiente) {
      cabe(24);
      texto("Qué se hizo", X, y, { tam: 8.5, color: GRIS });
      raya(y + 9, X, derecha, "#aebcc8"); raya(y + 18, X, derecha, "#aebcc8"); y += 24;
    }
  });

  const paginas = pdf.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    pdf.setPage(pagina);
    texto(`Impreso el ${fechaDe(hoy)}, ${horaDe(hoy)}${impresoPor ? ` por ${impresoPor}` : ""}`, X, alto - 10, { tam: 7.5, color: GRIS });
    if (paginas > 1) texto(`${pagina} de ${paginas}`, derecha, alto - 10, { tam: 7.5, color: GRIS, alinear: "right" });
  }
  return pdf;
}
