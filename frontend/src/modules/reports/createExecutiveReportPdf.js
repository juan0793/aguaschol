export function createExecutiveReportPdf({ alertRecords, datosInforme, mapDiaryGroups, safeAuditLogs, safeMapPoints, safeRecords, safeUsers, showAlert }) {
  const handleDownloadExecutiveReportPdf = async () => {
    try {
      const [{ salida }, { hojaResumenOperaciones }, { armarInformeOperaciones }] = await Promise.all([import("../impresion/salida"), import("./resumenOperacionesHoja"), import("./informeOperaciones")]);
      await salida(hojaResumenOperaciones({
        datos: armarInformeOperaciones(datosInforme), fichas: safeRecords.length, enAlerta: alertRecords.length, puntos: safeMapPoints.length, jornadas: mapDiaryGroups.length, eventos: safeAuditLogs.length, usuarios: safeUsers.length
      }));
    } catch (error) {
      showAlert(error.message || "No se pudo preparar el resumen de operaciones.");
    }
  };

  return { handleDownloadExecutiveReportPdf };
}
