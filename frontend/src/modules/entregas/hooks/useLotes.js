import { useCallback, useMemo } from "react";
import { useEntregasList } from "./useEntregasList.js";
import { addDaysIso, toLocalIsoDate } from "../utils/entregasDate.js";

// Dos bandejas con la misma tabla pero distinto encuadre: la diaria abre en la
// jornada de hoy y el historial en todo lo anterior. Cada una recuerda sus
// propios filtros, para que entrar al historial no borre lo que estabas mirando.
const crearFiltrosIniciales = (historial = false) => {
  const hoy = toLocalIsoDate();
  return {
    q: "",
    estado: "",
    tipo_documento: "",
    barrio_codigo: "",
    responsable_id: "",
    // Anteriores abre en los últimos 30 días (hasta ayer).
    fecha_desde: historial ? addDaysIso(hoy, -30) : hoy,
    fecha_hasta: historial ? addDaysIso(hoy, -1) : hoy,
    // Día (o semana) elegido en la gráfica de Anteriores, dentro del rango.
    dia_desde: "",
    dia_hasta: ""
  };
};

export const useLotes = (api, active = true, { historial = false } = {}) => {
  // Anteriores pide además la serie por día para su gráfica.
  const fetcher = useCallback((params) => api.lotes(historial ? { ...params, por_dia: 1 } : params), [api, historial]);
  return useEntregasList({
    fetcher,
    storageKey: historial ? "aguas.entregas.lotes-historial.v1" : "aguas.entregas.lotes.v2",
    defaultFilters: useMemo(() => crearFiltrosIniciales(historial), [historial]),
    active,
    limit: historial ? 25 : 12
  });
};

export const LOTES_FILTROS_INICIALES = crearFiltrosIniciales();
