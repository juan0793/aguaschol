import React, { useEffect, useMemo, useState } from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import FichasInbox from "../modules/clandestinos/components/FichasInbox";
import { diaLocal, periodoDe } from "../modules/clandestinos/periodos";

// Banco de pruebas de la bandeja de Fichas (Clandestinos). Datos de mentira con la forma
// real de GET /api/clandestinos/fichas y /fichas/ritmo: ninguna clave, abonado ni nombre es
// del padrón (claves 99-…). Abre `qa-fichas.html`.
// - ?vacio=1 deja la bandeja sin fichas.
// - ?vencidas=1 hace que varias fichas tengan el plazo vencido.
const parametros = new URLSearchParams(location.search);
const VACIO = parametros.get("vacio") === "1";
const VENCIDAS = parametros.get("vencidas") === "1";
// - ?seleccion=2 deja marcadas las primeras N fichas de la página.
// - ?marco=1 agrega arriba el alto de la barra de la app y del encabezado del módulo (~150 px).
const SELECCION = Number(parametros.get("seleccion")) || 0;
const MARCO = parametros.get("marco") === "1";
// - ?bajar=1400 baja la página al cargar (para ver la barra flotante de la selección).
const BAJAR = Number(parametros.get("bajar")) || 0;
const PAGE_SIZE = 15;
const hoy = new Date();
const haceDias = (n) => { const fecha = new Date(hoy); fecha.setDate(fecha.getDate() - n); return fecha; };
const iso = (fecha) => diaLocal(fecha);
const sumarHabiles = (fecha, n) => { const out = new Date(fecha); let resto = n; while (resto > 0) { out.setDate(out.getDate() + 1); if (out.getDay() % 6) resto -= 1; } return out; };

const responsables = ["Técnico Prueba Uno", "TÉCNICA PRUEBA DOS CON NOMBRE LARGO", "Técnico Prueba Tres", "Técnica Prueba Cuatro", ""];
const barrios = ["Bo. Ficticio Norte", "Col. Ejemplo", "Res. Imaginaria con Nombre Largo del Valle", "Bo. de Prueba", "Col. Muestra", "Bo. Ensayo Sur", ""];
let semilla = 11;
const azar = (n) => { semilla = (semilla * 16807) % 2147483647; return semilla % n; };
const estados = [...Array(111).fill("pending"), ...Array(9).fill("visit"), ...Array(4).fill("confirmed"), "regularization", "regularized", "regularized", "regularized"];
// Días de levantamiento: la mayoría a inicios de mes, como en la oficina.
const diasLev = [24, 24, 23, 23, 23, 22, 21, 9, 3];
const todas = VACIO ? [] : estados.map((estado, i) => {
  const creada = haceDias(diasLev[azar(diasLev.length)]);
  const conAviso = i % 5 === 0;
  const limite = conAviso ? sumarHabiles(hoy, VENCIDAS && i % 3 === 0 ? -2 : [0, 1, 2, 5][azar(4)]) : null;
  if (limite && VENCIDAS && i % 3 === 0) limite.setDate(limite.getDate() - 4);
  return {
    id: 1000 + i,
    clave_catastral: `99-${String(10 + (i % 80)).padStart(2, "0")}-${String(i % 17).padStart(2, "0")}`,
    abonado: i % 4 === 0 ? `Abonada de Prueba ${i}` : "",
    levantamiento_datos: responsables[azar(responsables.length)],
    barrio_colonia: barrios[azar(barrios.length)],
    estado_operativo: estado,
    created_at: creada.toISOString(),
    printed_at: i % 3 === 0 ? haceDias(0).toISOString() : null,
    aviso_plazo_tipo: conAviso ? "dias" : null,
    fecha_limite_aviso: limite ? iso(limite) : null
  };
}).sort((a, b) => b.created_at.localeCompare(a.created_at));

const conteo = (lista) => lista.reduce((acc, item) => ({ ...acc, [item.estado_operativo]: (acc[item.estado_operativo] || 0) + 1 }), {});

function Banco() {
  const [query, setQuery] = useState("");
  const [state, setState] = useState("");
  const [barrio, setBarrio] = useState("");
  const [page, setPage] = useState(1);
  const [granularidad, setGranularidad] = useState("dia");
  const [selected, setSelected] = useState(() => new Map(todas.slice(0, SELECCION).map((item) => [String(item.id), item])));
  const filtradas = useMemo(() => todas.filter((item) => (!query || `${item.clave_catastral} ${item.abonado} ${item.barrio_colonia}`.toLowerCase().includes(query.toLowerCase())) && (!barrio || item.barrio_colonia === barrio)), [barrio, query]);
  const enEtapa = filtradas.filter((item) => !state || item.estado_operativo === state);
  const totalPages = Math.max(1, Math.ceil(enEtapa.length / PAGE_SIZE));
  const items = enEtapa.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const ritmo = useMemo(() => {
    const serie = Array.from({ length: 30 }, (_, k) => { const dia = iso(haceDias(29 - k)); return { periodo: periodoDe(`${dia}T12:00:00`, granularidad), total: 0, etapas: {} }; })
      .filter((punto, index, lista) => lista.findIndex((otro) => otro.periodo === punto.periodo) === index);
    for (const item of enEtapa) { const punto = serie.find((p) => p.periodo === periodoDe(item.created_at, granularidad)); if (punto) { punto.total += 1; punto.etapas[item.estado_operativo] = (punto.etapas[item.estado_operativo] || 0) + 1; } }
    const conTrabajo = serie.filter((p) => p.total);
    const porBarrio = new Map();
    enEtapa.forEach((item) => { if (item.barrio_colonia) porBarrio.set(item.barrio_colonia, (porBarrio.get(item.barrio_colonia) || 0) + 1); });
    return { granularidad, hoy: iso(hoy), serie, promedio: conTrabajo.length ? Math.round(enEtapa.length / conTrabajo.length * 10) / 10 : 0, totales: { hoy: 0, semana: 0, mes: enEtapa.filter((i) => i.created_at.slice(0, 7) === iso(hoy).slice(0, 7)).length, anio: enEtapa.length }, barrios: [...porBarrio].map(([b, total]) => ({ barrio: b, total })).sort((a, b) => b.total - a.total) };
  }, [enEtapa, granularidad]);
  const n = enEtapa.length;
  const ambos = Math.round(n * 0.45); const soloRes = Math.round(n * 0.22); const ninguno = n - ambos - soloRes;
  const model = {
    items, total: n, page, total_pages: totalPages, counts: conteo(filtradas), ritmo, granularidad, setGranularidad,
    service_stats: { total: n, agua_potable: ambos, aguas_residuales: ambos + soloRes, ambos, solo_agua: 0, solo_aguas_residuales: soloRes, ninguno },
    viewKey: "k", requestKey: "k", loading: false, refreshing: false, error: "",
    filters: { query, state, barrio, setQuery: (v) => { setQuery(v); setPage(1); }, setState: (v) => { setState(v); setPage(1); }, setBarrio: (v) => { setBarrio(v); setPage(1); }, setPage, clear: () => { setQuery(""); setState(""); setBarrio(""); setPage(1); } },
    prefetchState: () => {}
  };
  useEffect(() => { if (BAJAR) setTimeout(() => scrollTo(0, BAJAR), 300); }, []);
  const toggle = (record) => setSelected((current) => { const next = new Map(current); const key = String(record.id); next.has(key) ? next.delete(key) : next.set(key, record); return next; });
  const toggleVisible = (records) => setSelected((current) => { const next = new Map(current); const remove = records.every((r) => next.has(String(r.id))); records.forEach((r) => remove ? next.delete(String(r.id)) : next.set(String(r.id), r)); return next; });
  return <main className="cl-module is-flat-head is-flat">
    {MARCO ? <div aria-hidden="true" style={{ height: 150, margin: "-20px -20px 0", borderBottom: "1px solid #dbe3eb", background: "repeating-linear-gradient(135deg, #f7f9fb 0 10px, #eef2f6 10px 20px)", display: "grid", placeItems: "center", color: "#5c6f82", fontSize: 12 }}>Barra de la app y encabezado del módulo (simulados, 150 px)</div> : null}
    <FichasInbox model={model} selectedIds={new Set(selected.keys())} onToggle={toggle} onToggleVisible={toggleVisible} onSelectAll={() => setSelected(new Map(enEtapa.map((i) => [String(i.id), i])))} onClearSelection={() => setSelected(new Map())} onCompare={() => {}} onPrintSummary={() => {}} onOpenLote={() => {}} comparison={null} bulkLoading={false} onOpen={() => {}} onNew={() => {}} canCreate />
  </main>;
}

ReactDOM.createRoot(document.getElementById("root")).render(<Banco />);
