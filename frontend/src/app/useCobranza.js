import { useEffect, useRef, useState } from "react";

export function useCobranza({ apiFetch, habilitada, fecha, usuario, setWorkspaceView }) {
  const [resumen, guardar] = useState(null);
  const [destino, dirigir] = useState(null);
  const [version, actualizar] = useState(0);
  const pedir = useRef(apiFetch);
  const historial = useRef(null);
  const lista = useRef(null);
  const cambios = useRef(null);
  pedir.current = apiFetch;
  // La fecha del padrón llega después de entrar: solo un cambio posterior obliga a preguntar otra vez.
  const inicial = useRef(fecha);
  inicial.current ||= fecha;
  const cambio = fecha === inicial.current ? "" : fecha;
  const clave = "cobranza-vista-" + usuario;
  useEffect(() => {
    guardar(null);
    historial.current=null;
    lista.current=null;
    cambios.current=null;
    dirigir(null);
  }, [usuario, habilitada]);
  useEffect(() => {
    if (!habilitada) return;
    const control = new AbortController();
    const leer = async () => {
      try {
        const r = await pedir.current("/claves/cobranza?resumen=1", {signal:control.signal, revalidate:true});
        if (!r.ok) return;
        const datos = await r.json();
        let visto = false;
        try { visto = localStorage.getItem(clave) === datos.corte; } catch {}
        if (!control.signal.aborted) guardar({...datos, visto});
      } catch { /* Un fallo de red no interrumpe las demás notificaciones. */ }
    };
    leer();
    const timer = setInterval(() => { if (!document.hidden) leer(); }, 300000);
    return () => { control.abort(); clearInterval(timer); };
  }, [habilitada, cambio, clave, version]);
  if (!habilitada) return null;
  function abrir(vista, barrio = "") {
    if (resumen) try { localStorage.setItem(clave, resumen.corte); } catch {}
    if (resumen) guardar({...resumen, visto:true});
    dirigir({ vista, barrio });
    setWorkspaceView("requests");
  }
  return { resumen, destino, abrir, consultar: () => { dirigir({tab:"todos"}); setWorkspaceView("requests"); }, historial, lista, cambios, consumir: () => dirigir(null), refrescar: () => actualizar(v => v + 1) };
}
