// Resumen de operaciones realizadas: la memoria del trabajo del sistema y del campo.
import { EXECUTIVE_REPORT_CREDIT } from "../../constants/workspace";
import { formatSpanishDate } from "../../utils/datesAndBusiness";
import { formatPercent } from "../../utils/timeFormat";
import { celda, num } from "../impresion/documento";

const entero = (n) => Number(n || 0).toLocaleString("en-US");
const fecha = (valor) => (valor ? formatSpanishDate(valor) : "—");
const barras = (titulo, etiqueta, filas, unidad = "Total", tope = 12) => {
  const lista = filas.slice(0, tope), mayor = Math.max(1, ...lista.map((f) => f.total));
  return { titulo, detalle: filas.length > tope ? `Los ${tope} primeros de ${filas.length}` : "", columnas: [{ titulo: etiqueta }, num(unidad)], filas: lista.map((f) => [f.label, celda(entero(f.total), { barra: f.total / mayor, cero: !f.total })]), vacio: "Sin registros" };
};
const textos = (titulo, columnas, filas) => ({ titulo, columnas: columnas.map((t, i) => ({ titulo: t, fuerte: !i })), filas });

export const hojaResumenOperaciones = ({ datos, fichas, enAlerta, puntos, jornadas, eventos, usuarios }) => {
  const parte = (n) => celda(entero(n), { nota: formatPercent(n, fichas) });
  return {
    titulo: "Resumen de operaciones",
    detalle: `${datos.firstDate ? `Del ${fecha(datos.firstDate)} al ${fecha(datos.lastDate)}` : "Sin registros"}`,
    archivo: "resumen-operaciones-realizadas",
    reportType: "resumen-operaciones",
    cifras: [[entero(fichas), "Fichas"], [entero(puntos), "Puntos GPS"], [entero(jornadas), "Jornadas de campo"], [entero(datos.recordZoneRows.length), "Barrios"]],
    secciones: [
      { texto: EXECUTIVE_REPORT_CREDIT },
      { lado: [
        barras("Fichas por estado", "Estado", datos.statusRows, "Fichas"),
        { titulo: "Detalle de las fichas", columnas: [{ titulo: "Concepto" }, num("Fichas")], filas: [["Con fotografía", parte(datos.photoCount)], ["Sin fotografía", parte(datos.pendingPhotoCount)], ["Listas para aviso", parte(datos.printedReadyRecords)], ["Con plazo crítico", parte(enAlerta)], ["Archivadas", entero(datos.archivedEvents)]] }
      ] },
      { lado: [barras("Puntos GPS por tipo", "Tipo", datos.mapTypeRows, "Puntos"), barras("Eventos registrados", "Evento", datos.auditRows, "Eventos", 10)] },
      {
        titulo: "Fichas por barrio", detalle: datos.recordZoneRows.length > 18 ? `Los 18 primeros de ${datos.recordZoneRows.length}` : "", vacio: "Sin barrios registrados",
        columnas: [{ titulo: "Barrio", fuerte: true }, num("Fichas"), num("Clandestinas"), num("Reportadas"), num("Varios padrones"), num("Con foto"), num("En alerta")],
        filas: datos.recordZoneRows.slice(0, 18).map((f) => [f.label, f.total, f.clandestino || 0, f.reportada || 0, f.varios_padrones || 0, f.withPhoto, f.alert].map((v, i) => (i ? celda(entero(v), { cero: !v }) : v)))
      },
      {
        titulo: "Puntos GPS por zona", detalle: datos.gpsZoneDetailRows.length > 14 ? `Las 14 primeras de ${datos.gpsZoneDetailRows.length}` : "", vacio: "Sin zonas registradas",
        columnas: [{ titulo: "Zona", fuerte: true }, num("Puntos"), { titulo: "Tipos" }, num("Precisión"), { titulo: "Primera jornada" }, { titulo: "Última jornada" }],
        filas: datos.gpsZoneDetailRows.slice(0, 14).map((z) => [z.label, entero(z.total), z.typeLabel || "—", z.averageAccuracy === null ? "—" : `± ${z.averageAccuracy} m`, fecha(z.firstDate), fecha(z.lastDate)])
      },
      { titulo: "Jornadas de campo", vacio: "Sin jornadas registradas", columnas: [{ titulo: "Jornada", fuerte: true }, num("Puntos GPS"), num("Zonas"), num("Fichas"), num("Con foto")], filas: datos.fieldJourneyRows.map((j) => [j.label, entero(j.points), entero(j.zones), entero(j.records), entero(j.photos)]) },
      { lado: [
        { titulo: "Por responsable", vacio: "Sin responsables", columnas: [{ titulo: "Nombre", fuerte: true }, num("Fichas"), num("Con foto"), num("En alerta")], filas: datos.fieldResponsibleRows.map((r) => [r.name, entero(r.records), entero(r.withPhoto), entero(r.alert)]) },
        { titulo: "Por mes", vacio: "Sin meses registrados", columnas: [{ titulo: "Mes", fuerte: true }, num("Fichas"), num("Puntos GPS")], filas: datos.monthlyRows.map((m) => [m.label, entero(m.records), entero(m.points)]) }
      ] },
      textos("Trabajo realizado por módulo", ["Módulo", "Alcance", "Evidencia"], datos.modules.map((m) => [m.title, m.detail, m.evidence])),
      textos("Funciones de la aplicación", ["Función", "Qué hace"], datos.applicationFunctions),
      textos("Ahorro de tiempo estimado", ["Proceso", "Antes", "Con la aplicación", "Beneficio"], datos.timeSavingsRows),
      textos("Documentos que produce", ["Documento", "Contenido", "Para qué sirve"], [
        ["Ficha técnica", "Datos catastrales, servicios, fotografía, responsables y estado en los padrones.", "Demuestra el levantamiento y el seguimiento de cada inmueble."],
        ["Aviso", "Documento formal para regularizar un inmueble clandestino.", "Deja constancia de la comunicación al abonado."],
        ["Mapa de campo", "Puntos GPS, precisión, tipo, referencia y jornada.", "Acredita la presencia y el registro en el sitio."],
        ["Reporte de campo", "Puntos agrupados por zona con su detalle técnico.", "Muestra rutas, zonas y avance por jornada."],
        ["Padrón maestro", "Búsqueda por clave, nombre o abonado.", "Respalda la validación contra la base administrativa."],
        ["Bitácora", "Eventos de usuarios, fichas, fotos y padrones.", "Respalda la trazabilidad y el control interno."]
      ]),
      { titulo: "Conclusiones", lista: [
        "El flujo manual de fichas, avisos, búsqueda, fotografía e impresión queda en una sola aplicación.",
        "El módulo GPS demuestra las zonas cubiertas, los puntos levantados y las jornadas de campo.",
        "Los padrones, los reportes y la bitácora permiten sustentar decisiones con datos.",
        `Respaldan este trabajo ${entero(eventos)} eventos en la bitácora y ${entero(usuarios)} usuarios registrados.`
      ] }
    ]
  };
};
