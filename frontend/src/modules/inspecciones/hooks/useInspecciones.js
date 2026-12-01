import { useCallback, useEffect, useMemo, useState } from "react";
import { AUTO_REFRESH_MS } from "../../../constants/workspace";

const STORAGE_KEY = "aguas.inspecciones.inbox.v2";
const restore = () => {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY)) || {};
  } catch {
    return {};
  }
};

export const PAGE_SIZES = [10, 25, 50];
const EMPTY_FILTERS = { q: "", estado: "", barrio: "", tecnico_id: "", fecha_desde: "", fecha_hasta: "" };
const EMPTY_DATA = { items: [], total: 0, page: 1, limit: 10, total_pages: 1, conteos: null };

// Las finalizadas se leen por fecha de cierre (la más reciente primero); el resto, por asignación.
export const ordenDe = (estado) => (estado === "FINALIZADA" ? "finalizacion" : "");

export const useInspecciones = (api, active = true) => {
  const saved = useMemo(restore, []);
  const [filters, setFiltersState] = useState({ ...EMPTY_FILTERS, ...saved.filters });
  const [page, setPage] = useState(saved.page || 1);
  const [limit, setLimitState] = useState(PAGE_SIZES.includes(saved.limit) ? saved.limit : 10);
  const [data, setData] = useState(EMPTY_DATA);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(
    async ({ silent = false } = {}) => {
      if (!active) return;
      if (!silent) setLoading(true);
      setError("");
      try {
        const orden = ordenDe(filters.estado);
        setData(await api.list({ ...filters, ...(orden ? { orden } : {}), page, limit }));
      } catch (reason) {
        setError(reason.message);
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [active, api, filters, page, limit]
  );

  useEffect(() => {
    const timer = setTimeout(load, 180);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    if (!active) return undefined;
    const refresh = () => { if (document.visibilityState === "visible") load({ silent: true }); };
    const timer = setInterval(refresh, AUTO_REFRESH_MS);
    addEventListener("visibilitychange", refresh);
    return () => {
      clearInterval(timer);
      removeEventListener("visibilitychange", refresh);
    };
  }, [active, load]);

  useEffect(() => {
    try { sessionStorage.setItem(STORAGE_KEY, JSON.stringify({ filters, page, limit })); } catch { /* sin almacenamiento */ }
  }, [filters, page, limit]);

  const setFilters = (patch) => {
    setFiltersState((current) => ({ ...current, ...patch }));
    setPage(1);
  };
  const clearFilters = () => {
    setFiltersState((current) => ({ ...EMPTY_FILTERS, estado: current.estado }));
    setPage(1);
  };
  const setLimit = (value) => {
    setLimitState(value);
    setPage(1);
  };
  const activeFilterCount = ["q", "barrio", "tecnico_id", "fecha_desde", "fecha_hasta"].filter((key) => filters[key]).length;

  return { ...data, loading, error, filters, setFilters, clearFilters, activeFilterCount, page, setPage, limit, setLimit, reload: () => load() };
};
