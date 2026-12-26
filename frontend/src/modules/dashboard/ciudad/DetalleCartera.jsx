import { useMemo } from "react";
import { formatSpanishDate } from "../../../utils/datesAndBusiness";
import { useSalida } from "../../impresion/useSalida";
import CarteraCortes from "../CarteraCortes";
import { debtRankingAll, moraPorServicio, plazosDe } from "../dashboardSelectors";
import { CambiosDelLote, imprimirComparacionLotes, nivelesPrevios } from "../LotesCambios";
import { useSeparador } from "../useSeparador";
import "@fontsource-variable/archivo/wdth.css";
import "../dashboard.css";
import "../dashboardSala.css";

// La cartera cuenta por cuenta, bajo la ciudad: se baja solo cuando alguien la abre.
export default function DetalleCartera({ model, cortes, lotes, oculto, alternar }) {
  const { gridRef, separador, columnas } = useSeparador();
  const { salir } = useSalida();
  const barrios = useMemo(() => debtRankingAll(model.debtBarrios, "total"), [model.debtBarrios]);
  const fecha = model.padronTotals.updatedAt ? formatSpanishDate(model.padronTotals.updatedAt) : "";
  const activas = Number((model.metrics || []).find((item) => item.key === "records")?.value || 0);
  const conHoja = (armar) => salir("imprimir", async () => armar(await import("../tableroHojas")));
  const imprimir = {
    cartera: () => conHoja(({ hojaCartera }) => hojaCartera({
      debt: model.debtSummary || {}, padron: model.padronTotals, servicios: moraPorServicio(barrios), barrios, previos: nivelesPrevios(lotes), fecha, lote: lotes.data?.actual?.codigo || ""
    })),
    barrios: () => barrios.length > 0 && conHoja(({ hojaRanking }) => hojaRanking({ rows: barrios, metric: "total", selectedBarrios: [], fecha }))
  };
  return <div className="dashboard-workspace dws ct-page" ref={gridRef}>
    <CarteraCortes model={model} cortes={cortes} separador={separador} columnas={columnas} activas={activas} plazos={plazosDe(model.metrics)} oculto={oculto} alternar={alternar} imprimir={imprimir} />
    {lotes.data?.disponible ? <details className="ct-extra">
      <summary>De dónde sale el cambio de la mora desde el corte anterior</summary>
      <CambiosDelLote lotes={lotes} ocultarPendiente navigate={model.navigate} onPrint={(data) => imprimirComparacionLotes(data)} />
    </details> : null}
  </div>;
}
