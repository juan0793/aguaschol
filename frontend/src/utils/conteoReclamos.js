import { useEffect, useSyncExternalStore } from "react";

// Reclamos sin cerrar que el menú muestra junto a Entrega y Servicio. Las pantallas de
// reclamos ya traen esa cifra: la publican aquí y el menú no pregunta aparte. Fuera de ellas
// se consulta al entrar, cada 5 minutos con la pestaña a la vista y al volver a ella.
const CADA_MS = 5 * 60_000;
const VACIO = { entrega: null, servicio: null };

let conteo = VACIO;
let consultar = null;
const oyentes = new Set();
const oir = (oyente) => { oyentes.add(oyente); return () => oyentes.delete(oyente); };

export const conteoActual = () => conteo;
export function publicarConteo(cambio) {
  const nuevo = { ...conteo, ...cambio };
  if (nuevo.entrega === conteo.entrega && nuevo.servicio === conteo.servicio) return;
  conteo = nuevo;
  oyentes.forEach((oyente) => oyente());
}
// Tras guardar algo con la lista filtrada, que no trae la cifra completa.
export const pedirConteo = () => consultar?.();

export function useConteoReclamos(apiFetch, activo) {
  useEffect(() => {
    if (!activo) return undefined;
    let vivo = true;
    let ultima = 0;
    const cargar = async () => {
      ultima = Date.now();
      try {
        const respuesta = await apiFetch("/entregas/reclamos/conteo", { sinAnotarFalla: true });
        if (!respuesta.ok) return;
        const { entrega, servicio } = await respuesta.json();
        if (vivo) publicarConteo({ entrega, servicio });
      } catch { /* sin señal: queda la última cifra */ }
    };
    const siToca = () => { if (!document.hidden && Date.now() - ultima >= CADA_MS - 1000) cargar(); };
    consultar = cargar;
    cargar();
    const reloj = window.setInterval(siToca, CADA_MS);
    document.addEventListener("visibilitychange", siToca);
    return () => {
      vivo = false;
      consultar = null;
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", siToca);
      publicarConteo(VACIO); // otra sesión no hereda la cifra
    };
  }, [apiFetch, activo]);
  return useSyncExternalStore(oir, conteoActual);
}
