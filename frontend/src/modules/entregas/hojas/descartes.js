// Lista de Descartes con los filtros de la pantalla. Una columna que el filtro deja con un
// solo valor (día, barrio o técnico) no se repite en cada fila.
import { celda, num, plural } from "../../impresion/documento";
import { antecedenteTexto } from "../utils/descartes";
import { estadoDocumentoLabel, formatDate, formatNumber, tipoDocumentoLabel } from "../utils/entregasFormatters";
import { motivoTexto } from "../utils/solaresFicha";

export function hojaDescartes({ ciclo, dia, filtros, columnas, totales, lista, motivos = [] }) {
  const reparto = (titulo, filas) => ({
    titulo: `Por ${titulo.toLowerCase()}`,
    columnas: [{ titulo }, num("Sin entregar"), num("Repetidos")],
    filas: filas.map((fila) => [fila.nombre, formatNumber(fila.documentos), celda(formatNumber(fila.repetidos), { cero: !fila.repetidos })]),
    pie: ["Total", formatNumber(totales.documentos), formatNumber(totales.repetidos)]
  });
  return {
    titulo: "Control de descartes",
    detalle: `Documentos sin entregar · ciclo ${ciclo.fecha_inicio ? `del ${formatDate(ciclo.fecha_inicio)} al ${formatDate(ciclo.fecha_fin)}` : `hasta el ${formatDate(ciclo.fecha_fin)}`}`,
    filtro: filtros.slice(1).map((filtro) => [filtro.rotulo, filtro.valor]),
    archivo: `descartes-${dia || ciclo.fecha_fin || ""}`,
    reportType: "entregas-descartes",
    cifras: [
      [formatNumber(totales.documentos), "Sin entregar"], [formatNumber(totales.repetidos), "Repetidos"], [formatNumber(totales.sin_responsable), "Sin responsable"],
      [formatNumber(totales.tecnicos), "Técnicos"], [formatNumber(totales.por_barrio.length), "Barrios"]
    ],
    secciones: [
      (columnas.tecnico || columnas.barrio) && { lado: [columnas.tecnico && reparto("Técnico", totales.por_tecnico), columnas.barrio && reparto("Barrio", totales.por_barrio)] },
      {
        titulo: "Documentos sin entregar",
        detalle: `${plural(totales.documentos, "documento", "documentos")} · ${plural(totales.repetidos, "repetido", "repetidos")} · ${plural(totales.abonados, "abonado", "abonados")}`,
        columnas: [
          { titulo: "#", alinear: "suave", ancho: 8 }, columnas.fecha && { titulo: "Fecha", alinear: "mono" }, { titulo: "Abonado", alinear: "mono", fuerte: true }, { titulo: "Nombre" },
          columnas.barrio && { titulo: "Barrio" }, columnas.tecnico && { titulo: "Técnico" }, { titulo: "Motivo" }, { titulo: "Antecedentes" }, { titulo: "Estado", alinear: "suave" }
        ].filter(Boolean),
        filas: lista.map((item, i) => [
          i + 1, columnas.fecha && formatDate(item.fecha_lote), celda(item.numero_abonado || "Sin abonado", { detalle: item.clave_catastral || "Sin clave" }),
          celda(item.abonado_nombre || "Sin nombre registrado", { detalle: `${tipoDocumentoLabel(item.tipo_documento)} · Lote #${item.lote_id}` }),
          columnas.barrio && (item.barrio_nombre || "Sin barrio"), columnas.tecnico && (item.responsable_nombre || "Sin responsable"),
          motivoTexto(item.motivo, motivos), celda(antecedenteTexto(item), { tono: item.repetido ? "rojo" : "" }), estadoDocumentoLabel(item.estado)
        ].filter((valor) => valor !== false))
      }
    ]
  };
}
