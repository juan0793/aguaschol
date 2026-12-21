import CobranzaTab from "./tabs/CobranzaTab";
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import LiveNumber from "../../components/micro/LiveNumber";
import { formatCurrency } from "../../utils/formatting";
import { formatDateTime } from "../../utils/datesAndBusiness";
import { ATAJOS_COMBINACION } from "./utils/serviceTable";
import { useFiltro } from "./useVistaConsulta";
import ServicesTab from "./tabs/ServicesTab";
import ServicioTab from "./tabs/ServicioTab";
import ResumenTab from "./tabs/ResumenTab";
import BarriosTab from "./tabs/BarriosTab";
import ListadoTab from "./tabs/ListadoTab";
import ComparativoTab from "./tabs/ComparativoTab";
import "../../components/ds/design-system.css";
import "./requests.css";

// Consultas del padrón maestro, agrupadas como el resto de consultas del sistema:
// las de servicios (todos, uno solo y el resumen con totales), los listados (barrios
// y abonados por categoría —comercios, salud, educación…—, sin totales de la empresa)
// y el cruce con Alcaldía.
const CONSULTAS = [
  ["Servicios", [
    ["todos", "Todos los servicios", "water"],
    ["servicio", "Por servicio", "sewer"],
    ["resumen", "Resumen de servicios", "barChart"]
  ]],
  ["Listados", [
    ["barrios", "Barrios", "map"],
    ["abonados", "Negocios y categorías", "users"]
  ]],
  ["Cruces", [
    ["comparativo", "Alcaldía vs Aguas", "activity"]
  ]]
];

const money = (value) => formatCurrency(Number(value) || 0);

export default function PadronRequestsWorkspace({ model }) {
  const local = useRef({});
  const memoria = model.vistasConsultas ?? local.current;
  const [tab, setTab] = useFiltro(memoria, "tab", "todos");
  const [revision, renovar] = useState(0);
  const nav = useRef(null);
  const destino = model.cobranza?.destino;
  useLayoutEffect(() => {
    if (!destino) return;
    if (destino.tab) { setTab(destino.tab); model.cobranza.consumir(); return; }
    memoria.cobranza = { vista: destino.vista };
    setTab("cobranza");
    renovar(n => n + 1);
    model.cobranza.consumir();
  }, [destino]);
  useLayoutEffect(() => { model.cobranza?.onTab?.(tab); }, [tab]);
  useLayoutEffect(() => {
    const barra = nav.current;
    const activo = barra.querySelector('[aria-selected="true"]');
    if (barra.scrollWidth > barra.clientWidth && activo) {
      const caja = barra.getBoundingClientRect();
      const boton = activo.getBoundingClientRect();
      if (boton.left < caja.left || boton.right > caja.right) {
        barra.scrollLeft += boton.left - caja.left - (caja.width - boton.width) / 2;
      }
    }
  }, [tab]);

  function moverPestana(event) {
    if (event.altKey || event.ctrlKey || event.metaKey) return;
    const botones = [...nav.current.querySelectorAll('[role="tab"]')];
    const i = botones.indexOf(event.target);
    if (i < 0) return;
    const n = botones.length;
    const destino = { ArrowLeft: (i + n - 1) % n, ArrowRight: (i + 1) % n, Home: 0, End: n - 1 }[event.key];
    if (!Number.isInteger(destino)) return;
    event.preventDefault();
    botones[destino].focus();
    botones[destino].click();
  }

  function irA(key) {
    let destino = "todos";
    let filtros = {};
    if (key === "barrios") destino = "barrios";
    else if (key === "deuda") filtros = { view: "deuda", sort: { key: "deuda", dir: "desc" } };
    else if (key === "sin-alc" || key === "sin-agua") {
      destino = "servicio";
      const atajo = key === "sin-alc" ? "agua-sin-alc" : "alc-sin-agua";
      filtros.combinacion = ATAJOS_COMBINACION.find(item => item.key === atajo).combinacion;
    }
    memoria[destino] = filtros;
    setTab(destino);
    renovar(n => n + 1);
  }
  const vista = memoria[tab] ??= {};
  const { serviceData, serviceReport } = model;
  const loading = model.loadingServices;
  // Cifras del padrón como una línea de libro contable, no como tarjetas: la
  // tabla de abajo es la que manda.
  const figures = [
    { key: "usuarios", label: "usuarios en el padrón", value: serviceData.totalRecords },
    { key: "barrios", label: "barrios con usuarios", value: serviceReport?.summary?.total_barrios ?? 0 },
    { key: "deuda", label: `de deuda en ${Number(serviceData.deuda.deudores || 0).toLocaleString("es-HN")} cuentas`, value: serviceData.deuda.total || 0, format: money },
    { key: "sin-alc", label: "con agua y sin alcantarillado", value: serviceData.profiles.water_without_sewer ?? 0 },
    { key: "sin-agua", label: "con alcantarillado y sin agua", value: serviceData.profiles.sewer_without_water ?? 0 }
  ];

  return <section className={"pq-workspace" + (tab === "cobranza" ? " is-cobranza" : "")}>
    <div className="pq-sheet">
      {/* Cobranza trae su propio resumen y su botón de actualizar. */}
      {tab === "cobranza" && model.cobranza ? <h1 className="pq-oculto">Cobranza</h1> : <header className="pq-header">
        <h1>Consultas del padrón</h1>
        <button type="button" className="pq-btn pq-refresh" onClick={() => { model.onRefresh(); model.cobranza?.refrescar(); }} disabled={loading} aria-label={loading ? "Actualizando…" : "Actualizar datos"}><Icon name="refresh" className={loading ? "ds-icon-spin" : ""} /><span className="pq-btn-label">{loading ? "Actualizando…" : "Actualizar datos"}</span></button>
        {/* Una sola línea de estado. El nombre técnico del lote FoxPro no le dice nada a
            quien consulta: queda en la ayuda emergente. */}
        <p className="pq-source">
          <span className={`pq-status ${loading ? "is-loading" : model.loadError ? "is-error" : ""}`.trim()} role="status" title={`Fuente: ${serviceReport?.source?.file_name || "Padrón maestro"}`}><i aria-hidden="true" /><span>{loading ? "Leyendo el padrón…" : model.loadError ? "Sin datos del padrón" : serviceReport?.source?.updated_at ? <>Padrón actualizado el <b>{formatDateTime(serviceReport.source.updated_at)}</b></> : "Padrón al día"}</span></span>
        </p>
        <dl className="pq-ledger" aria-label="Resumen del padrón">
          {figures.map((figure) => <div key={figure.key} className="pq-figure">
            <dt><button type="button" className="pq-atajo" onClick={() => irA(figure.key)}
              aria-label={`Ver ${Number(figure.value || 0).toLocaleString("es-HN")} ${figure.label}`}>{figure.label}</button></dt>
            <LiveNumber as="dd" value={figure.value} format={figure.format} flash=".pq-figure" />
          </div>)}
        </dl>
      </header>}

      {model.loadError ? <div className="pq-alert" role="alert">
        <Icon name="warning" />
        <div><strong>No se pudo leer el padrón maestro</strong><p>{model.loadError.replace(/\.?$/, ".")} Los totales no reflejan la base de datos.</p></div>
        <button type="button" className="pq-btn" onClick={model.onRefresh} disabled={loading}><Icon name="refresh" />Reintentar</button>
      </div> : null}

      <nav ref={nav} onKeyDown={moverPestana} className="pq-tabs" role="tablist" aria-label="Consultas del padrón">
        {CONSULTAS.map(([grupo, consultas]) => <div key={grupo} className="pq-tabs-group" role="presentation">
          <span aria-hidden="true">{grupo}</span>
          {(grupo === "Servicios" && model.cobranza ? [["cobranza", "Cobranza", "records"], ...consultas] : consultas).map(([key, label, icon]) => <button key={key} type="button" role="tab" tabIndex={tab === key ? 0 : -1} aria-selected={tab === key} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}><Icon name={icon} />{label}</button>)}
        </div>)}
      </nav>
      {tab === "cobranza" && model.cobranza && <CobranzaTab key={revision} model={model} vista={vista} />}
      {tab === "todos" ? <ServicesTab key={revision} vista={vista} model={model} /> : null}
      {tab === "servicio" ? <ServicioTab key={revision} vista={vista} model={model} /> : null}
      {tab === "resumen" ? <ResumenTab model={model} /> : null}
      {tab === "barrios" ? <BarriosTab key={revision} vista={vista} model={model} /> : null}
      {tab === "abonados" ? <ListadoTab model={model} /> : null}
      {tab === "comparativo" ? <ComparativoTab model={model} /> : null}
    </div>
  </section>;
}
