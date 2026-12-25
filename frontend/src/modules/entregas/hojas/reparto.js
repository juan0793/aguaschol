// Reparto de barrios: la hoja general y una por persona, con su zona en el mapa. El mapa se
// dibuja con las mismas formas de la pantalla (en líneas, no como foto).
import { casilla, celda, num } from "../../impresion/documento";
import { rgb } from "../../impresion/areas";
import { formatNumber } from "../utils/entregasFormatters";
import { COLOR_SIN_ASIGNAR, COLOR_ZONA_EXTRA, barriosDeResponsable, desvioEnFrase, formatoDesvio, tramoDeCarga } from "../utils/repartoUtils";
import { centroDePath, puntosDePath } from "../utils/repartoMapa";

const primerNombre = (nombre = "") => nombre.trim().split(/\s+/)[0] || nombre;
const aclarar = (color, parte) => color.map((n) => Math.round(255 - (255 - n) * parte));

const dibujarMapa = ({ barrios, participantes, colores, totales, mapa }, { alto, resaltado = null }) => (lienzo, y, { x, w }) => {
  const { pdf, texto, fondo, siguiente } = lienzo;
  const escala = Math.min(w / mapa.ancho, alto / mapa.alto), h = mapa.alto * escala;
  if (y + h + 3 > fondo) y = siguiente();
  const x0 = x + (w - mapa.ancho * escala) / 2, y0 = y + 2;
  const enHoja = ([px, py]) => [x0 + px * escala, y0 + py * escala];
  const porCodigo = new Map(barrios.map((barrio) => [barrio.codigo, barrio]));
  const suya = (barrio) => resaltado == null || Number(barrio.responsable_id) === Number(resaltado);
  const relleno = (barrio) => {
    const color = rgb(!barrio.responsable_id ? COLOR_SIN_ASIGNAR : colores?.get(Number(barrio.responsable_id)) || COLOR_ZONA_EXTRA);
    return suya(barrio) ? color : aclarar(color, 0.18);
  };
  const centros = new Map();
  pdf.setDrawColor(255, 255, 255).setLineWidth(0.15);
  mapa.poligonos.forEach(({ codigo, d }) => {
    const barrio = codigo && porCodigo.get(codigo);
    if (codigo && !centros.has(codigo)) centros.set(codigo, centroDePath(d));
    pdf.setFillColor(...(barrio ? relleno(barrio) : [238, 242, 246]));
    puntosDePath(d).forEach((anillo) => {
      const [inicio, ...resto] = anillo.map(enHoja);
      let previo = inicio;
      pdf.lines(resto.map((punto) => { const paso = [punto[0] - previo[0], punto[1] - previo[1]]; previo = punto; return paso; }), ...inicio, [1, 1], "FD", true);
    });
  });
  (mapa.puntos || []).forEach((punto) => {
    if (!centros.has(punto.codigo)) centros.set(punto.codigo, [punto.x, punto.y]);
    const barrio = porCodigo.get(punto.codigo);
    if (barrio?.claves > 0) pdf.setFillColor(...relleno(barrio)).circle(...enHoja([punto.x, punto.y]), Math.max(6, Math.sqrt(barrio.claves) * 0.9) * escala, "FD");
  });
  // El nombre va en el barrio más grande de cada persona, con borde blanco para leerse sobre su color.
  participantes.filter((persona) => resaltado == null || Number(persona.id) === Number(resaltado)).forEach((persona) => {
    const suyos = barrios.filter((barrio) => Number(barrio.responsable_id) === Number(persona.id) && centros.has(barrio.codigo));
    if (!suyos.length) return;
    const [cx, cy] = enHoja(centros.get(suyos.reduce((a, b) => (b.claves > a.claves ? b : a)).codigo));
    [[primerNombre(persona.nombre_completo), 7.6, "bold", 0], [formatNumber(totales.get(Number(persona.id))?.claves || 0), 6.6, "semi", 2.9]].forEach(([contenido, tam, peso, baja]) => {
      [[-0.25, 0], [0.25, 0], [0, -0.25], [0, 0.25]].forEach(([dx, dy]) => texto(contenido, cx + dx, cy + baja + dy, { tam, peso, color: [255, 255, 255], alinear: "center" }));
      texto(contenido, cx, cy + baja, { tam, peso, alinear: "center" });
    });
  });
  return y0 + h + 1;
};

const hojaGeneral = (reparto) => {
  const { barrios, participantes, colores, totales, meta, mapa, sinAsignar } = reparto;
  const pendientes = barrios.filter((barrio) => !barrio.responsable_id && barrio.claves > 0).sort((a, b) => b.claves - a.claves);
  return {
    titulo: "Reparto de barrios por persona",
    detalle: `Meta de ${formatNumber(meta)} claves por persona`,
    archivo: "reparto-de-barrios",
    reportType: "entregas-reparto",
    cifras: [[formatNumber(participantes.length), "Personas"], [formatNumber(barrios.length), "Barrios"], [formatNumber(barrios.reduce((suma, barrio) => suma + barrio.claves, 0)), "Claves en el padrón"], [formatNumber(sinAsignar.barrios), "Barrios sin asignar"]],
    secciones: [
      mapa?.ancho && { titulo: "Zonas de entrega", dibujo: dibujarMapa(reparto, { alto: 125 }) },
      {
        titulo: "Carga por persona",
        columnas: [{ titulo: "Persona", fuerte: true }, num("Barrios"), num("Claves"), num("Frente a la meta"), { titulo: "Estado" }],
        filas: participantes.map((persona) => {
          const total = totales.get(Number(persona.id)) || { claves: 0, barrios: 0 };
          return [celda(persona.nombre_completo, { punto: colores.get(Number(persona.id)) || COLOR_ZONA_EXTRA }), formatNumber(total.barrios), formatNumber(total.claves), formatoDesvio(total.claves, meta), tramoDeCarga(total.claves, meta).etiqueta];
        }),
        pie: sinAsignar.barrios ? ["Sin asignar", formatNumber(sinAsignar.barrios), formatNumber(sinAsignar.claves), "", ""] : null
      }
    ],
    nota: pendientes.length ? `Sin asignar: ${pendientes.slice(0, 12).map((barrio) => `${barrio.nombre} (${formatNumber(barrio.claves)})`).join(", ")}${pendientes.length > 12 ? ` y ${pendientes.length - 12} más` : ""}.` : ""
  };
};

const hojaPersona = (persona, reparto) => {
  const { barrios, totales, meta, mapa } = reparto;
  const total = totales.get(Number(persona.id)) || { claves: 0, barrios: 0 };
  return {
    titulo: "Barrios asignados para entrega",
    detalle: persona.nombre_completo,
    archivo: `reparto-${persona.nombre_completo}`,
    reportType: "entregas-reparto",
    cifras: [[formatNumber(total.barrios), "Barrios"], [formatNumber(total.claves), "Claves en el padrón", meta ? desvioEnFrase(total.claves, meta) : ""], [formatNumber(meta), "Meta por persona"]],
    secciones: [{ lado: [
      {
        titulo: "Orden de entrega", ancho: 1.25,
        columnas: [{ titulo: "Ruta", alinear: "suave", ancho: 10 }, { titulo: "Código", alinear: "mono" }, { titulo: "Barrio", fuerte: true }, num("Claves"), { titulo: "Listo", alinear: "centro", ancho: 11 }],
        filas: barriosDeResponsable(barrios, persona.id).map((barrio, i) => [barrio.orden_ruta || i + 1, barrio.codigo, barrio.nombre, formatNumber(barrio.claves), casilla()]),
        pie: ["", "Total", "", formatNumber(total.claves), ""]
      },
      mapa?.ancho && { titulo: "Su zona", dibujo: dibujarMapa(reparto, { alto: 150, resaltado: persona.id }) }
    ] }]
  };
};

export function hojasReparto({ reparto, responsableId = null }) {
  const personas = reparto.participantes.filter((persona) => (responsableId ? Number(persona.id) === Number(responsableId) : (reparto.totales.get(Number(persona.id))?.barrios || 0) > 0));
  return [...(responsableId ? [] : [hojaGeneral(reparto)]), ...personas.map((persona) => hojaPersona(persona, reparto))];
}
