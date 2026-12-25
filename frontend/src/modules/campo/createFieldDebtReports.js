import { buildFieldDebtPointRows } from "../../utils/fieldDebt";
import { buildPadronNameIndex, buildReportDebtRows, buildSharedCadastralKeys } from "../reports/utils/reportSelectors";

export function createFieldDebtReports({
  activeMapDiaryDateKey,
  apiFetch,
  fieldDebtChartData,
  fieldDebtReport,
  fieldDebtSummary,
  padronMeta,
  setFieldDebtReport,
  setLoadingFieldDebtReport,
  setShowFieldDebtModal,
  showAlert,
  visibleMapPoints
}) {
  const buildFieldDebtReport = async (points = visibleMapPoints) => {
    const pointRows = buildFieldDebtPointRows(points);
    const referencesByKey = new Map();
    pointRows.forEach((row) => {
      row.references.forEach((reference) => {
        if (!referencesByKey.has(reference.key)) {
          referencesByKey.set(reference.key, reference);
        }
      });
    });
    const keys = Array.from(referencesByKey.keys());
    const keyCounts = pointRows.reduce((accumulator, row) => {
      row.keys.forEach((key) => {
        accumulator[key] = (accumulator[key] || 0) + 1;
      });
      return accumulator;
    }, {});

    if (!keys.length) {
      return {
        generatedAt: new Date().toISOString(),
        dateKey: activeMapDiaryDateKey,
        pointRows,
        keyCounts,
        keys,
        results: []
      };
    }

    const results = await Promise.all(
      keys.map(async (key) => {
        const reference = referencesByKey.get(key) || { field: "clave", value: key, label: key };
        try {
          const response = await apiFetch(
            `/claves/search?clave=${encodeURIComponent(reference.value)}&field=${encodeURIComponent(reference.field)}&_padron=${encodeURIComponent(padronMeta?.updated_at || Date.now())}`
          );
          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || "No fue posible consultar la clave.");
          }

          return {
            key,
            field: reference.field,
            label: reference.label,
            query: reference.value,
            exists: Boolean(data.exists),
            total_matches: Number(data.total_matches || 0),
            matches: Array.isArray(data.matches) ? data.matches : [],
            error: ""
          };
        } catch (error) {
          return {
            key,
            field: reference.field,
            label: reference.label,
            query: reference.value,
            exists: false,
            total_matches: 0,
            matches: [],
            error: error.message || "No fue posible consultar la clave."
          };
        }
      })
    );

    return {
      generatedAt: new Date().toISOString(),
      dateKey: activeMapDiaryDateKey,
      pointRows,
      keyCounts,
      keys,
      results
    };
  };

  const buildMapReportPadronData = async (reportData) => {
    const points = reportData?.zones?.flatMap((zone) => zone.items || []);
    const results = (await buildFieldDebtReport(points)).results;
    return {
      padronNames: buildPadronNameIndex(results),
      sharedKeys: buildSharedCadastralKeys(results),
      debtRows: buildReportDebtRows(results)
    };
  };

  const handleVerifyFieldDebt = async () => {
    setLoadingFieldDebtReport(true);
    setShowFieldDebtModal(true);

    try {
      const report = await buildFieldDebtReport();
      setFieldDebtReport(report);
      showAlert(
        report.keys.length
          ? `Verificacion lista: ${report.keys.length} referencias extraidas de la jornada.`
          : "No encontre claves o abonados en las referencias de esta jornada."
      );
    } catch (error) {
      showAlert(error.message || "No fue posible verificar la deuda de la jornada.");
    } finally {
      setLoadingFieldDebtReport(false);
    }
  };

  const sacar = async (hoja, modo) => {
    if (!fieldDebtReport) {
      showAlert("Primero ejecuta la verificación de deuda.");
      return;
    }
    try {
      const [{ salida }, hojas] = await Promise.all([import("../impresion/salida"), import("./deudaHojas")]);
      await salida(hojas[hoja]({ reporte: fieldDebtReport, resumen: fieldDebtSummary, grafico: fieldDebtChartData, fecha: activeMapDiaryDateKey }), modo);
      if (modo === "pdf") showAlert("PDF de verificación de deuda descargado.");
    } catch (error) {
      showAlert(error.message || "No se pudo preparar el documento.");
    }
  };
  const handlePrintFieldDebtReport = () => sacar("hojaDeuda");
  const handlePrintFieldDebtChart = () => sacar("hojaMora");
  const handleDownloadFieldDebtPdf = () => sacar("hojaDeuda", "pdf");

  return {
    buildMapReportPadronData,
    handleVerifyFieldDebt,
    handlePrintFieldDebtReport,
    handlePrintFieldDebtChart,
    handleDownloadFieldDebtPdf
  };
}
