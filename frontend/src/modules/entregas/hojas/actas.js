// Actas de documentos sobrantes: la de un lote y la que junta los lotes cerrados de un rango.
import { celda, num, plural } from "../../impresion/documento";
import { estadoDocumentoLabel, estadoLoteLabel, formatDate, formatDateTime, formatLempiras, formatNumber, tipoDocumentoLabel } from "../utils/entregasFormatters";
import { motivoTexto } from "../utils/solaresFicha";

export function hojaSobrantesLote({ lote, motivos = [] }) {
  const documentos = lote.no_entregadas || [];
  // El saldo solo llega a quien puede verlo; sin él, el acta sale sin esas columnas.
  const saldo = lote.saldo_sobrantes;
  const conSaldo = Boolean(saldo) || documentos.some((documento) => documento.saldo);
  const suma = (campo) => documentos.reduce((total, { saldo: cuenta }) => total + (cuenta?.encontrado ? Number(cuenta[campo]) || 0 : 0), 0);
  const total = { capital: saldo?.capital ?? suma("capital"), mora: saldo?.mora ?? suma("mora"), total: saldo?.total ?? suma("total") };
  const observaciones = [
    lote.observacion_inicial && `Al asignar el lote: ${lote.observacion_inicial}`,
    lote.observacion_responsable && `Del responsable: ${lote.observacion_responsable}`
  ].filter(Boolean);
  return {
    titulo: "Documentos sobrantes",
    detalle: `Lote #${lote.id} · ${tipoDocumentoLabel(lote.tipo_documento)} · ${formatDate(lote.fecha)}`,
    archivo: `sobrantes-lote-${lote.id}`,
    reportType: "entregas-sobrantes",
    cifras: [
      [formatNumber(lote.total_sobrantes), "No entregadas"],
      [formatNumber(lote.total_asignadas), "Asignadas"],
      [formatNumber(lote.total_entregadas), "Entregadas"],
      ...(conSaldo ? [[formatLempiras(total.total), "Saldo sin entregar", saldo ? `${formatNumber(saldo.con_saldo)} de ${formatNumber(saldo.cuentas)} cuentas con saldo` : ""]] : [])
    ],
    secciones: [
      { columnas: 3, datos: [
        ["Responsable", lote.responsable_nombre], ["Barrio", lote.barrio_nombre], ["Estado del lote", estadoLoteLabel(lote.estado)],
        ["Cerrado por", lote.closed_by_nombre || (lote.closed_by ? `Usuario #${lote.closed_by}` : "")], ["Fecha de cierre", lote.closed_at ? formatDateTime(lote.closed_at) : ""]
      ] },
      {
        titulo: "Documentos no entregados",
        detalle: plural(documentos.length, "documento", "documentos"),
        columnas: [
          { titulo: "#", alinear: "suave", ancho: 7 }, { titulo: "Abonado o clave", alinear: "mono", fuerte: true }, { titulo: "Nombre" }, { titulo: "Motivo" },
          ...(conSaldo ? [num("Capital"), num("Mora"), { ...num("Saldo"), fuerte: true }] : [{ titulo: "Estado" }])
        ],
        filas: documentos.map((documento, i) => [
          i + 1, documento.numero_abonado || documento.clave_catastral || "—",
          celda(documento.abonado_nombre || documento.clave_catastral || "—", { detalle: documento.observacion || "" }),
          celda(motivoTexto(documento.motivo, motivos), { detalle: conSaldo ? estadoDocumentoLabel(documento.estado) : "" }),
          ...(!conSaldo ? [estadoDocumentoLabel(documento.estado)] : documento.saldo?.encontrado
            ? [formatLempiras(documento.saldo.capital), celda(formatLempiras(documento.saldo.mora), { tono: Number(documento.saldo.mora) > 0 ? "rojo" : "" }), formatLempiras(documento.saldo.total)]
            : [celda("—", { cero: true }), celda("—", { cero: true }), celda("Sin padrón", { cero: true })])
        ]),
        pie: conSaldo && documentos.length ? ["", "Total", "", "", formatLempiras(total.capital), formatLempiras(total.mora), formatLempiras(total.total)] : null,
        vacio: "Este lote no registra documentos sobrantes."
      },
      observaciones.length > 0 && { titulo: "Observaciones", lista: observaciones }
    ],
    nota: saldo?.sin_padron ? `${plural(saldo.sin_padron, "documento", "documentos")} sin registro en el padrón vigente.` : ""
  };
}

export function hojaSobrantesConsolidada({ grupos, rango, motivos = [] }) {
  const documentos = grupos.flatMap((grupo) => grupo.documentos);
  const personas = new Set(documentos.map((doc) => doc.numero_abonado || doc.clave_catastral || `#${doc.id}`)).size;
  return {
    titulo: "Documentos sobrantes por lote",
    detalle: `Lotes cerrados${rango?.fecha_desde || rango?.fecha_hasta ? ` · ${rango.fecha_desde ? formatDate(rango.fecha_desde) : "inicio"} al ${rango.fecha_hasta ? formatDate(rango.fecha_hasta) : "hoy"}` : ""}`,
    archivo: "sobrantes-consolidado",
    reportType: "entregas-sobrantes",
    cifras: [[formatNumber(documentos.length), "Documentos sobrantes"], [formatNumber(personas), "Personas"], [formatNumber(grupos.length), "Lotes"]],
    secciones: [{
      columnas: [{ titulo: "#", alinear: "suave", ancho: 7 }, { titulo: "Nombre" }, { titulo: "Abonado", alinear: "mono" }, { titulo: "Clave", alinear: "mono" }, { titulo: "Motivo" }, { titulo: "Estado", alinear: "suave" }],
      filas: grupos.flatMap((grupo) => [
        { grupo: `Lote #${grupo.lote_id} · ${grupo.responsable_nombre || "Sin responsable"}`, detalle: `${formatDate(grupo.fecha)} · ${grupo.barrio_nombre || "Sin barrio"} · ${tipoDocumentoLabel(grupo.tipo_documento)} · ${plural(grupo.documentos.length, "documento", "documentos")}` },
        ...grupo.documentos.map((doc, i) => [i + 1, doc.abonado_nombre || "Sin nombre registrado", doc.numero_abonado || "—", doc.clave_catastral || "—", motivoTexto(doc.motivo, motivos), estadoDocumentoLabel(doc.estado)])
      ])
    }]
  };
}
