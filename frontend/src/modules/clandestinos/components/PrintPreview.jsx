import { useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import { ETAPA_NOMBRES } from "../etapas";
import HojaEnPantalla from "../../impresion/HojaEnPantalla";
import { hojaDeFormato, hojaListado } from "../printing/fichaHojas";
import { CountUp, DonutChart, MeterLegend, StackedBars } from "./ClCharts";

const templates = [
  ["technical_sheet", "Ficha técnica", "Con los datos de Alcaldía, la foto y las firmas"],
  ["notice", "Aviso", "Carta para el abonado, con la firma de Comercialización"],
  ["inspection_order", "Orden de inspección", "Para llevar a la visita, con espacio para escribir"],
  ["evidences", "Evidencias", "La fotografía y su referencia"],
  ["batch_list", "Listado por lote", "Resumen tabular de la selección"]
];

// En pantalla basta con las primeras hojas; al imprimir salen todas, con la foto y los datos de Alcaldía.
const EN_PANTALLA = 3;
const hojasDe = (template, records) => (template === "batch_list" ? [hojaListado(records)] : records.slice(0, EN_PANTALLA).map((record) => hojaDeFormato[template](record)));

const TEMPLATE_ICONS = { technical_sheet: "records", notice: "mail", inspection_order: "map", evidences: "eye", batch_list: "clipboard" };
const ETAPAS = Object.entries(ETAPA_NOMBRES);
// Estado de impresión: verde = ya salió en papel, gris = aún no.
const PRINT_STATES = [["printed", "Ya impresas", "#1f9463", "success"], ["unprinted", "Sin imprimir", "#8fa3b8", "print"]];
const PRINT_ACCENT = "#5a4fcf";
const isPrinted = (record) => Boolean(record.printed_at);

export default function PrintPreview({ records = [], onImprimir, onGoFichas, onClearSelection }) {
  const [ocupado, setOcupado] = useState(false);
  const [template, setTemplate] = useState(() => sessionStorage.getItem("aguas.clandestinos.printTemplate") || "technical_sheet");
  const [printFilter, setPrintFilter] = useState("");
  const [etapaFilter, setEtapaFilter] = useState("");
  const [, label, helper] = templates.find(([key]) => key === template) || templates[0];
  const select = (key) => { sessionStorage.setItem("aguas.clandestinos.printTemplate", key); setTemplate(key); };
  // Lo que se elige en los gráficos decide qué fichas pasan a la vista previa.
  const visible = records.filter((record) => (!printFilter || (printFilter === "printed") === isPrinted(record)) && (!etapaFilter || (record.estado_operativo || "pending") === etapaFilter));
  const printedCount = records.filter(isPrinted).length;
  const etapaRows = ETAPAS.map(([key, etapa]) => {
    const scoped = records.filter((record) => (record.estado_operativo || "pending") === key && (!printFilter || (printFilter === "printed") === isPrinted(record)));
    return { key, label: etapa, total: scoped.length, parts: [{ key: "total", label: etapa, value: scoped.length, color: PRINT_ACCENT }] };
  }).filter((row) => row.total);
  const pageCount = !visible.length ? 0 : template === "batch_list" ? 1 : visible.length;
  const hasFilters = Boolean(printFilter || etapaFilter);
  const hojas = useMemo(() => (visible.length ? hojasDe(template, visible) : []), [template, records, printFilter, etapaFilter]); // eslint-disable-line react-hooks/exhaustive-deps
  const print = async () => { setOcupado(true); try { await onImprimir(template, visible); } finally { setOcupado(false); } };
  return <div className="cl-print-layout">
    <section className="cl-print-top" aria-label="Formato y selección para imprimir">
      <div className="cl-print-formats" role="radiogroup" aria-label="Formato del documento">
        {templates.map(([key, title, detail]) => <button type="button" role="radio" aria-checked={template === key} key={key} className={template === key ? "is-active" : ""} title={detail} onClick={() => select(key)}><span className="cl-print-format-icon"><Icon name={TEMPLATE_ICONS[key] || "print"} /></span><strong>{title}</strong></button>)}
      </div>
      <div className="cl-print-charts">
        <div className="cl-banco-chart">
          <header><h3>Estado de impresión</h3><p>Toca para filtrar la vista previa</p></header>
          <div className="cl-banco-donut-row">
            <DonutChart size={120} label="Fichas por estado de impresión" centerCaption="seleccionadas" selected={printFilter} onSelect={setPrintFilter} segments={PRINT_STATES.map(([key, title, color]) => ({ key, label: title, color, value: key === "printed" ? printedCount : records.length - printedCount }))} />
            <MeterLegend selected={printFilter} onSelect={setPrintFilter} renderIcon={(item) => <Icon name={item.icon} />} items={PRINT_STATES.map(([key, title, color, icon]) => ({ key, label: title, color, icon, value: key === "printed" ? printedCount : records.length - printedCount }))} />
          </div>
        </div>
        <div className="cl-banco-chart">
          <header><h3>Por etapa</h3><p>{etapaFilter ? <button type="button" className="cl-scope-clear" onClick={() => setEtapaFilter("")}>Ver todas las etapas</button> : "Toca una etapa para filtrar"}</p></header>
          <StackedBars label="Fichas seleccionadas por etapa" selected={etapaFilter} onSelect={setEtapaFilter} rows={etapaRows} emptyText="Sin fichas seleccionadas" />
        </div>
        <aside className="cl-print-summary">
          <span className="cl-kicker">Listo para imprimir</span>
          <strong><CountUp value={pageCount} /></strong>
          <span>{pageCount === 1 ? "página" : "páginas"} · {label}</span>
          <button type="button" className="cl-primary" disabled={!visible.length || ocupado} aria-busy={ocupado} onClick={print}><Icon name="print" />{ocupado ? "Preparando…" : `Imprimir ${visible.length || ""}`}</button>
          <div>
            {hasFilters ? <button type="button" className="cl-quiet" onClick={() => { setPrintFilter(""); setEtapaFilter(""); }}><Icon name="filter" />Quitar filtros</button> : null}
            {records.length ? <button type="button" className="cl-quiet" onClick={onClearSelection}><Icon name="close" />Vaciar</button> : null}
            <button type="button" className="cl-quiet" onClick={onGoFichas}><Icon name="records" />Elegir fichas</button>
          </div>
        </aside>
      </div>
    </section>
    <section className="cl-print-preview"><header><div><span className="cl-kicker">Vista previa</span><h2>{label}</h2><p>{records.length ? `${visible.length} de ${records.length} fichas · ${helper}` : helper}</p></div></header>
      <div className="cl-print-pages">{visible.length ? <>{hojas.map((hoja, i) => <HojaEnPantalla key={`${template}-${visible[i]?.id}`} doc={hoja} encajar />)}{template !== "batch_list" && visible.length > EN_PANTALLA ? <p className="cl-print-mas">Aquí ves las primeras {EN_PANTALLA}. Al imprimir salen las {visible.length}.</p> : null}</> : <div className="cl-print-empty"><Icon name="print" /><h3>{records.length ? "Ninguna ficha con estos filtros" : "Sin fichas seleccionadas"}</h3><p>{records.length ? "Quita un filtro de los gráficos para ver el resto." : "Vuelve a Fichas y marca los expedientes que deseas imprimir."}</p>{!records.length ? <button type="button" className="cl-primary" onClick={onGoFichas}><Icon name="records" />Ir a Fichas</button> : null}</div>}</div>
    </section></div>;
}
