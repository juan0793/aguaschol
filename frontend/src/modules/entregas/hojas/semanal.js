// Reporte semanal: la misma descripción sirve para la vista previa, la impresión y el PDF.
import { celda, num, plural } from "../../impresion/documento";
import { estadoReporteLabel, formatDate, formatDayLabel, formatNumber, formatPercent, tipoDocumentoLabel } from "../utils/entregasFormatters";
import { construirResumenEjecutivo } from "./semanalResumen.js";

const UMBRAL = 85;
const efectividad = (fila) => (fila.asignadas ? celda(formatPercent(fila.efectividad), { barra: Number(fila.efectividad) / 100, tono: fila.efectividad < UMBRAL ? "ocre" : "" }) : celda("—", { cero: true }));
const cuentas = (fila, ...campos) => campos.map((campo) => celda(formatNumber(fila[campo]), { cero: !Number(fila[campo]) }));
const suma = (filas, campo) => formatNumber(filas.reduce((total, fila) => total + (Number(fila[campo]) || 0), 0));
const TONO = { danger: "rojo", warning: "ocre" };

const tendencia = (comparativo, clave) => {
  if (!comparativo?.con_datos) return "";
  const dato = comparativo.indicadores?.find((item) => item.clave === clave);
  if (!dato || dato.direccion === "igual") return "sin cambio";
  return `${dato.diferencia > 0 ? "+" : "−"}${formatNumber(Math.abs(dato.diferencia))}${dato.unidad === "puntos" ? " pts" : ""}${dato.variacion != null ? ` (${formatPercent(dato.variacion)})` : ""}`;
};

const destacados = (datos) => (datos ? [
  datos.mejor_responsable && ["Mejor desempeño", datos.mejor_responsable.responsable_nombre, datos.mejor_responsable, `${formatNumber(datos.mejor_responsable.entregadas)} de ${formatNumber(datos.mejor_responsable.asignadas)} entregados`],
  datos.responsable_a_reforzar && ["Requiere apoyo", datos.responsable_a_reforzar.responsable_nombre, datos.responsable_a_reforzar, `${formatNumber(datos.responsable_a_reforzar.pendientes)} pendientes`],
  datos.barrio_critico && ["Zona más difícil", datos.barrio_critico.barrio_nombre, datos.barrio_critico, `${formatNumber(datos.barrio_critico.no_entregadas)} no entregados`],
  datos.mejor_dia && ["Mejor jornada", formatDate(datos.mejor_dia.fecha), datos.mejor_dia, `${formatNumber(datos.mejor_dia.asignadas)} repartidos`]
].filter(Boolean).map(([que, quien, dato, detalle]) => [que, celda(quien, { detalle }), formatPercent(dato.efectividad)]) : []);

const tablaPendientes = (filas) => ({
  columnas: [{ titulo: "Abonado", alinear: "mono", fuerte: true }, { titulo: "Clave", alinear: "mono" }, { titulo: "Barrio" }, { titulo: "Responsable" }, { titulo: "Motivo" }, num("Días"), num("Intentos")],
  filas: filas.map((fila) => [fila.numero_abonado || "—", fila.clave_catastral || "—", fila.barrio_nombre, fila.responsable_nombre, fila.motivo_etiqueta, celda(formatNumber(fila.dias_pendiente), { tono: fila.dias_pendiente > 7 ? "rojo" : "" }), formatNumber(fila.intentos)]),
  vacio: "No hay pendientes que ameriten atención especial."
});

export function hojaSemanal({ snapshot, meta = null, incluirAnexo = false, incluirSobrantes = false }) {
  const { totales, periodo, comparativo } = snapshot;
  const previa = Boolean(snapshot.es_preview) || !meta;
  const filtrado = periodo.tipo_documento && periodo.tipo_documento !== "TODOS";
  const responsables = snapshot.por_responsable || [], barrios = snapshot.por_barrio || [], motivos = snapshot.por_motivo || [], dias = snapshot.por_dia || [];
  const anexo = incluirAnexo ? snapshot.anexo_pendientes || [] : [], sobrantes = incluirSobrantes ? snapshot.anexo_sobrantes || [] : [];
  const mayor = Math.max(1, ...motivos.map((fila) => Number(fila.total) || 0));
  const casos = destacados(snapshot.destacados);
  const concentracion = snapshot.destacados?.concentracion_pendientes;
  return {
    titulo: "Reporte semanal de entregas",
    detalle: `Del ${formatDate(periodo.fecha_inicio)} al ${formatDate(periodo.fecha_fin)} · ${filtrado ? tipoDocumentoLabel(periodo.tipo_documento) : "Facturas y notas de cobro"} · ${previa ? "Vista previa" : `${meta.version_etiqueta || `Versión ${meta.version}`}, ${estadoReporteLabel(meta.estado).toLowerCase()}`}`,
    derecha: [snapshot.generacion?.generado_por_nombre || meta?.generado_por_nombre || ""].filter(Boolean),
    archivo: `reporte-entregas-${periodo.fecha_inicio}-a-${periodo.fecha_fin}`,
    reportType: "entregas-semanal",
    cifras: [
      [formatPercent(totales.efectividad), "Efectividad", tendencia(comparativo, "efectividad")],
      ...[["asignadas", "Asignados"], ["entregadas", "Entregados"], ["no_entregadas", "No entregados"], ["pendientes", "Pendientes"], ["reentregadas", "Reentregados"]].map(([clave, etiqueta]) => [formatNumber(totales[clave]), etiqueta, tendencia(comparativo, clave)])
    ],
    secciones: [
      { titulo: "Lectura de la semana", texto: construirResumenEjecutivo(snapshot) },
      {
        titulo: "Avance por día", detalle: `${plural(totales.lotes, "lote", "lotes")}, ${formatNumber(totales.lotes_cerrados)} cerrados`,
        columnas: [{ titulo: "Día", fuerte: true }, num("Lotes"), num("Asignados"), num("Entregados"), num("No entregados"), num("Efectividad")],
        filas: dias.map((fila) => [`${formatDayLabel(fila.fecha)} ${formatDate(fila.fecha)}`, ...cuentas(fila, "lotes", "asignadas", "entregadas", "no_entregadas"), efectividad(fila)]),
        pie: dias.length ? ["Total", ...["lotes", "asignadas", "entregadas", "no_entregadas"].map((campo) => suma(dias, campo)), formatPercent(totales.efectividad)] : null
      },
      { lado: [
        { titulo: "Requiere atención", columnas: [{ titulo: "Caso" }, num("Total")], filas: (snapshot.indicadores_atencion || []).map((item) => [item.etiqueta, celda(formatNumber(item.total), { tono: item.total ? TONO[item.tono] || "" : "", cero: !item.total, negrita: Boolean(item.total) })]) },
        casos.length > 0 && { titulo: "Puntos destacados", columnas: [{ titulo: "Dato", alinear: "suave" }, { titulo: "Quién o cuándo", fuerte: true }, num("Efectividad")], filas: casos }
      ] },
      {
        titulo: "Rendimiento por responsable",
        columnas: [{ titulo: "Responsable", fuerte: true }, { titulo: "Documento", alinear: "suave" }, num("Lotes"), num("Asignados"), num("Entregados"), num("Pendientes"), num("Efectividad")],
        filas: responsables.map((fila) => [fila.responsable_nombre || "Sin responsable", tipoDocumentoLabel(fila.tipo_predominante), ...cuentas(fila, "lotes", "asignadas", "entregadas", "pendientes"), efectividad(fila)])
      },
      {
        titulo: "Resultado por tipo de documento",
        columnas: [{ titulo: "Tipo" }, num("Lotes"), num("Asignados"), num("Entregados"), num("No entregados"), num("Pendientes"), num("Efectividad")],
        filas: (snapshot.por_tipo_documento || []).map((fila) => [tipoDocumentoLabel(fila.tipo_documento), ...cuentas(fila, "lotes", "asignadas", "entregadas", "no_entregadas", "pendientes"), efectividad(fila)])
      },
      {
        titulo: "Resultado por barrio", detalle: `En ocre, por debajo del ${UMBRAL} %`,
        columnas: [{ titulo: "Barrio" }, num("Lotes"), num("Asignados"), num("Entregados"), num("No entregados"), num("Pendientes"), num("Efectividad")],
        filas: barrios.map((fila) => [fila.barrio_nombre, ...cuentas(fila, "lotes", "asignadas", "entregadas", "no_entregadas", "pendientes"), efectividad(fila)])
      },
      {
        titulo: "Motivos de no entrega",
        columnas: [{ titulo: "Motivo" }, num("Casos"), num("Parte")],
        filas: motivos.map((fila) => [fila.motivo_etiqueta, celda(formatNumber(fila.total), { barra: Number(fila.total) / mayor }), formatPercent(fila.porcentaje)]),
        pie: motivos.length ? ["Total", formatNumber(totales.no_entregadas), ""] : null,
        vacio: "No se registraron documentos sin entregar."
      },
      concentracion && { texto: `El ${concentracion.porcentaje} % de los pendientes se concentra en ${concentracion.barrio_nombre} (${plural(concentracion.pendientes, "documento", "documentos")}).` },
      snapshot.observaciones?.length > 0 && { titulo: "Observaciones del personal de campo", lista: snapshot.observaciones.map((nota) => `${nota.responsable_nombre}, ${nota.barrio_nombre}, ${formatDate(nota.fecha)}: «${nota.texto}»`) },
      { titulo: "Pendientes prioritarios", detalle: `${formatNumber(snapshot.pendientes_prioritarios.length)} de ${formatNumber(totales.pendientes)} pendientes`, descripcion: "Más de 3 días sin entregar o con dos o más intentos. En rojo, más de 7 días.", ...tablaPendientes(snapshot.pendientes_prioritarios) },
      snapshot.pendientes_prioritarios_omitidos > 0 && { texto: `Se omitieron ${plural(snapshot.pendientes_prioritarios_omitidos, "caso", "casos")}. Marca «Incluir anexo completo de pendientes» para verlos todos.` },
      anexo.length > 0 && { titulo: "Anexo: todos los pendientes", detalle: plural(anexo.length, "documento", "documentos"), salto: true, ...tablaPendientes(anexo) },
      sobrantes.length > 0 && {
        titulo: "Anexo: sobrantes de lotes cerrados", detalle: plural(sobrantes.length, "documento", "documentos"), salto: true,
        columnas: [{ titulo: "Nombre" }, { titulo: "Abonado", alinear: "mono" }, { titulo: "Clave", alinear: "mono" }, { titulo: "Barrio" }, { titulo: "Motivo" }, num("Lote"), { titulo: "Responsable" }],
        filas: sobrantes.map((fila) => [fila.abonado_nombre || "Sin nombre registrado", fila.numero_abonado || "—", fila.clave_catastral || "—", fila.barrio_nombre || "—", fila.motivo_etiqueta || "—", `#${fila.lote_id}`, fila.responsable_nombre || "—"])
      }
    ]
  };
}
