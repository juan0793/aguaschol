import { useEffect, useRef, useState } from "react";
import { cargarCortes } from "./cacheCortes";
import { corteInicial } from "./cortes";

// Los cortes del padrón, del más nuevo al más viejo. Hay un solo observador por sesión: se
// llama una vez por pantalla y el resultado se reparte.
export function useCortes(model) {
  const fetcher = useRef(model.fetchCorte);
  fetcher.current = model.fetchCorte;
  const local = useRef({});
  const cache = model.cacheCortes || local.current;
  const [estado, setEstado] = useState(() => cache.estado || {});
  const fecha = model.padronTotals.updatedAt;
  const manual = useRef(false);
  useEffect(() => {
    if (!fetcher.current) return;
    const forzar = manual.current && !model.manualRefreshing;
    manual.current = model.manualRefreshing;
    cargarCortes(cache,fecha,fetcher.current,setEstado,forzar);
    return () => { if (cache.observador === setEstado) cache.observador = null; };
  }, [cache,fecha,model.manualRefreshing]);
  return { ...estado, fetcher, recargar:()=>cargarCortes(cache,fecha,fetcher.current,setEstado,true),
    lista:estado.lista || [{ codigo:"", fecha, datos:corteInicial(model) }] };
}
