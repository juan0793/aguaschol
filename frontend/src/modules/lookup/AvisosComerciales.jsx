import { useEffect, useRef, useState } from "react";
import { AvisosPush } from "../../components/AvisosPush";
import { ArrowRight, Bell, Check, X } from "lucide-react";
import { toast } from "sonner";
import { getSharedProfileWebSocketManager, releaseSharedProfileWebSocketManager } from "../../utils/profileWebSocket";

export default function AvisosComerciales({api,preview,onLote,onReclamo,onAtrasados,tokenReclamos}) {
  const [abierto,abrir] = useState(false);
  const [mensajes,guardar] = useState(null);
  const [error,avisar] = useState("");
  const panel = useRef(null);
  const boton = useRef(null);
  const ultimo = useRef(null);
  const refrescar = useRef(null);
  useEffect(()=>{
    if (!tokenReclamos || preview) return;
    const canal = getSharedProfileWebSocketManager(tokenReclamos);
    const actualizar = () => refrescar.current?.();
    canal.on("avisos",actualizar);
    canal.connect().catch(actualizar);
    return ()=>{
      canal.off("avisos",actualizar);
      releaseSharedProfileWebSocketManager(tokenReclamos);
    };
  },[tokenReclamos,preview]);
  const pendientes = mensajes?.filter(m=>!m.read_at).length || 0;
  const visibles = mensajes?.filter(m=>!m.quitado);
  const revisados = visibles?.filter(m=>m.read_at) || [];
  useEffect(()=>{
    if (preview) return;
    const c = new AbortController();
    let turno = 0;
    async function leer() {
      if (document.hidden) return;
      const actual = ++turno;
      try {
        const r = await api("/profile/avisos",{signal:c.signal});
        if (!r.ok) throw new Error();
        const data = await r.json();
        if (c.signal.aborted || actual !== turno) return;
        if (tokenReclamos) {
          for (const m of [...data].reverse()) {
            if (ultimo.current !== null && m.id > ultimo.current && m.reclamo_id && !m.read_at) {
              toast(m.titulo || "Reclamo #" + m.reclamo_id, {
                id: "reclamo-aviso-" + m.id, description: m.titulo ? m.detalle : m.body, duration: 8000,
                action: { label: "Ver avisos", onClick: () => abrir(true) }
              });
            }
          }
          ultimo.current = Math.max(ultimo.current || 0, ...data.map(m=>Number(m.id)));
        }
        guardar(data); avisar("");
      } catch {
        if (!c.signal.aborted && actual === turno) avisar("No se pudieron actualizar los avisos.");
      }
    }
    refrescar.current = leer;
    leer();
    const timer = setInterval(leer,tokenReclamos ? 15000 : 60000);
    document.addEventListener("visibilitychange",leer);
    return ()=>{refrescar.current=null;clearInterval(timer);document.removeEventListener("visibilitychange",leer);c.abort();};
  },[api,preview,abierto,tokenReclamos]);
  // La notificación de un mensaje para todos abre la campana.
  useEffect(()=>{
    const abre = ()=>abrir(true);
    window.addEventListener("controlaguas:abrir-campana",abre);
    if (window.location.hash==="#avisos") { window.history.replaceState(null,"",window.location.pathname); abre(); }
    return ()=>window.removeEventListener("controlaguas:abrir-campana",abre);
  },[]);
  useEffect(()=>{
    if (!abierto) return;
    function fuera(e) { if (!panel.current?.contains(e.target)) abrir(false); }
    function escape(e) { if (e.key==="Escape") { abrir(false); boton.current.focus(); } }
    document.addEventListener("pointerdown",fuera);
    document.addEventListener("keydown",escape);
    return ()=>{
      document.removeEventListener("pointerdown",fuera);
      document.removeEventListener("keydown",escape);
    };
  },[abierto]);
  async function marcar(id) {
    try {
      const res = await api("/profile/messages/"+id+"/read",{method:"PATCH"});
      if (!res.ok) throw new Error();
      guardar(lista=>lista.map(m=>m.id===id?{...m,read_at:true}:m));
      avisar("");
    } catch { avisar("No se pudo marcar como leído."); }
  }
  // Quitar no borra el mensaje; solo sale de esta campana.
  async function quitar(ids) {
    const poner = quitado => guardar(lista=>lista.map(m=>ids.includes(m.id)?{...m,quitado}:m));
    poner(true);
    try {
      const res = await api("/profile/avisos/quitar",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({ids})});
      if (!res.ok) throw new Error();
      avisar("");
    } catch { poner(false); avisar("No se pudo quitar. Inténtalo de nuevo."); }
  }
  return <div className="cc-avisos" ref={panel}>
    <button type="button" ref={boton} title="Notificaciones" aria-label={"Notificaciones · "+pendientes+" sin leer"} aria-expanded={abierto} onClick={()=>abrir(!abierto)}>
      <Bell/>{pendientes>0 && <sup>{pendientes===30?"30+":pendientes}</sup>}
    </button>
    {abierto && <section aria-label="Notificaciones">
      <h2>Notificaciones{revisados.length>0 && <button type="button" onClick={()=>quitar(revisados.map(m=>m.id))}>Limpiar revisadas</button>}</h2>
      {error && <p role="alert">{error}</p>}
      {preview ? <p>Los mensajes personales no se muestran en la vista previa.</p> :
        !mensajes ? !error && <p>Cargando…</p> : !visibles.length ? <p>No hay mensajes.</p> :
        // Lo que es para todo el equipo va arriba hasta que se toca "Entendido".
        [...visibles].sort((a,b)=>Number(Boolean(b.difusion && !b.read_at))-Number(Boolean(a.difusion && !a.read_at))).map(m=><article key={m.id} className={(!m.read_at?"cc-nuevo":"")+(m.difusion && !m.read_at?" cc-importante":"")}>
          {Boolean(m.difusion) && <em>Importante para todos</em>}
          <strong>{m.titulo || m.sender_name || (m.difusion ? "Control Aguas" : "Sistema")}</strong>
          <p>{m.titulo ? m.detalle : m.body}</p>
          <small>{new Date(m.created_at).toLocaleString("es-HN",{dateStyle:"medium",timeStyle:"short",timeZone:"America/Tegucigalpa"})}</small>
          {m.lote_id && onLote && <button type="button" onClick={()=>{if(!m.read_at) marcar(m.id); abrir(false); onLote(m.lote_id);}}><ArrowRight/>Ver lote #{m.lote_id}</button>}
          {m.reclamo_id && onReclamo && <button type="button" onClick={()=>{if(!m.read_at) marcar(m.id); abrir(false); onReclamo(m.reclamo_id);}}><ArrowRight/>Ver reclamo #{m.reclamo_id}</button>}
          {Boolean(m.servicio_alerta) && onAtrasados && <button type="button" onClick={()=>{if(!m.read_at) marcar(m.id); abrir(false); onAtrasados();}}><ArrowRight/>Ver los atrasados</button>}
          {m.read_at && <button type="button" onClick={()=>quitar([m.id])}><X/>Quitar</button>}
          {!m.read_at && <button type="button" onClick={()=>marcar(m.id)}><Check/>{m.difusion ? "Entendido" : "Marcar como leído"}</button>}
        </article>)}
      {!preview && <AvisosPush apiFetch={api}/>}
    </section>}
  </div>;
}
