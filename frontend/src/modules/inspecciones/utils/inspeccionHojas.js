// Orden de inspección y reporte técnico, para la impresión de una y la de varias seleccionadas.
import { celda, plural } from "../../impresion/documento";
import { estadoLabel, formatDate, formatDateTime } from "./inspeccionesFormatters";
import { polishInspectionText } from "./inspectionPrintText";

const PUNTOS = { inicio: ["Inicio", "#0d6efd"], observado: ["Observado", "#7c3aed"], derivacion: ["Derivación", "#dc3545"], cierre: ["Cierre", "#198754"] };
// El mapa se captura de una vista de 900 × 480.
const MAPA = { ancho: 900, alto: 480 };

// Textos corregidos para imprimir, sin tocar el registro original.
export const textosDe = (inspeccion) => ({
  trabajo: polishInspectionText(inspeccion.trabajo_solicitado),
  informacion: polishInspectionText(inspeccion.informacion_encontrada),
  observaciones: polishInspectionText(inspeccion.observaciones),
  seguimiento: polishInspectionText(inspeccion.seguimiento_detalle)
});

const datosDe = (inspeccion) => ({ columnas: 3, datos: [
  ["Clave", inspeccion.clave_catastral], ["Abonado", inspeccion.abonado_nombre_snapshot || "Inspección general"], ["Cuenta", inspeccion.abonado_numero || "No aplica"],
  ["Barrio", inspeccion.barrio_snapshot || "Sin barrio"], ["Motivo", inspeccion.motivo], ["Asignada", formatDate(inspeccion.fecha_asignacion)]
] });
const personal = (inspeccion) => {
  const con = (rol) => (inspeccion.participantes || []).filter((persona) => persona.rol === rol).map((persona) => persona.tecnico_nombre).join(", ");
  return { titulo: "Personal", columnas: 2, datos: [["Responsable", con("RESPONSABLE") || "Sin responsable"], ["Apoyo", con("APOYO") || "Sin apoyo"]] };
};

export const hojaOrden = (inspeccion, { textos = textosDe(inspeccion), conAbonados = true } = {}) => ({
  titulo: "Orden de inspección",
  detalle: `${inspeccion.numero_inspeccion} · ${estadoLabel(inspeccion.estado)}`,
  archivo: `orden-${inspeccion.numero_inspeccion}`,
  reportType: "inspecciones-orden",
  secciones: [
    datosDe(inspeccion),
    { titulo: "Trabajo solicitado", texto: textos.trabajo || "Sin instrucciones." },
    personal(inspeccion),
    conAbonados && inspeccion.abonados_asociados?.length > 1 && {
      titulo: "Cuentas de la clave",
      detalle: plural(inspeccion.abonados_asociados.length, "cuenta", "cuentas"),
      columnas: [{ titulo: "Cuenta", alinear: "mono", ancho: 34 }, { titulo: "Nombre" }],
      filas: inspeccion.abonados_asociados.map((cuenta) => [cuenta.abonado, cuenta.nombre])
    },
    { titulo: "Anotaciones de campo", renglones: 8 }
  ]
});

export const hojaReporte = (inspeccion, gps = [], { textos = textosDe(inspeccion), conMapa = true, mapa = "" } = {}) => ({
  titulo: "Reporte técnico de inspección",
  detalle: `${inspeccion.numero_inspeccion} · ${estadoLabel(inspeccion.estado)}`,
  archivo: `reporte-${inspeccion.numero_inspeccion}`,
  reportType: "inspecciones-reporte",
  secciones: [
    datosDe(inspeccion),
    { titulo: "Trabajo solicitado", texto: textos.trabajo || "Sin instrucciones." },
    { titulo: "Lo que encontró el técnico", texto: textos.informacion || "No se registraron hallazgos." },
    textos.observaciones && { titulo: "Observaciones", texto: textos.observaciones },
    conMapa && gps.length > 0 && mapa && { titulo: "Ubicación", imagen: { src: mapa, ...MAPA, maximo: 58 } },
    conMapa && gps.length > 0 && {
      titulo: mapa ? "" : "Ubicación",
      columnas: [{ titulo: "#", alinear: "suave", ancho: 9 }, { titulo: "Punto", fuerte: true }, { titulo: "Coordenadas", alinear: "mono" }, { titulo: "Precisión", alinear: "num" }, { titulo: "Registro" }],
      filas: gps.map((punto, i) => {
        const [nombre, color] = PUNTOS[punto.tipo_punto] || [punto.tipo_punto || "Punto GPS", "#1576d1"];
        return [
          i + 1, celda(nombre, { punto: color, detalle: punto.descripcion || "" }), `${Number(punto.latitude).toFixed(6)}, ${Number(punto.longitude).toFixed(6)}`,
          punto.accuracy_meters ? `± ${Math.round(punto.accuracy_meters)} m` : "A mano", celda(punto.usuario_nombre || "—", { detalle: formatDateTime(punto.created_at) })
        ];
      })
    },
    { titulo: "Seguimiento", columnas: 3, datos: [
      ["Requiere seguimiento", inspeccion.requiere_seguimiento ? "Sí" : "No"],
      ...(inspeccion.requiere_seguimiento ? [["Detalle", textos.seguimiento || "Sin detalle"], ["Fecha sugerida", inspeccion.seguimiento_fecha_sugerida ? formatDate(inspeccion.seguimiento_fecha_sugerida) : "Sin fecha"]] : [])
    ] },
    { titulo: "Cierre", columnas: 3, datos: [["Estado", estadoLabel(inspeccion.estado)], ["Finalizada por", inspeccion.finalizada_por_nombre || "—"], ["Fecha", inspeccion.fecha_finalizacion ? formatDateTime(inspeccion.fecha_finalizacion) : "—"]] },
    personal(inspeccion)
  ]
});
