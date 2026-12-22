// La lista de las personas elegidas (carta): lo básico, el servicio y si está resuelto o no, con
// el logo de fondo como las hojas de Cobranza. Recibe un jsPDF en milímetros: se prueba en Node.
import { nombrePropio, plural } from "../reclamos/reclamosFormato.js";
import { marcaDeAgua } from "../requests/fichaCobranzaPdf.js";
import { COLOR, personaDe } from "./serviciosDatos.js";

const TINTA = "#12232f", GRIS = "#49647b", LINEA = "#c7d8e6", AZUL = "#103754", ROJO = "#a32a1d", VERDE = "#086856";
const X = 16, PASO = 4.4;
const fecha = (opciones) => new Intl.DateTimeFormat("es-HN", { ...opciones, timeZone: "America/Tegucigalpa" });
const DIA = fecha({ day: "numeric", month: "short", year: "numeric" });
const LARGA = fecha({ day: "numeric", month: "long", year: "numeric" });
const limpio = (texto) => String(texto ?? "").replace(/[\u00a0\u202f\u2009]/g, " ");

export function crearListaServicios(pdf, { letra, logo = null, personas, tipos = [], impresoPor = "", ahora = new Date() }) {
  const alto = pdf.internal.pageSize.getHeight();
  const util = pdf.internal.pageSize.getWidth() - X * 2, derecha = X + util, fondo = alto - 20;
  const xBarrio = X + 71, xServicio = X + 111, xFecha = X + 146;
  const fijar = (peso, tam, color = TINTA) => { letra(peso); pdf.setFontSize(tam).setTextColor(color); };
  const texto = (contenido, x, y, { peso = "normal", tam = 9.5, color = TINTA, alinear = "left" } = {}) => { fijar(peso, tam, color); pdf.text(limpio(contenido), x, y, { align: alinear }); };
  const partir = (contenido, w, { peso = "normal", tam = 9.5 } = {}) => { fijar(peso, tam); return pdf.splitTextToSize(limpio(contenido), w); };
  const raya = (y, color = LINEA, grosor = 0.25) => pdf.setDrawColor(color).setLineWidth(grosor).line(X, y, derecha, y);

  const reclamos = personas.flat();
  const resueltos = reclamos.filter((item) => item.estado === "RESUELTO").length, faltan = reclamos.length - resueltos;
  const servicioDe = (item) => tipos.find((tipo) => tipo.codigo === item.tipo)?.corto || item.tipo_etiqueta;
  let y = 0;
  const encabezar = () => {
    marcaDeAgua(pdf, logo);
    if (logo) pdf.addImage(logo, "PNG", X, 12, 17, 17);
    const xt = X + (logo ? 21 : 0);
    texto("Aguas de Choluteca", xt, 18, { peso: "semi", tam: 11, color: GRIS });
    texto("Reclamos de servicio", xt, 26.5, { peso: "bold", tam: 19, color: AZUL });
    texto(LARGA.format(ahora), derecha, 18, { peso: "semi", tam: 10, color: GRIS, alinear: "right" });
    texto(plural(personas.length, "persona", "personas"), derecha, 26.5, { peso: "bold", tam: 12, color: AZUL, alinear: "right" });
    raya(33, "#1465b5", 0.85);
    [["Persona", X], ["Barrio", xBarrio], ["Servicio", xServicio], ["Fecha", xFecha]].forEach(([rotulo, x]) => texto(rotulo, x, 40, { peso: "semi", tam: 9, color: GRIS }));
    texto("Estado", derecha, 40, { peso: "semi", tam: 9, color: GRIS, alinear: "right" });
    raya(42.5, AZUL, 0.35);
    y = 42.5;
  };

  encabezar();
  personas.forEach((items) => {
    const [primero] = items;
    const nombre = partir(nombrePropio(personaDe(primero)), 68, { peso: "bold", tam: 10.5 });
    const datos = partir([primero.numero_abonado && `Ab. ${primero.numero_abonado}`, primero.clave_catastral, primero.telefono && `Tel. ${primero.telefono}`].filter(Boolean).join(" · "), 68, { tam: 8.5 }).filter(Boolean);
    const barrio = partir(primero.barrio_nombre || "Sin barrio", 37);
    const servicios = items.map((item) => partir(servicioDe(item), 30, { peso: "semi" }));
    const h = Math.max(nombre.length + datos.length, barrio.length, servicios.reduce((suma, lineas) => suma + lineas.length + 0.35, -0.35)) * PASO + 4.6;
    if (y + h > fondo) { pdf.addPage(); encabezar(); }
    const base = y + 5.4;
    nombre.forEach((linea, n) => texto(linea, X, base + n * PASO, { peso: "bold", tam: 10.5 }));
    datos.forEach((linea, n) => texto(linea, X, base + (nombre.length + n) * PASO, { tam: 8.5, color: GRIS }));
    barrio.forEach((linea, n) => texto(linea, xBarrio, base + n * PASO));
    let ys = base;
    items.forEach((item, indice) => {
      const listo = item.estado === "RESUELTO";
      pdf.setFillColor(COLOR[item.tipo] || GRIS).circle(xServicio + 1, ys - 1.2, 1, "F");
      servicios[indice].forEach((linea, n) => texto(linea, xServicio + 3.6, ys + n * PASO, { peso: "semi" }));
      texto(DIA.format(new Date(item.created_at)), xFecha, ys, { tam: 9 });
      texto(listo ? "Resuelto" : "No resuelto", derecha, ys, { peso: "bold", color: listo ? VERDE : ROJO, alinear: "right" });
      ys += (servicios[indice].length + 0.35) * PASO;
    });
    y += h; raya(y);
  });
  if (y + 9 > fondo) { pdf.addPage(); encabezar(); }
  texto([faltan && `${faltan} sin resolver`, resueltos && plural(resueltos, "resuelto", "resueltos")].filter(Boolean).join(" · "), derecha, y + 6.5, { peso: "bold", tam: 10.5, color: AZUL, alinear: "right" });

  const paginas = pdf.getNumberOfPages();
  for (let pagina = 1; pagina <= paginas; pagina += 1) {
    pdf.setPage(pagina);
    raya(alto - 16);
    texto(`Control Aguas${impresoPor ? ` · Impreso por ${impresoPor}` : ""}`, X, alto - 11, { tam: 8, color: GRIS });
    if (paginas > 1) texto(`${pagina} de ${paginas}`, derecha, alto - 11, { tam: 8, color: GRIS, alinear: "right" });
  }
  return pdf;
}
