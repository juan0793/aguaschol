import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/Icon";
import FichasInbox from "../components/FichasInbox";
import RevisionPadron from "../components/RevisionPadron";
import LoteAvisosDialog from "../components/LoteAvisosDialog";
import FichaRapidaDialog from "../components/FichaRapidaDialog";
import FichaDrawer from "../components/FichaDrawer";
import BancoClandestinos from "../components/BancoClandestinos";
import ResumenClandestinos from "../components/ResumenClandestinos";
import AjustesModulo from "../components/AjustesModulo";
import { useFichas } from "../hooks/useFichas";
import { useBanco } from "../hooks/useBanco";
import { useReportes } from "../hooks/useReportes";
import { createClandestinosApi } from "../services/clandestinosApi";
import ReportesTecnicosPage from "./ReportesTecnicosPage";
import ImpresionesPage from "./ImpresionesPage";
import LatticeLoader from "../../../components/micro/LatticeLoader";
import { congelarAltura, soltarAltura } from "../alturaSuave";
import "../styles/clandestinos.css";

const tabs = [["resumen","Resumen","dashboard"],["fichas","Fichas","records"],["regularizaciones","Regularización","activity"],["banco","Banco","inbox"],["reportes","Reportes técnicos","activity"],["impresiones","Impresiones","print"],["configuracion","Configuración","more"]];
const tabFromHash = () => location.hash.match(/^#clandestinos\/(\w+)/)?.[1] || "fichas";
// Secciones que trabajan fuera del flujo normal de fichas: al entrar se marca
// el borde de toda la app con su color para que no se confundan.
const MODOS = { banco: "Banco de campo · revisión de candidatos", impresiones: "Centro de impresión · documentos oficiales" };
const plural = (value, singular, pluralText) => `${Number(value || 0).toLocaleString("es-HN")} ${Number(value) === 1 ? singular : pluralText}`;

export default function ClandestinosPage({ apiFetch, session, showAlert, navigate, focusRequest, onFocusConsumed, onPrintFicha, onPrintAviso, onPrintLote, onPrintFormato, command, onStatusChange,regularizaciones }) {
  const readOnly = session?.user?.role === "gerente" || Boolean(session?.user?.preview);
  const api = useMemo(() => createClandestinosApi(apiFetch), [apiFetch]); const [tab, setTab] = useState(() => readOnly || (!regularizaciones && tabFromHash()==="regularizaciones") ? "fichas" : tabFromHash()); const [config, setConfig] = useState(null); const [drawer, setDrawer] = useState(undefined); const [selected, setSelected] = useState(new Map()); const [loteOpen, setLoteOpen] = useState(false); const [comparison, setComparison] = useState(null); const [bulkLoading, setBulkLoading] = useState(false); const [rapidaOpen, setRapidaOpen] = useState(false); const [loteRecords, setLoteRecords] = useState(null);
  const fichas = useFichas(api, true);
  // Cada técnico (operador o validadora) solo ve lo que le asignaron; el servidor también lo exige.
  const soloLoMio = ["operator", "validadora_campo"].includes(session?.user?.role);
  const banco = useBanco(api, tab === "banco", { defaultAsignado: soloLoMio ? "mine" : "", fijo: soloLoMio });
  const reportes = useReportes(api, tab === "reportes");
  useEffect(() => { api.config().then(setConfig).catch((error) => showAlert(error.message)); }, [api]);
  useEffect(() => { const change = () => setTab((!regularizaciones && tabFromHash()==="regularizaciones") || readOnly && ["impresiones", "configuracion"].includes(tabFromHash()) ? "fichas" : tabFromHash()); addEventListener("hashchange", change); return () => removeEventListener("hashchange", change); }, []);
  useEffect(() => {
    if (!focusRequest || !config) return;
    history.replaceState(null, "", "#clandestinos/fichas");
    setTab("fichas");
    if(focusRequest.action==="regularizaciones"){
      setDrawer(undefined);
      if (regularizaciones) go("regularizaciones");
      onFocusConsumed?.();
      return;
    }
    // action "new": abrir el formulario de ficha nueva con los datos que trae
    // otro módulo (p. ej. la consulta por clave), sin guardar nada todavía.
    if (focusRequest.action === "new") {
      if (config.permissions.can_manage_ficha_state) setDrawer({ estado_operativo: "draft", comentarios: "", ...focusRequest.patch, clave_catastral: focusRequest.clave_catastral || focusRequest.patch?.clave_catastral || "", id: null });
      else showAlert("Tu usuario no puede crear fichas.");
      onFocusConsumed?.();
      return;
    }
    // patch: datos a precargar sobre la ficha existente; quedan en el
    // formulario y se conservan solo si se guarda. Si el módulo de origen ya
    // trae la ficha exacta (record), se abre esa sin volver a buscarla: la
    // búsqueda por clave es parcial y podría devolver otra ficha primero.
    if (focusRequest.record) {
      setDrawer({ ...focusRequest.record, ...focusRequest.patch, id: focusRequest.record.id });
      onFocusConsumed?.();
      return;
    }
    // La búsqueda por clave es parcial (LIKE, 8 resultados): con fichaId solo
    // vale esa ficha; si no viene en la página se pide por clave exacta, y si
    // tampoco coincide se avisa en vez de abrir otra.
    const clave = focusRequest.clave_catastral || "";
    const hasId = focusRequest.fichaId != null && focusRequest.fichaId !== "";
    const sameId = (item) => item && String(item.id) === String(focusRequest.fichaId);
    const findFicha = async () => {
      // Desde la campana llega solo el número de ficha.
      if (hasId && !clave) return (await api.fichasPorIds([Number(focusRequest.fichaId)])).items.find(sameId);
      const data = await api.fichas({ q: clave, limit: 8 });
      if (!hasId) return data.items.find((item) => item.clave_catastral === clave) || data.items[0];
      const found = data.items.find(sameId);
      if (found || !clave) return found;
      const exact = await api.fichaByClave(clave);
      return sameId(exact) ? exact : null;
    };
    findFicha().then((found) => {
      if (found) setDrawer(focusRequest.patch ? { ...found, ...focusRequest.patch, id: found.id } : found);
      else showAlert(hasId ? `No se encontró la ficha #${focusRequest.fichaId}${clave ? ` (${clave})` : ""}; puede estar archivada.` : "Sin ficha relacionada.");
    }).catch((error) => showAlert(error.message)).finally(() => onFocusConsumed?.());
  }, [api, config, focusRequest, onFocusConsumed, showAlert]);
  // Cambiar de pestaña no hace saltar la página: el módulo conserva su alto mientras
  // entra la vista nueva (con un fundido) y luego se ajusta con una transición.
  const moduloRef = useRef(null);
  const go = (key) => { if (readOnly && ["impresiones", "configuracion"].includes(key)) return; if (key !== tab) congelarAltura(moduloRef.current); history.replaceState(null, "", `#clandestinos/${key}`); setTab(key); };
  useLayoutEffect(() => {
    const timer = setTimeout(() => soltarAltura(moduloRef.current), 260);
    return () => clearTimeout(timer);
  }, [tab]);
  // Desde el Resumen: abrir cada pestaña con el filtro de lo que se tocó.
  const abrirFichas = (state = "", { alertas = false } = {}) => {
    if (alertas) sessionStorage.setItem("aguas.clandestinos.focus", "alerts");
    fichas.filters.setQuery(""); fichas.filters.setBarrio(""); fichas.filters.setState(state);
    go("fichas");
  };
  const abrirBanco = ({ dictamen = "", asignado = "", estado = "pendiente", barrio = "" } = {}) => {
    banco.filters.setQuery(""); banco.filters.setBarrio(barrio); banco.filters.setEstado(estado); banco.filters.setDictamen(dictamen); banco.filters.setAsignado(asignado);
    go("banco");
  };
  const abrirReportes = (state = "") => { reportes.setState(state); go("reportes"); };

  // Órdenes que llegan desde la barra superior de la app (buscar clave, actualizar).
  const handledCommand = useRef(null);
  useEffect(() => {
    if (!command || handledCommand.current === command.id) return;
    handledCommand.current = command.id;
    if (command.type === "search") { go("fichas"); fichas.filters.setQuery(command.q || ""); }
    if (command.type === "refresh") { regularizaciones?.actualizar(); fichas.reload(); if (tab === "banco") banco.reload(); }
  }, [command]); // eslint-disable-line react-hooks/exhaustive-deps

  // La barra superior muestra si el módulo está trabajando y qué hay cargado.
  // Los conteos de useFichas respetan la búsqueda; el encabezado y la barra de
  // actividad usan los del módulo completo (sin búsqueda ni barrio) para que su
  // texto no cambie —ni salte de línea— con cada tecla.
  const [conteosModulo, setConteosModulo] = useState(null);
  useEffect(() => {
    if (!fichas.filters.query.trim() && !fichas.filters.barrio && fichas.counts && Object.keys(fichas.counts).length) setConteosModulo(fichas.counts);
  }, [fichas.counts, fichas.filters.barrio, fichas.filters.query]);
  const conteosEstables = conteosModulo || fichas.counts || {};
  const totalExpedientes = Object.values(conteosEstables).reduce((sum, value) => sum + Number(value || 0), 0);
  const busy = !config || fichas.loading || fichas.refreshing || bulkLoading || (tab === "banco" && (banco.loading || banco.refreshing));
  const busyLabel = !config ? "Cargando módulo" : bulkLoading ? "Procesando selección" : tab === "banco" && (banco.loading || banco.refreshing) ? "Actualizando banco" : "Actualizando fichas";
  const statusSummary = [plural(totalExpedientes, "expediente", "expedientes"), tab === "banco" && banco.estados?.pendiente != null ? `${banco.estados.pendiente} en banco por revisar` : null, selected.size ? `${selected.size} para imprimir` : null].filter(Boolean).join(" · ");
  useEffect(() => { onStatusChange?.({ busy, label: busyLabel, summary: statusSummary }); }, [busy, busyLabel, statusSummary, onStatusChange]);
  useEffect(() => () => onStatusChange?.(null), [onStatusChange]);

  const toggle = (record) => setSelected((current) => { const next = new Map(current); const key = String(record.id); next.has(key) ? next.delete(key) : next.set(key, record); return next; });
  const toggleVisible = (records) => setSelected((current) => { const next = new Map(current); const remove = records.every((record) => next.has(String(record.id))); records.forEach((record) => remove ? next.delete(String(record.id)) : next.set(String(record.id), record)); return next; });
  const selectAll = async () => { setBulkLoading(true); try { const data = await api.fichas({ q: fichas.filters.query, state: fichas.filters.state, barrio: fichas.filters.barrio, page: 1, limit: 500 }); setSelected(new Map(data.items.map((item) => [String(item.id), item]))); showAlert(`${data.items.length} fichas seleccionadas.`); } catch (error) { showAlert(error.message); } finally { setBulkLoading(false); } };
  const compareSelected = async () => { if (!selected.size) return; setBulkLoading(true); try { const data = await api.compareFichas([...selected.keys()]); setComparison(data); showAlert(`Comparacion lista: ${data.summary.alcaldia_only} posibles clandestinas aparecen en Alcaldia y no en Aguas.`); } catch (error) { showAlert(error.message); } finally { setBulkLoading(false); } };
  const openBancoFicha = async candidato => {
    try {
      const data=session?.user?.role==="validadora_campo"
        ? await api.fichas({q:candidato.clave_catastral,limit:100})
        : await api.fichasPorIds([candidato.inmueble_id]);
      const found=data.items.find(item=>Number(item.id)===Number(candidato.inmueble_id));
      if(found) setDrawer(found);
      else showAlert("La ficha ya no está activa. Revisá los archivados.");
    } catch(error){showAlert(error.message);}
  };
  // Fin del lote de avisos/fichas: la selección queda con las fichas al día (con su
  // plazo nuevo) y se recarga la bandeja para que la columna Plazo lo muestre.
  const terminarLote = async (frescas, resultado) => {
    setLoteOpen(false); setLoteRecords(null);
    setSelected((current) => { const next = new Map(current); frescas.forEach((item) => { if (next.has(String(item.id))) next.set(String(item.id), item); }); return next; });
    regularizaciones?.actualizar(); await fichas.reload();
    const partes = [];
    if (resultado.printed) {
      partes.push(`Lote impreso: ${resultado.avisos ? plural(frescas.length, "aviso", "avisos") : ""}${resultado.avisos && resultado.fichas ? " y " : ""}${resultado.fichas ? plural(frescas.length, "ficha técnica", "fichas técnicas") : ""}.`);
    } else {
      partes.push(resultado.avisos ? "Vista previa cerrada sin imprimir. La fecha y el plazo del aviso sí quedaron guardados." : "Vista previa cerrada sin imprimir.");
    }
    if (resultado.missingPhotos) partes.push(`${plural(resultado.missingPhotos, "ficha salió", "fichas salieron")} sin foto porque no cargó a tiempo.`);
    if (resultado.skipped?.length) partes.push(`${plural(resultado.skipped.length, "ficha se omitió", "fichas se omitieron")} por estar archivada${resultado.skipped.length === 1 ? "" : "s"}.`);
    if (resultado.markError) partes.push(resultado.markError);
    showAlert(partes.join(" "));
  };
  // Centro de impresión: la ficha y el aviso salen por el mismo lote que usa la bandeja (y quedan
  // marcados como impresos); los demás formatos solo se imprimen.
  const imprimirFormato = async (formato, records) => {
    try {
      const oficial = formato === "technical_sheet" ? { fichas: true, avisos: false } : formato === "notice" ? { fichas: false, avisos: true } : null;
      const resultado = oficial ? await onPrintLote(records, oficial) : await onPrintFormato(records, formato);
      if (oficial && resultado?.printed) await terminarLote(oficial.fichas ? records.map((record) => ({ ...record, printed_at: record.printed_at || new Date().toISOString() })) : records, { ...resultado, ...oficial });
      else if (resultado?.missingPhotos) showAlert(`${plural(resultado.missingPhotos, "hoja salió", "hojas salieron")} sin foto porque no cargó a tiempo.`);
    } catch (error) { showAlert(error.message || "No se pudo preparar la hoja."); }
  };
  // Ficha rápida: con "preparar avisos", las fichas nuevas y las que ya existían pasan
  // al lote de avisos (sin tocar la selección de la bandeja).
  const terminarRapida = async (respuesta, { conAvisos }) => {
    setRapidaOpen(false);
    const creadas = respuesta.creadas || [];
    const lote = [...creadas, ...(respuesta.existentes || [])];
    regularizaciones?.actualizar(); await fichas.reload();
    const partes = [creadas.length ? `${plural(creadas.length, "ficha creada", "fichas creadas")}${respuesta.etapa === "confirmed" ? " con aviso pendiente" : ""}.` : "No se creó ninguna ficha nueva."];
    if (respuesta.errores?.length) partes.push(`${plural(respuesta.errores.length, "renglón no se pudo crear", "renglones no se pudieron crear")}: ${respuesta.errores.map((item) => `${item.clave} (${item.motivo})`).join("; ")}`);
    if (conAvisos && lote.length && onPrintLote) {
      setLoteRecords(lote);
      setLoteOpen(true);
    }
    showAlert(partes.join(" "));
  };
  if (!config) return <main className="cl-module"><div className="cl-module-loading"><LatticeLoader label="Cargando módulo Clandestinos…" showTimer /></div></main>;

  // El encabezado dice en qué sección se está y qué contiene, no un rótulo fijo.
  const reportesPorAtender = ["new", "review", "info_requested"].reduce((sum, key) => sum + Number(reportes.counts[key] || 0), 0);
  const secciones = {
    regularizaciones: {icon:"activity", title:"Regularización", detail:"Cruce de fichas abiertas con el padrón"},
    resumen: { icon: "dashboard", title: "Resumen de clandestinos", detail: "Cómo va el proceso: fichas, banco de campo, técnicos y reportes" },
    fichas: { icon: "records", title: "Fichas clandestinas", detail: `${plural(totalExpedientes, "expediente", "expedientes")} en seguimiento${conteosEstables.confirmed ? ` · ${conteosEstables.confirmed} con aviso pendiente` : ""}` },
    banco: { icon: "inbox", title: "Banco de clandestinos", detail: banco.estados?.pendiente != null ? `${plural(banco.estados.pendiente, "punto de campo", "puntos de campo")} por revisar · ${banco.estados.enviado || 0} enviados a ficha` : "Puntos de campo verificados contra Aguas y Alcaldía" },
    reportes: { icon: "activity", title: "Reportes técnicos", detail: reportes.total ? `${plural(reportesPorAtender, "hallazgo de campo", "hallazgos de campo")} por atender · ${reportes.total} en total` : "Hallazgos que registran los técnicos en campo, para revisar y vincular a una ficha" },
    impresiones: { icon: "print", title: "Centro de impresión", detail: selected.size ? `${plural(selected.size, "ficha lista", "fichas listas")} para imprimir` : "Marca fichas en la bandeja para prepararlas" },
    configuracion: { icon: "settings", title: "Configuración del módulo", detail: "Catálogos, plantillas y permisos" }
  };
  const seccion = secciones[tab] || secciones.fichas;
  const modo = MODOS[tab];

  return <main ref={moduloRef} className={`cl-module is-flat-head ${["resumen", "fichas"].includes(tab) ? "is-flat" : ""} ${modo ? `is-mode is-mode-${tab}` : ""}`.trim()}>
    {modo ? createPortal(<div className={`cl-mode-frame is-${tab}`} aria-hidden="true"><span><Icon name={seccion.icon} />{modo}</span></div>, document.body) : null}
    <header className="cl-module-header"><div className="cl-module-heading"><span className="cl-module-emblem" key={tab} aria-hidden="true"><Icon name={seccion.icon} /></span><div><h1>{seccion.title}{modo ? <em className="cl-mode-chip">Módulo especial</em> : null}</h1><p aria-live="polite">{seccion.detail}</p></div></div><nav aria-label="Secciones de Clandestinos">{tabs.filter(([key]) => (key !== "regularizaciones" || regularizaciones) && (!readOnly || key !== "impresiones") && (key !== "configuracion" || config.permissions.can_manage_configuration)).map(([key,label,icon]) => <button type="button" key={key} className={`${tab === key ? "is-active" : ""} ${MODOS[key] ? `is-special is-${key}` : ""}`.trim()} onClick={() => go(key)}><Icon name={icon} />{label}</button>)}</nav></header>
    <div className="cl-view" key={tab}>
    {tab==="regularizaciones" && regularizaciones && <RevisionPadron modelo={regularizaciones} api={api} abrir={setDrawer} notify={showAlert}/>}
    {tab === "fichas" ? <FichasInbox readOnly={readOnly} model={{...fichas,apiFetch}} selectedIds={new Set(selected.keys())} onToggle={toggle} onToggleVisible={toggleVisible} onSelectAll={selectAll} onClearSelection={() => setSelected(new Map())} onCompare={compareSelected} onPrintSummary={() => { sessionStorage.setItem("aguas.clandestinos.printTemplate", "batch_list"); go("impresiones"); }} onOpenLote={config.permissions.can_manage_ficha_state && onPrintLote ? () => setLoteOpen(true) : null} comparison={comparison} bulkLoading={bulkLoading} onOpen={setDrawer} onNew={() => setDrawer(null)} onRapida={session?.user?.role === "admin" && !session?.user?.preview ? () => setRapidaOpen(true) : null} canCreate={config.permissions.can_manage_ficha_state} /> : null}
    {tab === "banco" ? <BancoClandestinos api={api} model={banco} permissions={config.permissions} session={session} notify={showAlert} onOpenFicha={openBancoFicha} onFichaCreated={(ficha) => { regularizaciones?.actualizar(); fichas.reload(); setDrawer(ficha); }} /> : null}
    {tab === "resumen" ? <ResumenClandestinos api={api} onOpenFichas={abrirFichas} onOpenBanco={abrirBanco} onOpenReportes={abrirReportes} onOpenFicha={setDrawer} /> : null}
    {tab === "reportes" ? <ReportesTecnicosPage api={api} config={config} notify={showAlert} model={reportes} /> : null}
    {tab === "impresiones" ? <ImpresionesPage records={[...selected.values()]} onImprimir={imprimirFormato} onGoFichas={() => go("fichas")} onClearSelection={() => setSelected(new Map())} /> : null}
    {tab === "configuracion" ? <section className="cl-config"><header className="cl-page-head"><div><span className="cl-kicker">Administración</span><h2>Configuración del módulo</h2><p>Catálogos visibles para controlar los flujos sin valores ambiguos.</p></div></header>{config.permissions.can_manage_configuration ? <AjustesModulo api={api} ajustes={config.ajustes} notify={showAlert} onSaved={(ajustes) => setConfig((actual) => ({ ...actual, ajustes }))} /> : null}<div className="cl-config-grid"><article><Icon name="records" /><h3>Estados de ficha</h3><p>{config.ficha_states.join(" · ")}</p></article><article><Icon name="activity" /><h3>Estados de reportes</h3><p>{config.report_states.join(" · ")}</p></article><article><Icon name="print" /><h3>Plantillas</h3><p>{config.print_templates.join(" · ")}</p></article><article><Icon name="users" /><h3>Permisos efectivos</h3><p>{Object.entries(config.permissions).filter(([,value]) => value).map(([key]) => key).join(" · ")}</p></article></div></section> : null}
    </div>
    {loteOpen ? <LoteAvisosDialog records={loteRecords || [...selected.values()]} api={api} onPrint={onPrintLote} onClose={() => { setLoteOpen(false); setLoteRecords(null); }} onDone={terminarLote} /> : null}
    {rapidaOpen ? <FichaRapidaDialog api={api} responsableInicial={session?.user?.full_name || session?.user?.username || ""} onClose={() => setRapidaOpen(false)} onCreated={terminarRapida} /> : null}
    {drawer !== undefined ? <FichaDrawer readOnly={readOnly} record={drawer} userId={session?.user?.id} api={api} apiFetch={apiFetch} config={config} notify={showAlert} onClose={() => setDrawer(undefined)} onPrintFicha={onPrintFicha} onPrintAviso={onPrintAviso} onSaved={async (saved, close = true, otra = false) => { setSelected((current) => { const key = String(saved.id); if (!current.has(key)) return current; const next = new Map(current); next.set(key, saved); return next; }); regularizaciones?.actualizar(); await fichas.reload(); if (!otra) setDrawer(close ? undefined : saved); }} /> : null}
  </main>;
}
