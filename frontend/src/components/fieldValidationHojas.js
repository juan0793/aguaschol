// Hojas de Control territorial GPS: los puntos elegidos por barrio y la ficha de un punto.
import { formatCurrency } from "../utils/currency";
import { celda, num, plural } from "../modules/impresion/documento";

const quien = (punto) => punto.created_by_name || punto.created_by_username || "—";
const ESTADOS = { pending: "Pendiente", approved: "Aprobado", needs_correction: "Necesita corrección", corrected: "Corregido" };

export const hojaSeleccionGps = ({ grupos, jornada, resumen, cartera, tipoDe, claveDe, fechaDe }) => ({
  titulo: "Control territorial GPS",
  detalle: jornada || "Todas las jornadas",
  archivo: "control-territorial-gps",
  reportType: "puntos-gps-control",
  orientacion: "landscape",
  cifras: [
    [grupos.reduce((total, grupo) => total + grupo.total, 0), "Puntos"], [resumen.zones, "Barrios"], [resumen.keys, "Claves"],
    ...(cartera ? [[cartera.accountsFound, "Abonados asociados"], [formatCurrency(cartera.total), "Cartera"]] : [])
  ],
  secciones: [{
    columnas: [{ titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Fecha", ancho: 26 }, { titulo: "Tipo" }, { titulo: "Clave", alinear: "mono", fuerte: true }, { titulo: "Referencia" }, { titulo: "Técnico" }],
    filas: grupos.flatMap((grupo) => [
      { grupo: grupo.zone, detalle: plural(grupo.total, "punto", "puntos") },
      ...grupo.items.map((punto, i) => [i + 1, fechaDe(punto), tipoDe(punto.point_type), claveDe(punto) || celda("—", { cero: true }), punto.reference_note || punto.description || "—", quien(punto)])
    ]),
    vacio: "No hay puntos seleccionados."
  }]
});

export const hojaPuntoGps = ({ punto, datos, tipo, barrio, fecha }) => ({
  titulo: "Ficha de punto GPS",
  detalle: `Punto #${punto.id} · ${tipo}`,
  archivo: `punto-gps-${punto.id}`,
  reportType: "puntos-gps-ficha",
  secciones: [
    { titulo: "Identificación", columnas: 2, datos: [["Barrio o zona", barrio], ["Clave o referencia", datos.reference], ["Viviendas", String(datos.housing_units || "—")], ["Estado", ESTADOS[datos.validation_status || "pending"] || datos.validation_status]] },
    datos.description && { titulo: "Descripción técnica", texto: datos.description },
    { titulo: "Ubicación y levantamiento", columnas: 2, datos: [["Latitud", datos.latitude], ["Longitud", datos.longitude], ["Precisión", datos.accuracy_meters ? `± ${datos.accuracy_meters} m` : "—"], ["Técnico", quien(punto)], ["Fecha", fecha]] }
  ]
});
