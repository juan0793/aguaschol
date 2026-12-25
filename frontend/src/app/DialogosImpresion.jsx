// Diálogos para elegir qué imprimir. Se bajan la primera vez que se abren.
import { Suspense, useRef } from "react";
import { lazyWithRetry } from "./lazyModules";

const Lote = lazyWithRetry(() => import("../modules/clandestinos/dialogs/PrintBatchDialog"));
const Comparacion = lazyWithRetry(() => import("../modules/clandestinos/dialogs/PrintComparisonDialog"));
const DeudaGps = lazyWithRetry(() => import("../modules/campo/FieldDebtDialog"));

function AlAbrir({ abierto, de: Dialogo, model }) {
  const usado = useRef(false);
  usado.current ||= Boolean(abierto);
  return usado.current ? <Suspense fallback={null}><Dialogo model={model} /></Suspense> : null;
}

export default function DialogosImpresion({ impresion, estados }) {
  const { recordsState, recordFormActions, dashboardData, mapDiaryData, fieldMapState, mapReportModel, getRecordBarrioName } = estados;
  return (
    <>
      <AlAbrir abierto={fieldMapState.showFieldDebtModal} de={DeudaGps} model={{ ...mapDiaryData, ...fieldMapState, ...mapReportModel, ...impresion.deudaGps }} />
      <AlAbrir abierto={recordsState.showPrintBatchModal} de={Lote} model={{ ...impresion.fichas, ...recordsState, ...impresion.printBatchSelection, ...recordFormActions, getRecordBarrioName }} />
      <AlAbrir abierto={recordsState.showPrintComparisonModal} de={Comparacion} model={{ ...dashboardData, ...impresion.padron, ...recordsState, getRecordBarrioName }} />
    </>
  );
}
