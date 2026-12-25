// Resumen ligero de una jornada de levantamiento: totales, tipos y el listado por barrio.
import { buildMapReportBriefRows, getMapReportTypeChartRows, MAP_REPORT_SERVICE_LEGEND } from "../../utils/mapReport";
import { defaultMapReportSettings } from "../../constants/formsAndUi";
import { formatMapDiaryLabel } from "../../utils/datesAndBusiness";
import { formatCurrency } from "../../utils/currency";
import { celda, num, plural } from "../impresion/documento";

export function hojaResumenLigero({ datos, cajas, padronNames, sharedKeys, debtRows, fecha, ajustes, tecnicos, conClaves, conDeuda }) {
  const tipos = getMapReportTypeChartRows(datos);
  const mayor = Math.max(1, ...tipos.map(([, total]) => Number(total || 0)));
  const filas = [];
  let barrio = null;
  buildMapReportBriefRows(datos, padronNames).forEach(([n, zona, clave, nombre, tipo, descripcion, servicios]) => {
    if (zona !== barrio) { barrio = zona; filas.push({ grupo: zona }); }
    // La descripción suele empezar con la clave, que ya va en su columna.
    filas.push([n, clave, nombre, tipo, String(descripcion).replace(/^\s*-?\d{2,3}-\d{2,3}-\d{2,3}(?:-\d{2})?\s*[,.;:-]?\s*/, "") || "—", servicios]);
  });
  const deuda = debtRows.reduce((total, fila) => total + fila.total, 0);
  const notas = ajustes.report_notes.trim();
  return {
    titulo: ajustes.title.trim() || defaultMapReportSettings.title,
    detalle: `Resumen ligero · Jornada ${formatMapDiaryLabel(fecha)}${tecnicos && tecnicos !== "--" ? ` · ${tecnicos}` : ""}`,
    archivo: `resumen-ligero-gps-${fecha || ""}`,
    reportType: "field-report-body",
    cifras: [[datos.totalPoints, "Puntos"], [datos.totalZones, "Barrios"], [cajas, "Cajas de registro"], ...(conDeuda ? [[formatCurrency(deuda), "Deuda asociada"]] : [])],
    secciones: [
      tipos.length > 0 && { titulo: "Puntos por tipo", columnas: [{ titulo: "Tipo" }, num("Puntos")], filas: tipos.map(([tipo, total]) => [tipo, celda(total, { barra: total / mayor })]) },
      notas && { titulo: "Observaciones", texto: notas.split("\n") },
      {
        titulo: "Listado por barrio y clave",
        columnas: [{ titulo: "#", alinear: "suave", ancho: 8 }, { titulo: "Clave / abonado" }, { titulo: "Nombre en padrón" }, { titulo: "Tipo" }, { titulo: "Descripción" }, { titulo: "Servicios activos", alinear: "suave" }],
        filas,
        vacio: "No hay puntos guardados en esta jornada."
      },
      conClaves && {
        titulo: "Abonados que comparten clave catastral",
        detalle: `${plural(sharedKeys.length, "clave", "claves")} · ${plural(sharedKeys.reduce((total, fila) => total + fila.total, 0), "abonado", "abonados")}`,
        columnas: [{ titulo: "Clave base", alinear: "mono", fuerte: true }, { titulo: "Abonados" }, { titulo: "Nombres" }, num("Total")],
        filas: sharedKeys.map((fila) => [fila.clave, fila.abonados.join(", "), fila.nombres.join(", ") || "—", fila.total]),
        vacio: "Ninguna clave tiene varios abonados."
      },
      conDeuda && {
        titulo: "Deuda de los abonados del informe",
        columnas: [{ titulo: "Clave", alinear: "mono" }, { titulo: "Abonado", alinear: "mono" }, { titulo: "Nombre" }, num("Deuda")],
        filas: debtRows.map((fila) => [fila.clave, fila.abonado, fila.nombre, formatCurrency(fila.total)]),
        pie: debtRows.length ? ["Total", "", "", formatCurrency(deuda)] : null,
        vacio: "Ningún punto tiene un abonado del padrón."
      }
    ],
    nota: `${MAP_REPORT_SERVICE_LEGEND}.`
  };
}
