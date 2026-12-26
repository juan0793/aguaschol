import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { getRecordDeadlineMeta } from "../../utils/records";
import { createClandestinosApi } from "../clandestinos/services/clandestinosApi";
import { armarMapa } from "./flujoOperaciones";

// Datos de los procesos de campo (clandestinos, inspecciones y entregas): los usan el
// Mapa de operaciones y el Tablero. Se consulta al entrar, cada minuto con
// la pestaña a la vista y al volver a ella.
// `resumen` trae solo conteos y fechas; un servidor anterior lo ignora y manda la lista.
const LIMITE_FICHAS = 500;
const REFRESCO_MS = 60000;
const FICHAS_KEY = "aguas.clandestinos.inbox.v1";
const BANCO_KEY = "aguas.clandestinos.banco.v1";
const NOMBRES = { fichas: "Fichas", banco: "Banco", inspecciones: "Inspecciones", entregas: "Entregas" };

const leer = (key) => { try { return JSON.parse(sessionStorage.getItem(key)) || {}; } catch { return {}; } };
const guardar = (key, value) => { try { sessionStorage.setItem(key, JSON.stringify(value)); } catch { /* sin almacenamiento */ } };
// "4 dias habiles vencidos" -> 4
const diasDe = (meta) => Number(String(meta?.helper || "").match(/\d+/)?.[0] || 0);

const json = async (response) => {
  const body = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(body.message || "No respondió.");
  return body;
};

// `memoria` (opcional) conserva lo último entre visitas: al volver se ve al instante.
export function useMapaOperaciones({ apiFetch, onGo, activo = true, memoria = null }) {
  // `apiFetch` y `onGo` pueden llegar nuevas en cada redibujo: van por ref para no repetir la consulta.
  const refs = useRef({});
  refs.current = { apiFetch, onGo };
  const [fuentes, setFuentes] = useState(() => memoria?.operaciones?.fuentes || null);
  const [fallas, setFallas] = useState([]);
  const [loading, setLoading] = useState(false);
  const [actualizado, setActualizado] = useState(() => memoria?.operaciones?.actualizado || null);
  const firma = useRef(memoria?.operaciones?.firma || "");
  const memoriaRef = useRef(memoria);
  memoriaRef.current = memoria;
  const vivo = useRef(true);

  const cargar = useCallback(async ({ silent = false } = {}) => {
    const pedir = (...args) => refs.current.apiFetch(...args);
    const api = createClandestinosApi(pedir);
    if (!silent) setLoading(true);
    const [fichas, banco, inspecciones, entregas] = await Promise.allSettled([
      api.fichas({ resumen: 1, limit: LIMITE_FICHAS }),
      api.banco({ resumen: 1, estado: "pendiente", limit: 1 }),
      pedir("/inspecciones/resumen").then(json),
      pedir("/entregas/resumen").then(json)
    ]);
    if (!vivo.current) return;
    // De las fichas solo se guarda lo que el mapa usa: conteos y vencidas por etapa.
    let resumenFichas = null;
    if (fichas.status === "fulfilled") {
      const vencidasPorEtapa = {};
      const vencidas = [];
      let maxDiasVencida = 0;
      for (const item of fichas.value.items || []) {
        // Lo cerrado o descartado ya no tiene plazo que cumplir.
        if (["regularized", "discarded"].includes(item.estado_operativo)) continue;
        const meta = getRecordDeadlineMeta(item);
        if (meta?.statusKey !== "overdue") continue;
        const etapa = item.estado_operativo || "pending";
        vencidasPorEtapa[etapa] = (vencidasPorEtapa[etapa] || 0) + 1;
        maxDiasVencida = Math.max(maxDiasVencida, diasDe(meta));
        vencidas.push({ codigo: item.codigo_barrio || "", barrio: item.barrio_colonia || "", dias: diasDe(meta) });
      }
      resumenFichas = { counts: fichas.value.counts || {}, vencidasPorEtapa, maxDiasVencida, vencidas };
    }
    const valor = (resultado) => (resultado.status === "fulfilled" ? resultado.value : null);
    const siguiente = { fichas: resumenFichas, banco: valor(banco), inspecciones: valor(inspecciones), entregas: valor(entregas) };
    setFallas(Object.entries({ fichas, banco, inspecciones, entregas }).filter(([, resultado]) => resultado.status === "rejected").map(([key]) => NOMBRES[key]));
    const ahora = new Date();
    setActualizado(ahora);
    // Si nada cambió no se vuelve a pintar.
    const nueva = JSON.stringify(siguiente);
    if (nueva !== firma.current) {
      firma.current = nueva;
      setFuentes(siguiente);
    }
    if (memoriaRef.current) memoriaRef.current.operaciones = { fuentes: siguiente, actualizado: ahora, firma: nueva };
    if (!silent) setLoading(false);
  }, []);

  useEffect(() => {
    vivo.current = true;
    if (!activo) return undefined;
    cargar();
    const revisar = () => { if (document.visibilityState === "visible") cargar({ silent: true }); };
    const timer = setInterval(revisar, REFRESCO_MS);
    document.addEventListener("visibilitychange", revisar);
    return () => { vivo.current = false; clearInterval(timer); document.removeEventListener("visibilitychange", revisar); };
  }, [activo, cargar]);

  const mapa = useMemo(() => armarMapa(fuentes || {}), [fuentes]);

  // Cada paso abre su módulo con el filtro puesto: fichas y banco guardan su filtro
  // en la sesión del navegador; inspecciones y entregas lo leen del hash.
  const ir = useCallback((destino) => {
    if (!destino) return;
    if (destino.fichas !== undefined) {
      guardar(FICHAS_KEY, { ...leer(FICHAS_KEY), query: "", barrio: destino.barrio || "", state: destino.fichas, page: 1 });
      window.location.hash = "clandestinos/fichas";
    } else if (destino.banco !== undefined) {
      guardar(BANCO_KEY, { ...leer(BANCO_KEY), query: "", barrio: "", dictamen: "", estado: "pendiente", asignado: destino.banco, page: 1 });
      window.location.hash = "clandestinos/banco";
    } else if (destino.hash) {
      window.location.hash = destino.hash;
    }
    refs.current.onGo?.(destino.view);
  }, []);

  return { fuentes, mapa, fallas, loading, actualizado, cargar, ir };
}
