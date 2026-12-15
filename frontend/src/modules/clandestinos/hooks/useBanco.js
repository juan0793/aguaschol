import { useCallback, useEffect, useMemo, useRef, useState } from "react";

const STORAGE_KEY = "aguas.clandestinos.banco.v1";
const restore = () => { try { return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {}; } catch { return {}; } };
// La campana (aviso de asignación) abre el banco en "Mis asignaciones" aunque el
// módulo todavía no esté montado: deja el filtro guardado y avisa con un evento.
export const BANCO_MIS_ASIGNACIONES = "aguas:banco-mis-asignaciones";
export const abrirMisAsignaciones = ({ barrio = "" } = {}) => {
  try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ ...restore(), asignado: "mine", estado: "pendiente", dictamen: "", barrio, query: "", page: 1 })); } catch { /* sin almacenamiento */ }
  dispatchEvent(new CustomEvent(BANCO_MIS_ASIGNACIONES, { detail: { barrio } }));
};

// fijo: el técnico siempre ve "mine"; un filtro guardado de antes no lo cambia.
export const useBanco = (api, active = true, { defaultAsignado = "", fijo = false } = {}) => {
  const saved = useMemo(restore, []);
  const [asignadoElegido, setAsignadoElegido] = useState(saved.asignado ?? defaultAsignado);
  const asignado = fijo ? "mine" : asignadoElegido;
  const setAsignado = useCallback((value) => { if (!fijo) setAsignadoElegido(value); }, [fijo]);
  const [query, setQuery] = useState(saved.query || "");
  const [dictamen, setDictamen] = useState(saved.dictamen || "");
  const [estado, setEstado] = useState(saved.estado ?? "pendiente");
  const [barrio, setBarrio] = useState(saved.barrio || "");
  const [page, setPage] = useState(saved.page || 1);
  const [data, setData] = useState({ items: [], counts: {}, estados: {}, barrios: [], total: 0, page: 1, total_pages: 1 });
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const hasData = useRef(false);
  const requestSequence = useRef(0);
  const controller=useRef(null);
  const vigente=useRef(null);
  const load = useCallback(async ({ silent = false } = {}) => {
    if (!active || vigente.current!==load) return;
    controller.current?.abort();
    controller.current=new AbortController();
    const requestId = ++requestSequence.current;
    if (!silent) hasData.current ? setRefreshing(true) : setLoading(true);
    setError("");
    try {
      const next = await api.banco({ q: query.trim(), dictamen, estado, barrio, asignado, page, limit: 50 },controller.current.signal);
      if (requestId !== requestSequence.current) return;
      hasData.current = true;
      setData(next);
      if(next.page && next.page!==page) setPage(next.page);
    } catch (reason) {
      if (requestId === requestSequence.current) setError(reason.message);
    } finally {
      if (requestId === requestSequence.current) { setLoading(false); setRefreshing(false); }
    }
  }, [active, api, asignado, barrio, dictamen, estado, page, query]);
  useEffect(() => {
    vigente.current=load;
    const timer=setTimeout(load,180);
    return ()=>{vigente.current=null;requestSequence.current++;controller.current?.abort();clearTimeout(timer);};
  }, [load]);
  useEffect(() => { try {sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ query, dictamen, estado, barrio, asignado, page }));} catch { /* sesión sin almacenamiento */ } }, [asignado, barrio, dictamen, estado, page, query]);
  useEffect(() => {
    const abrir = (event) => { setAsignado("mine"); setEstado("pendiente"); setDictamen(""); setBarrio(event.detail?.barrio || ""); setQuery(""); setPage(1); };
    addEventListener(BANCO_MIS_ASIGNACIONES, abrir);
    return () => removeEventListener(BANCO_MIS_ASIGNACIONES, abrir);
  }, [setAsignado]);
  const reset = (setter) => (value) => { setter(value); setPage(1); };
  const filters = { query, dictamen, estado, barrio, asignado, page, setQuery: reset(setQuery), setDictamen: reset(setDictamen), setEstado: reset(setEstado), setBarrio: reset(setBarrio), setAsignado: reset(setAsignado), setPage, clear: () => { setQuery(""); setDictamen(""); setEstado("pendiente"); setBarrio(""); setAsignado(defaultAsignado); setPage(1); } };
  return { ...data, loading, refreshing, error, filters, reload: (options) => load(options) };
};
