// Todo lo que imprime desde las pantallas que arma App.jsx. Cada grupo se baja al tocar su botón y
// recibe los datos de ese momento; las funciones son siempre las mismas y no redibujan nada.
import { useEffect, useLayoutEffect, useMemo, useRef } from "react";
import { usePrintBatchSelection } from "../modules/clandestinos/usePrintBatchSelection";
import { adelantarImpresion } from "../modules/impresion/adelantar";
import { configurarImpresion } from "../modules/impresion/ajustes";

const deuda = (m) => ({ ...m.mapDiaryData, ...m.apiSession, ...m.mapReportModel, ...m.fieldMapState, ...m.padronState, ...m.fieldMapPoints });

const GRUPOS = {
  fichas: {
    cargar: () => import("../modules/clandestinos/printing/createFichaPrinting").then((modulo) => modulo.createFichaPrinting),
    datos: (m) => ({ ...m.apiSession, ...m.printBatchSelection, ...m.recordsState, ...m.recordLoaders, getRecordBarrioName: m.getRecordBarrioName, selectedPhotoUrl: m.selectedPhotoUrl }),
    funciones: ["printLote", "printFormato", "openPrintBatchModalForRecords", "updateBatchPrintCopies", "adjustBatchPrintCopies", "clearBatchPrintCopies", "selectVisibleBatchPrintCopies", "togglePrintedSaveSelection", "togglePendingPrintedSelection",
      "selectVisiblePrintedForSave", "selectVisiblePendingAsPrinted", "markBatchFichaRecordsAsPrinted", "handleMoveSelectedFichasToPrinted", "handleMarkSelectedAlertsAsPrinted", "handleSaveSelectedPrintedRecords", "handlePrintBatch", "handlePrintFicha", "handlePrintAviso"]
  },
  padron: {
    cargar: () => import("../modules/requests/createPadronReportPrinters").then((modulo) => modulo.createPadronReportPrinters),
    datos: (m, grupos) => ({ ...m.apiSession, ...m.padronReportData, ...m.padronState, ...m.dashboardData, ...m.padronDataActions, ...grupos.fichas, ...m.padronRequestState, ...m.recordsState, getRecordBarrioName: m.getRecordBarrioName, safeBarrioCodes: m.safeBarrioCodes }),
    funciones: ["handleDownloadPadronStatsPdf", "handlePrintAguasComparisonList"]
  },
  deudaGps: {
    cargar: () => import("../modules/campo/createFieldDebtReports").then((modulo) => modulo.createFieldDebtReports),
    datos: deuda,
    funciones: ["buildMapReportPadronData", "handleVerifyFieldDebt", "handlePrintFieldDebtReport", "handlePrintFieldDebtChart", "handleDownloadFieldDebtPdf"]
  },
  levantamiento: {
    cargar: () => import("../modules/reports/createMapReportPrinters").then((modulo) => modulo.createMapReportPrinters),
    datos: (m, grupos) => ({ ...m.mapDiaryData, ...m.apiSession, ...grupos.deudaGps, ...m.reportMapActions, ...m.mapReportModel, ...m.fieldMapState, safeBarrioCodes: m.safeBarrioCodes }),
    funciones: ["loadReportJornadas", "handleDownloadMapReport", "handlePrintMapFieldReport", "handleDownloadMapFieldPdf", "handlePrintMapCensusReport", "handleDownloadMapCensusPdf", "handlePrintMapBriefReport", "handleDownloadMapBriefPdf"]
  },
  informes: {
    cargar: () => Promise.all([import("../modules/reports/createExecutiveReportPdf"), import("../modules/reports/createRegulatorEvidencePdf")])
      .then(([resumen, ente]) => (datos) => ({ ...resumen.createExecutiveReportPdf(datos.resumen), ...ente.createRegulatorEvidencePdf(datos.ente) })),
    datos: (m) => {
      const { getRecordBarrioName, onlineUsers, safeAuditLogs, safeBarrioCodes, safeMapPoints, safeRecords, safeUsers, isAdmin } = m;
      const datosInforme = { ...m.mapDiaryData, ...m.padronState, ...m.dashboardData, ...m.fieldMapState, ...m.mapReportModel, ...m.padronRequestState, ...m.recordFilterModel, getRecordBarrioName, onlineUsers, safeAuditLogs, safeBarrioCodes, safeMapPoints, safeRecords, safeUsers };
      return {
        resumen: { ...m.mapDiaryData, ...m.apiSession, ...m.recordFilterModel, datosInforme, safeAuditLogs, safeMapPoints, safeRecords, safeUsers },
        ente: { ...m.mapDiaryData, ...m.apiSession, ...m.reportMapActions, ...m.fieldMapState, ...m.sessionState, ...m.fieldMapPoints, isAdmin, safeAuditLogs, safeBarrioCodes, safeMapPoints, safeUsers }
      };
    },
    funciones: ["handleDownloadExecutiveReportPdf", "handleDownloadRegulatorEvidencePdf"]
  }
};

const armarGrupos = (modelo) => {
  const grupos = {}, listas = {};
  Object.entries(GRUPOS).forEach(([clave, { cargar, datos, funciones }]) => {
    const llamar = (nombre, args) => listas[clave](datos(modelo.current, grupos))[nombre](...args);
    grupos[clave] = Object.fromEntries(funciones.map((nombre) => [nombre, (...args) => {
      if (listas[clave]) return llamar(nombre, args);
      return cargar().then((fabrica) => { listas[clave] = fabrica; }, () => { throw new Error("sin-modulo"); }).then(() => llamar(nombre, args), () => {
        modelo.current.apiSession.showAlert?.("No se pudo preparar la hoja. Revisa la conexión o recarga la página: puede haber una versión nueva.");
      });
    }]));
  });
  return grupos;
};

export function useImpresionApp(datos) {
  const { apiSession, recordsState, recordFilterModel, getRecordBarrioName, safeRecords, rol } = datos;
  const { apiFetch } = apiSession;
  const printBatchSelection = usePrintBatchSelection({ ...recordsState, ...recordFilterModel, getRecordBarrioName, safeRecords });
  const modelo = useRef(null);
  useLayoutEffect(() => { modelo.current = { ...datos, printBatchSelection }; });
  // Una sola vez por sesión: con qué diseño imprime esta persona y de dónde se leen los cambios.
  const pedir = useRef(apiFetch);
  useLayoutEffect(() => { pedir.current = apiFetch; });
  useEffect(() => (rol ? adelantarImpresion(document, () => import("../modules/impresion/salida").then((modulo) => modulo.prepararImpresion())) : undefined), [rol]);
  // En computadora se bajan al rato de entrar: ya en memoria, una publicación nueva no las pierde.
  // En el teléfono se espera al botón, para no gastar datos.
  useEffect(() => {
    if (!rol || window.matchMedia("(pointer: coarse)").matches) return undefined;
    const espera = window.setTimeout(() => import("../modules/impresion/salida").then((modulo) => modulo.prepararImpresion()).catch(() => {}), 5000);
    return () => window.clearTimeout(espera);
  }, [rol]);
  useEffect(() => { configurarImpresion(rol ? { rol, apiFetch: (...args) => pedir.current(...args) } : null); }, [rol]);
  const grupos = useMemo(() => armarGrupos(modelo), []);
  return { ...grupos, printBatchSelection };
}
