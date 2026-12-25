import { celda, plural } from "../modules/impresion/documento.js";

export const hojaCodigosBarrio = ({ barrios = [], activos = 0, inactivos = 0, busqueda = "" }) => ({
  titulo: "Códigos de barrios",
  detalle: "El primer bloque de la clave catastral",
  filtro: [["Búsqueda", busqueda.trim()]],
  archivo: "codigos-de-barrios",
  reportType: "codigos-barrios",
  cifras: [[activos, "Activos"], [inactivos, "Inactivos"], [barrios.length, "En la lista"]],
  secciones: [{
    columnas: [{ titulo: "Código", alinear: "mono", fuerte: true, ancho: 20 }, { titulo: "Barrio o colonia" }, { titulo: "Estado", ancho: 28 }],
    filas: barrios.map((barrio) => [barrio.codigo, barrio.barrio, celda(barrio.activo === false ? "Inactivo" : "Activo", { cero: barrio.activo === false })]),
    pie: ["Total", plural(barrios.length, "código", "códigos"), ""],
    vacio: "No hay códigos con esa búsqueda."
  }]
});
