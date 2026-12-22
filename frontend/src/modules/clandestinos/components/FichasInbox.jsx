import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import ExpedienteClave from "../../../components/ExpedienteClave";
import SpringCheck from "../../../components/micro/SpringCheck";
import { getOpenRecordDeadlineMeta, getRecordDeadlineMeta } from "../../../utils/records";
import { TableSkeleton } from "../../../components/ds/Skeleton";
import { ETAPA_TONOS } from "../etapas";
import { congelarAltura, soltarAltura } from "../alturaSuave";
import { diaLocal, etiquetaPeriodo, periodoDe } from "../periodos";
import RitmoTrabajo from "./RitmoTrabajo";
import "../styles/fichasBandeja.css";

// Nombre de cada etapa en la lista: el mismo de las pestañas, en singular.
const ETAPA_FILA = { draft: "Borrador", pending: "Por visitar", visit: "En visita", confirmed: "Aviso pendiente", regularization: "En seguimiento", regularized: "Cerrada", discarded: "Descartada" };
const STATE_OPTIONS = { draft: "Borrador · completar datos", pending: "Pendiente · programar visita", visit: "Visita · registrar hallazgos", confirmed: "Confirmada · preparar aviso", regularization: "Regularización · dar seguimiento", regularized: "Regularizada · caso cerrado", discarded: "Descartada · no procede" };
const FLOW_GUIDE = [
  ["Preparar ficha", "Completar datos y validar padrones"],
  ["Realizar visita", "Registrar hallazgos y evidencias"],
  ["Confirmar caso", "Revisar que sí corresponde"],
  ["Entregar aviso", "Editar fechas, texto y firma"],
  ["Cerrar seguimiento", "Marcar regularizada o descartar"]
];
const ALERT_FOCUS_KEY = "aguas.clandestinos.focus";
const ETAPAS = [["draft","Borradores","edit"],["pending","Por visitar","calendar"],["visit","En visita","map"],["confirmed","Aviso pendiente","mail"],["regularization","En seguimiento","history"],["regularized","Cerradas","success"],["discarded","Descartadas","archive"]];
// Servicios como partes que no se repiten (suman el total) y, aparte, los dos totales por servicio.
const SERVICIO_PARTES = [["ambos", "Ambos servicios", "#1465d9"], ["solo_aguas_residuales", "Solo aguas residuales", "#0b3f73"], ["solo_agua", "Solo agua potable", "#8db6e6"], ["ninguno", "Sin conexión declarada", "#c4cad0"]];
const SERVICIO_TOTALES = [["agua_potable", "Agua potable", "water"], ["aguas_residuales", "Aguas negras / residuales", "sewer"]];
const CRITICOS = ["warning", "due", "overdue"];
const fichas = (n) => `${n.toLocaleString("es-HN")} ${n === 1 ? "ficha" : "fichas"}`;
const pct = (value, total) => (total ? Math.round((value / total) * 100) : 0);
const fechaCorta = (value, conDia = false) => {
  const fecha = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(fecha.getTime())) return "";
  const mismoAnio = fecha.getFullYear() === new Date().getFullYear();
  return fecha.toLocaleDateString("es-HN", { ...(conDia ? { weekday: "short" } : {}), day: "numeric", month: "short", ...(mismoAnio ? {} : { year: "numeric" }) }).replace(/\./g, "").replace(",", "");
};
const habiles = (n) => `${n} ${n === 1 ? "día hábil" : "días hábiles"}`;
// Plazo en dos líneas: qué pasa (con color de dato) y de dónde sale la fecha.
const lecturaPlazo = (meta) => {
  const dias = Number(meta.days);
  const restante = meta.statusKey === "overdue" ? `hace ${habiles(Math.abs(dias))}` : meta.statusKey === "due" ? "último día hábil" : Number.isFinite(dias) ? habiles(dias) : "";
  const fuente = meta.source === "aviso" ? "Aviso" : "Levantamiento";
  return { titulo: meta.label, restante, detalle: `${fuente} · ${meta.deadlineDate ? fechaCorta(meta.deadlineDate, true) : meta.deadlineLabel}` };
};

export default function FichasInbox({ model, selectedIds, onToggle, onToggleVisible, onSelectAll, onClearSelection, onCompare, onPrintSummary, onOpenLote = null, comparison, bulkLoading, onOpen, onNew, onRapida = null, canCreate = false, readOnly = false }) {
  // Con fichas marcadas y la barra de lote fuera de la vista, sale una barra
  // flotante abajo (como en el Banco) para no tener que subir a buscar las acciones.
  const [bulkNode, setBulkNode] = useState(null);
  const [bulkVisible, setBulkVisible] = useState(true);
  useEffect(() => {
    if (!bulkNode || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver(([entry]) => setBulkVisible(entry.isIntersecting), { threshold: 0 });
    observer.observe(bulkNode);
    return () => observer.disconnect();
  }, [bulkNode]);
  const [alertsOnly, setAlertsOnly] = useState(() => sessionStorage.getItem(ALERT_FOCUS_KEY) === "alerts");
  const barrios = [...new Set(model.items.map((item) => item.barrio_colonia).filter(Boolean))].sort();
  const comparisons = new Map((comparison?.rows || []).map((item) => [String(item.id), item]));
  // Plazo de cada fila visible (también de las cerradas, que muestran su fecha).
  const deadlineById = useMemo(() => new Map([...(model.plazos?.items || []), ...model.items].map((item) => [String(item.id), getRecordDeadlineMeta(item)])), [model.items, model.plazos]);
  // La alerta cuenta toda la bandeja con los filtros actuales, no solo esta página,
  // y deja fuera lo cerrado: así coincide con el Tablero. Mientras llega, no se muestra.
  const alertMeta = useMemo(() => new Map((model.plazos?.items || []).map((item) => [String(item.id), getOpenRecordDeadlineMeta(item)])), [model.plazos]);
  const alertItems = useMemo(() => (model.plazos ? model.plazos.items.filter((item) => CRITICOS.includes(alertMeta.get(String(item.id))?.statusKey)) : null), [alertMeta, model.plazos]);
  const overdueCount = (alertItems || []).filter((item) => alertMeta.get(String(item.id))?.statusKey === "overdue").length;
  const alertTotal = alertItems?.length || 0;
  const alertTitle = overdueCount
    ? `${overdueCount} ${overdueCount === 1 ? "ficha vencida" : "fichas vencidas"}`
    : `${alertTotal} ${alertTotal === 1 ? "ficha próxima" : "fichas próximas"} a vencer`;
  const alertDetail = overdueCount
    ? `Revisa el plazo y registra la siguiente acción para poner${alertTotal === 1 ? "la" : "las"} al día.`
    : `Quedan dos días hábiles o menos para atender${alertTotal === 1 ? "la" : "las"}.`;
  const esperandoPlazos = alertsOnly && !alertItems;
  const visibleItems = alertsOnly ? alertItems || [] : model.items;
  const allVisibleSelected = Boolean(visibleItems.length && visibleItems.every((item) => selectedIds.has(String(item.id))));
  const serviceStats = model.service_stats || {};
  const serviceTotal = Number(serviceStats.total || model.total || 0);
  useEffect(() => { sessionStorage.removeItem(ALERT_FOCUS_KEY); }, []);

  // Marca que se desliza hasta la etapa activa: el cambio se ve en el acto,
  // antes de que lleguen las filas.
  const etapasRef = useRef(null);
  const [marca, setMarca] = useState(null);
  useLayoutEffect(() => {
    const medir = () => {
      const activo = etapasRef.current?.querySelector("button.is-active");
      setMarca(activo ? { left: activo.offsetLeft, top: activo.offsetTop + activo.offsetHeight - 2, width: activo.offsetWidth } : null);
    };
    medir();
    addEventListener("resize", medir);
    return () => removeEventListener("resize", medir);
  }, [model.filters.state, model.counts]);
  // Etapa bajo el cursor: enciende su tramo en la franja del proceso.
  const [etapaFoco, setEtapaFoco] = useState(null);
  // En el teléfono las etapas se deslizan; el borde derecho se desvanece hasta llegar al final.
  const [etapasAlFinal, setEtapasAlFinal] = useState(false);

  const hayFiltros = Boolean(model.filters.query || model.filters.state || model.filters.barrio || alertsOnly);
  const buscando = Boolean(model.filters.query.trim());
  const inboxRef = useRef(null);
  const alturaFija = useRef(0);
  useLayoutEffect(() => {
    const inbox = inboxRef.current;
    if (!inbox || inbox.dataset.alturaSuave) return;
    if (!buscando) { alturaFija.current = 0; inbox.style.minHeight = ""; return; }
    // Se guarda la mayor altura vista durante la búsqueda y se usa como piso.
    alturaFija.current = Math.max(alturaFija.current, inbox.offsetHeight);
    inbox.style.minHeight = `${alturaFija.current}px`;
  });
  // Al cambiar de etapa, página o filtro la bandeja conserva su alto hasta que
  // llegan las filas nuevas y luego se ajusta con una transición: la página no salta.
  const cambiarVista = (cambio) => { congelarAltura(inboxRef.current); cambio(); };
  const vistaLista = model.viewKey === model.requestKey && !model.loading;
  useLayoutEffect(() => { if (vistaLista || model.error) soltarAltura(inboxRef.current); }, [vistaLista, model.error, model.viewKey, alertsOnly]);
  const [guia, setGuia] = useState(false);
  // Total de expedientes en todas las etapas (con la búsqueda y el barrio
  // aplicados): es la referencia del "7 de 55" del encabezado.
  const totalExpedientes = Object.values(model.counts || {}).reduce((sum, value) => sum + Number(value || 0), 0);
  const etapaActiva = ETAPAS.find(([key]) => key === model.filters.state);
  const quitarTodo = () => cambiarVista(() => { model.filters.clear(); setAlertsOnly(false); });
  const elegirEtapa = (key) => cambiarVista(() => { setAlertsOnly(false); model.filters.setState(model.filters.state === key ? "" : key); });

  // Franja del proceso: un tramo por etapa, proporcional a sus fichas, y la frase que la lee.
  const tramos = ETAPAS.map(([key, label]) => ({ key, label, total: Number(model.counts?.[key] || 0) })).filter((tramo) => tramo.total);
  const mayor = [...tramos].filter((tramo) => tramo.key !== "regularized").sort((a, b) => b.total - a.total)[0];
  const cerradas = Number(model.counts?.regularized || 0);
  const lecturaFlujo = totalExpedientes ? [mayor ? `${pct(mayor.total, totalExpedientes)} % ${mayor.label.toLowerCase()}` : null, `${pct(cerradas, totalExpedientes)} % cerradas`].filter(Boolean).join(" · ") : "";

  // Listado agrupado por el mismo periodo del ritmo (día, semana, mes o año de levantamiento).
  // Las filas ya vienen ordenadas por fecha de levantamiento, de la más reciente a la más vieja.
  const granularidad = model.granularidad || "dia";
  const hoy = model.ritmo?.hoy || diaLocal(new Date());
  const grupos = useMemo(() => {
    const lista = [];
    for (const item of visibleItems) {
      const periodo = periodoDe(item.created_at, granularidad);
      const ultimo = lista[lista.length - 1];
      if (ultimo && ultimo.periodo === periodo) ultimo.items.push(item);
      else lista.push({ periodo, items: [item] });
    }
    return lista;
  }, [granularidad, visibleItems]);
  // Total del periodo según el ritmo (todas las páginas); si el periodo queda fuera de la serie, lo de esta página.
  const totalesPeriodo = useMemo(() => new Map((model.ritmo?.granularidad === granularidad ? model.ritmo.serie : []).map((punto) => [punto.periodo, punto.total])), [granularidad, model.ritmo]);
  const totalGrupo = (periodo, enPagina) => {
    const total = totalesPeriodo.get(periodo);
    return total && total > enPagina ? `${fichas(total)} · ${enPagina} en esta página` : fichas(total || enPagina);
  };
  const seleccion = selectedIds.size;
  const primarioLote = onOpenLote ? "is-secondary" : "is-primary";

  return <section ref={inboxRef} className={`fb${seleccion && !bulkVisible ? " is-selecting" : ""}`} aria-label="Bandeja de trabajo de fichas">
    {/* Encabezado: qué se ve (etapa, cuántas de cuántas, filtros removibles) y, en la misma
        fila, el buscador y el barrio. */}
    <header className="fb-head">
      <div className="fb-title">
        <h2>{alertsOnly ? "Con plazo crítico" : etapaActiva ? etapaActiva[1] : "Expedientes"}</h2>
        <p className="fb-scope" aria-live="polite">
          <span>{alertsOnly ? (alertItems ? `${fichas(alertTotal)}${model.plazos?.parcial ? " entre las más recientes" : ""}` : "Cargando…") : etapaActiva ? `${model.total} de ${totalExpedientes} expedientes` : `${model.total} ${model.total === 1 ? "expediente" : "expedientes"}`}</span>
          {model.filters.barrio ? <span className="fb-chip">{model.filters.barrio}<button type="button" onClick={() => cambiarVista(() => model.filters.setBarrio(""))} aria-label={`Quitar el barrio ${model.filters.barrio}`}><Icon name="close" /></button></span> : null}
          {model.filters.query.trim() ? <span className="fb-chip">“{model.filters.query.trim()}”<button type="button" onClick={() => model.filters.setQuery("")} aria-label="Quitar la búsqueda"><Icon name="close" /></button></span> : null}
          {hayFiltros ? <button type="button" className="fb-link" onClick={quitarTodo}>Ver todas</button> : null}
        </p>
      </div>
      <div className="fb-filters">
        <label className="fb-field fb-search"><span>Buscar ficha</span><span className="fb-input"><Icon name="search" /><input type="search" value={model.filters.query} onChange={(event) => model.filters.setQuery(event.target.value)} placeholder="Clave, abonado o barrio" /></span></label>
        <label className="fb-field fb-barrio"><span>Barrio</span><span className="fb-input is-select"><select value={model.filters.barrio} onChange={(event) => { const value = event.target.value; cambiarVista(() => model.filters.setBarrio(value)); }}><option value="">Todos</option>{barrios.map((item) => <option key={item}>{item}</option>)}</select><Icon name="chevronDown" /></span></label>
      </div>
      <div className="fb-head-actions">
        <button type="button" className="fb-btn is-quiet" aria-expanded={guia} aria-controls="fb-guia" onClick={() => setGuia((actual) => !actual)}><Icon name="clipboard" /><span>Guía<span className="fb-hide-sm"> del proceso</span></span></button>
        {canCreate && onRapida ? <button type="button" className="fb-btn" onClick={onRapida} title="Crear varias fichas de una lista en papel"><Icon name="records" /><span>Ficha rápida</span></button> : null}
        {canCreate ? <button type="button" className="fb-btn is-primary" onClick={onNew}><Icon name="plus" />Nueva ficha</button> : null}
      </div>
    </header>
    {guia ? <ol className="fb-guide" id="fb-guia" aria-label="Proceso recomendado para una ficha clandestina">{FLOW_GUIDE.map(([title, detail], index) => <li key={title}><span aria-hidden="true">{index + 1}</span><div><strong>{title}</strong><small>{detail}</small></div></li>)}</ol> : null}

    {/* Etapas: columnas del proceso con su tono y su cifra; Descartadas aparte. Debajo, la
        franja proporcional que dice dónde está el trabajo. Al pasar el cursor se adelanta la consulta. */}
    <div className="fb-stages-wrap">
      <div className={`fb-stages${etapasAlFinal ? " is-end" : ""}`} role="group" aria-label="Filtrar por etapa" ref={etapasRef} onPointerLeave={() => setEtapaFoco(null)} onScroll={(event) => { const el = event.currentTarget; setEtapasAlFinal(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4); }}>
        {ETAPAS.map(([key, label]) => <button type="button" key={key} aria-pressed={model.filters.state === key} className={[model.filters.state === key ? "is-active" : "", key === "discarded" ? "is-aside" : "", !model.counts?.[key] ? "is-zero" : ""].filter(Boolean).join(" ") || undefined} title={STATE_OPTIONS[key]} onPointerEnter={() => { setEtapaFoco(key); model.prefetchState?.(key); }} onFocus={() => { setEtapaFoco(key); model.prefetchState?.(key); }} onBlur={() => setEtapaFoco(null)} onClick={() => elegirEtapa(key)}>
          <span className="fb-stage-name"><i style={{ background: ETAPA_TONOS[key] }} aria-hidden="true" />{label}</span>
          <strong>{(model.counts?.[key] || 0).toLocaleString("es-HN")}</strong>
        </button>)}
        {marca ? <i className="fb-stages-mark" aria-hidden="true" style={{ transform: `translate(${marca.left}px, ${marca.top}px) scaleX(${marca.width / 100})` }} /> : null}
      </div>
      {totalExpedientes ? <div className="fb-flow">
        <div className={`fb-flow-bar${etapaFoco || model.filters.state ? " is-pointing" : ""}`} aria-hidden="true">
          {tramos.map((tramo) => <span key={tramo.key} className={(etapaFoco || model.filters.state) === tramo.key ? "is-on" : undefined} style={{ flexGrow: tramo.total, background: ETAPA_TONOS[tramo.key] }} />)}
        </div>
        <p className="fb-flow-read">{lecturaFlujo}</p>
      </div> : null}
    </div>

    {/* Panorama: ritmo de levantamiento y servicios, en una banda baja para que la lista suba. */}
    <div className="fb-panorama">
      <RitmoTrabajo ritmo={model.ritmo} granularidad={granularidad} onGranularidad={(value) => model.setGranularidad?.(value)} barrioActivo={model.filters.barrio} onBarrio={(value) => cambiarVista(() => model.filters.setBarrio(value))} />
      {/* Siempre visible (en ceros si no hay fichas) para que el alto no cambie entre etapas. */}
      <section className="fb-servicios" aria-labelledby="fb-servicios-title">
        <header className="fb-block-head"><h3 id="fb-servicios-title">Servicios registrados</h3><p>{serviceTotal ? `Sobre ${fichas(serviceTotal)} con los filtros actuales` : "Sin fichas para resumir"}</p></header>
        <div className="fb-serv-bar" role="img" aria-label={SERVICIO_PARTES.map(([key, label]) => `${label}: ${Number(serviceStats[key] || 0)}`).join(", ")}>
          {serviceTotal ? SERVICIO_PARTES.map(([key, , color]) => Number(serviceStats[key] || 0) ? <span key={key} style={{ flexGrow: Number(serviceStats[key] || 0), background: color }} /> : null) : null}
        </div>
        <dl className="fb-serv-parts">
          {SERVICIO_PARTES.map(([key, label, color]) => { const value = Number(serviceStats[key] || 0); return <div key={key} className={value ? undefined : "is-zero"}><dt><i style={{ background: color }} aria-hidden="true" />{label}</dt><dd><strong>{value}</strong><span>{pct(value, serviceTotal)} %</span></dd></div>; })}
        </dl>
        <dl className="fb-serv-totals">
          {SERVICIO_TOTALES.map(([key, label, icon]) => { const value = Number(serviceStats[key] || 0); return <div key={key}><dt><Icon name={icon} />{label}</dt><dd><strong>{value}</strong><span>{pct(value, serviceTotal)} %</span></dd></div>; })}
        </dl>
      </section>
    </div>

    {/* Barra de lote: lo que hay que mandar. Seleccionar, ver lo que vence y lanzar el lote,
        justo encima de la lista. */}
    <div ref={setBulkNode} className={`fb-lote cl-bulk-actions${seleccion ? " is-active" : ""}`}>
      <div className="fb-lote-pick">
        <button type="button" className="fb-btn" onClick={onSelectAll} disabled={bulkLoading || !model.total}><Icon name="clipboard" />Seleccionar todas ({model.total})</button>
        {alertTotal ? <button type="button" className={`fb-plazos${overdueCount ? " is-overdue" : ""}${alertsOnly ? " is-on" : ""}`} aria-pressed={alertsOnly} title={alertDetail} onClick={() => cambiarVista(() => setAlertsOnly((current) => !current))}>
          <Icon name="warning" />
          <span><strong>{alertsOnly ? `Mostrando ${alertTitle.toLowerCase()}` : alertTitle}</strong><small>{alertDetail}</small></span>
          <em>{alertsOnly ? "Ver todas" : "Revisar ahora"}<Icon name={alertsOnly ? "close" : "arrowRight"} /></em>
        </button> : null}
      </div>
      {seleccion ? <div className="fb-lote-actions" role="region" aria-label="Acciones de la selección">
        <span className="fb-lote-count" aria-live="polite"><strong>{seleccion}</strong> {seleccion === 1 ? "seleccionada" : "seleccionadas"}</span>
        <button type="button" className="fb-btn is-quiet" onClick={onClearSelection}><Icon name="close" />Limpiar</button>
        <span className="fb-lote-sep" aria-hidden="true" />
        <button type="button" className="fb-btn" onClick={onCompare} disabled={bulkLoading}><Icon name="search" />{bulkLoading ? "Procesando…" : "Comparar con Alcaldía"}</button>
        <button type="button" className={`fb-btn ${primarioLote}`} disabled={readOnly} onClick={onPrintSummary}><Icon name="clipboard" />Imprimir resumen</button>
        {onOpenLote ? <button type="button" className="fb-btn is-primary" data-lote-open onClick={onOpenLote} disabled={bulkLoading}><Icon name="print" />Avisos y fichas técnicas</button> : null}
      </div> : <p className="fb-lote-hint">{onOpenLote ? "Marca fichas para darles plazo e imprimir avisos y fichas técnicas de una vez." : "Marca fichas para compararlas o imprimir un resumen."}</p>}
    </div>
    {seleccion && !bulkVisible ? <div className="cl-banco-float cl-fichas-float fb-float" role="region" aria-label="Acciones de la selección">
      <span className="cl-banco-selcount"><strong>{seleccion}</strong> {seleccion === 1 ? "seleccionada" : "seleccionadas"}</span>
      <button type="button" className="fb-btn is-quiet" onClick={onClearSelection}><Icon name="close" />Limpiar</button>
      <button type="button" className="fb-btn" onClick={onCompare} disabled={bulkLoading}><Icon name="search" />{bulkLoading ? "Procesando…" : "Comparar con Alcaldía"}</button>
      <button type="button" className={`fb-btn ${primarioLote}`} disabled={readOnly} onClick={onPrintSummary}><Icon name="clipboard" />Imprimir resumen</button>
      {onOpenLote ? <button type="button" className="fb-btn is-primary" onClick={onOpenLote} disabled={bulkLoading}><Icon name="print" />Avisos y fichas técnicas</button> : null}
    </div> : null}
    {comparison?.summary ? <p className="fb-compare"><strong>{comparison.summary.total} comparadas con Alcaldía</strong><span>En ambos: <b>{comparison.summary.both}</b></span><span className={comparison.summary.alcaldia_only ? "is-warn" : undefined}>Solo Alcaldía: <b>{comparison.summary.alcaldia_only}</b></span><span>Solo Aguas: <b>{comparison.summary.aguas_only}</b></span><span>En ninguno: <b>{comparison.summary.neither}</b></span></p> : null}
    {model.apiFetch && <ExpedienteClave clave={model.filters.query} apiFetch={model.apiFetch}/>}
    {model.error ? <p className="fb-error" role="alert"><Icon name="warning" />{model.error}</p> : null}

    <div className={`fb-table-wrap${model.refreshing ? " is-refreshing" : ""}`} aria-busy={model.loading || model.refreshing}>
      {model.refreshing ? <span className="fb-progress" role="status" aria-label="Actualizando fichas" /> : null}
      <table className="fb-table">
        <thead><tr>
          <th className="fb-c-check"><SpringCheck checked={allVisibleSelected} onChange={() => onToggleVisible(visibleItems)} ariaLabel="Seleccionar las fichas visibles" /></th>
          <th className="fb-c-clave">Inmueble / titular</th>
          <th className="fb-c-resp">Responsable</th>
          <th className="fb-c-barrio">Barrio</th>
          <th className="fb-c-etapa">Etapa</th>
          <th className="fb-c-plazo">Plazo</th>
          <th className="fb-c-print">Impresión</th>
          <th className="fb-c-padron">Padrones</th>
          <th className="fb-c-go"><span className="fb-sr">Abrir</span></th>
        </tr></thead>
        <tbody key={model.viewKey || "inicial"} className="fb-rows">
          {model.loading || esperandoPlazos ? <TableSkeleton columns={9} label="Cargando fichas…" /> : visibleItems.length ? grupos.map(({ periodo, items: filas }) => [
            <tr key={`grupo-${periodo}`} className="fb-group"><th colSpan="9" scope="colgroup"><span>{etiquetaPeriodo(periodo, granularidad, hoy)}</span><small>{totalGrupo(periodo, filas.length)}</small></th></tr>,
            ...filas.map((item) => {
              const id = String(item.id);
              const match = comparisons.get(id);
              const deadline = deadlineById.get(id);
              const plazo = deadline ? lecturaPlazo(deadline) : null;
              const etapa = item.estado_operativo || "pending";
              const marcada = selectedIds.has(id);
              return <tr key={item.id} className={[marcada ? "is-selected" : "", CRITICOS.includes(deadline?.statusKey) ? "is-critical" : ""].filter(Boolean).join(" ") || undefined}>
                <td className="fb-c-check"><SpringCheck checked={marcada} onChange={() => onToggle(item)} ariaLabel={`Seleccionar ${item.clave_catastral}`} /></td>
                <td className="fb-c-clave"><button type="button" className="fb-clave" onClick={() => onOpen(item)}>
                  <strong>{item.clave_catastral}</strong>
                  <span className="fb-titular" title={item.nombre_catastral||item.inquilino}>{item.nombre_catastral||item.inquilino||"Sin titular"}</span>
                  <span>{item.abonado?"Abonado "+item.abonado:"Sin abonado"}</span>
                  {item.reclamos_abiertos>0 && <span className="fb-reclamo">Reclamos sin cerrar · {item.reclamos_abiertos}</span>}
                  <span className="fb-row-meta">{item.barrio_colonia || "Sin ubicación"}</span>
                </button></td>
                <td className="fb-c-resp"><span className={item.levantamiento_datos ? "fb-person" : "fb-muted"}>{item.levantamiento_datos || "Sin asignar"}</span></td>
                <td className="fb-c-barrio">{item.barrio_colonia || <span className="fb-muted">Sin ubicación</span>}</td>
                <td className="fb-c-etapa"><span className="fb-etapa"><i style={{ background: ETAPA_TONOS[etapa] || ETAPA_TONOS.pending }} aria-hidden="true" />{ETAPA_FILA[etapa] || "Por visitar"}</span></td>
                <td className="fb-c-plazo">{plazo ? <span className={`fb-plazo is-${deadline.statusKey}`} title={`${deadline.helper} · ${deadline.deadlineLabel}`}><strong>{deadline.statusKey === "overdue" ? <Icon name="warning" /> : null}{plazo.titulo}{plazo.restante ? <span className="fb-plazo-rest"><span className="fb-plazo-sep"> · </span>{plazo.restante}</span> : null}</strong><small>{plazo.detalle}</small></span> : <span className="fb-muted">Sin plazo activo</span>}<span className="fb-plazo-etapa"><i style={{ background: ETAPA_TONOS[etapa] || ETAPA_TONOS.pending }} aria-hidden="true" />{ETAPA_FILA[etapa] || "Por visitar"}</span></td>
                <td className="fb-c-print">{item.printed_at ? <span className="fb-printed" title={`Impresa el ${new Date(item.printed_at).toLocaleDateString("es-HN")}`}><Icon name="success" />Impresa · {fechaCorta(item.printed_at)}</span> : <span className="fb-muted">No impresa</span>}</td>
                <td className="fb-c-padron">{match ? <span className={`fb-padron${match.appears_in_alcaldia && !match.appears_in_aguas ? " is-warn" : ""}`}>{match.appears_in_alcaldia ? "Alcaldía" : "No Alcaldía"} / {match.appears_in_aguas ? "Aguas" : "No Aguas"}</span> : <span className="fb-muted">Sin comparar</span>}</td>
                <td className="fb-c-go"><button type="button" className="fb-go" onClick={() => onOpen(item)} aria-label={`Abrir la ficha ${item.clave_catastral}`}><Icon name="chevronRight" /></button></td>
              </tr>;
            })
          ]) : <tr><td colSpan="9" className="fb-empty">
            <strong>{alertsOnly ? "No hay fichas con plazo crítico." : "No hay fichas con estos filtros."}</strong>
            {hayFiltros ? <button type="button" className="fb-link" onClick={quitarTodo}>Ver todas las fichas</button> : canCreate ? <button type="button" className="fb-link" onClick={onNew}>Registrar una ficha nueva</button> : null}
          </td></tr>}
        </tbody>
      </table>
    </div>
    {alertsOnly ? null : <footer className="fb-pages">
      <span>Página <strong>{model.page}</strong> de {model.total_pages}<span className="fb-hide-sm"> · {fichas(Number(model.total || 0))}</span></span>
      <div>
        <button type="button" className="fb-btn" disabled={model.page <= 1} onClick={() => cambiarVista(() => model.filters.setPage(model.page - 1))}><Icon name="arrowLeft" />Anterior</button>
        <button type="button" className="fb-btn" disabled={model.page >= model.total_pages} onClick={() => cambiarVista(() => model.filters.setPage(model.page + 1))}>Siguiente<Icon name="arrowRight" /></button>
      </div>
    </footer>}
  </section>;
}
