// La lista de las personas elegidas (carta): lo básico, el servicio y si está resuelto o no, con
// el logo de fondo como las hojas de Cobranza. Recibe un jsPDF en milímetros: se prueba en Node.
import { nombrePropio, plural } from "../reclamos/reclamosFormato.js";
import { GRIS, TONOS, crearLienzo } from "../impresion/lienzo.js";
import { COLOR, personaDe } from "./serviciosDatos.js";

const ROJO = TONOS.rojo, VERDE = TONOS.verde, PASO = 4.4;
const fecha = (opciones) => new Intl.DateTimeFormat("es-HN", { ...opciones, timeZone: "America/Tegucigalpa" });
const DIA = fecha({ day: "numeric", month: "short", year: "numeric" });

export function crearListaServicios(pdf, { letra, logo = null, marca = null, area, personas, tipos = [], impresoPor = "", ahora = new Date() }) {
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area, ahora });
  const { X, util, fondo, tenue, acento: AZUL } = lienzo;
  const derecha = X + util;
  const xBarrio = X + 74, xServicio = X + 116, xFecha = X + 153;
  const texto = (contenido, x, y, estilo) => lienzo.texto(contenido, x, y, { tam: 9.5, ...estilo });
  const partir = (contenido, w, { peso = "normal", tam = 9.5 } = {}) => lienzo.partir(contenido, w, peso, tam);
  const raya = (y, color = tenue, grosor = 0.2) => lienzo.raya(y, color, grosor);

  const reclamos = personas.flat();
  const resueltos = reclamos.filter((item) => item.estado === "RESUELTO").length, faltan = reclamos.length - resueltos;
  const servicioDe = (item) => tipos.find((tipo) => tipo.codigo === item.tipo)?.corto || item.tipo_etiqueta;
  let y = 0;
  const encabezar = () => {
    lienzo.marca();
    y = pdf.getNumberOfPages() > 1 ? lienzo.continuacion("Reclamos de servicio") : lienzo.membrete(11.2, { titulo: "Reclamos de servicio", detalle: plural(personas.length, "persona", "personas") });
    [["Persona", X], ["Barrio", xBarrio], ["Servicio", xServicio], ["Fecha", xFecha]].forEach(([rotulo, x]) => texto(rotulo, x, y + 5, { peso: "semi", tam: 9.4, color: AZUL }));
    texto("Estado", derecha, y + 5, { peso: "semi", tam: 9.4, color: AZUL, alinear: "right" });
    y += 7;
    raya(y, AZUL, 0.35);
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

  lienzo.pie(impresoPor);
  return pdf;
}
