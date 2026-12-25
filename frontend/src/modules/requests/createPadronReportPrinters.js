import { getRecordAguasPresenceLabel, getRecordDisplayName, getRecordFichaDateLabel } from "../../utils/recordLabels";

// Impresiones de Consultas que nacen en App: las estadísticas contra la Alcaldía y la lista de
// fichas vencidas. Las hojas se bajan al usarlas.
export function createPadronReportPrinters({
  alcaldiaComparison, alcaldiaComparisonByClave, alcaldiaMeta, getRecordBarrioName, loadAlcaldiaComparison, markBatchFichaRecordsAsPrinted, overdueComparisonRecords,
  padronChartMode, padronMeta, padronStatisticsData, padronStatsSortMetric, printComparisonHeader, selectedPadronServiceField,
  setDownloadingPadronStatsPdf, setPrintingComparison, setShowPrintComparisonModal, showAlert
}) {
  const piezas = () => Promise.all([import("../impresion/salida"), import("./comparacionHojas")]);

  const handleDownloadPadronStatsPdf = async () => {
    if (!alcaldiaComparison?.summary || !padronStatisticsData.dynamicRows.length) {
      showAlert("Primero genera las gráficas.");
      return;
    }
    setDownloadingPadronStatsPdf(true);
    try {
      const [{ salida }, { hojaEstadisticas }] = await piezas();
      await salida(hojaEstadisticas({
        resumen: alcaldiaComparison.summary, datos: padronStatisticsData, modo: padronChartMode, orden: padronStatsSortMetric, servicio: selectedPadronServiceField,
        aguas: padronMeta?.total_records, alcaldia: alcaldiaMeta?.total_records
      }), "pdf");
    } catch (error) {
      showAlert(error.message || "No se pudo guardar el PDF.");
    } finally {
      setDownloadingPadronStatsPdf(false);
    }
  };

  // Para comparar ficha por ficha hace falta el cruce completo, no el resumen de la pestaña.
  const crucePorClave = async () => {
    if (alcaldiaComparison?.matched_exact) return alcaldiaComparisonByClave;
    const datos = await loadAlcaldiaComparison({ silent: true, completo: true }).catch(() => null);
    const filas = [...(datos?.candidates || []), ...(datos?.matched_by_base || []), ...(datos?.matched_exact || [])];
    if (!filas.length) return alcaldiaComparisonByClave;
    const mapa = new Map();
    filas.forEach((fila) => [fila.clave_catastral, fila.clave_aguas_formato].forEach((valor) => {
      const clave = String(valor || "").trim();
      if (clave && !mapa.has(clave)) mapa.set(clave, fila);
    }));
    return mapa;
  };

  const handlePrintAguasComparisonList = async (recordsToPrint = overdueComparisonRecords) => {
    const rows = recordsToPrint.filter(Boolean);
    if (!rows.length) {
      showAlert("No hay fichas vencidas para comparar e imprimir.");
      return;
    }
    setPrintingComparison(true);
    try {
      const [cruce, [{ salida }, { hojaVencidas }]] = await Promise.all([crucePorClave(), piezas()]);
      const texto = (valor) => String(valor || "").trim();
      setShowPrintComparisonModal(false);
      const resultado = await salida(hojaVencidas({
        titulo: texto(printComparisonHeader.title), tema: texto(printComparisonHeader.kicker), nota: texto(printComparisonHeader.note),
        filas: rows.map((record) => {
          const alcaldia = cruce.get(texto(record.clave_catastral)) || null, aguas = getRecordAguasPresenceLabel(record);
          return {
            clave: record.clave_catastral || "—", nombre: getRecordDisplayName(record, alcaldia), fecha: getRecordFichaDateLabel(record), aguas, enAguas: aguas === "Si aparece en Aguas",
            barrio: getRecordBarrioName(record, "") || record.barrio_alcaldia || alcaldia?.caserio || alcaldia?.direccion || "—"
          };
        })
      }));
      if (!resultado?.printed) {
        showAlert("Cerraste la vista previa: las fichas no se marcaron como impresas.");
        return;
      }
      const movidas = await markBatchFichaRecordsAsPrinted(rows.map((record) => ({ record, ficha: 1, aviso: 0 })));
      showAlert(movidas ? `Lista impresa. ${movidas} fichas salieron de alertas y pasaron a impresas.` : "Lista impresa.");
    } catch (error) {
      showAlert(error.message || "No se pudo preparar la lista.");
    } finally {
      setPrintingComparison(false);
    }
  };

  return { handleDownloadPadronStatsPdf, handlePrintAguasComparisonList };
}
