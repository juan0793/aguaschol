import {useEffect,useRef,useState} from "react";
import "./expedienteClave.css";

const fecha=new Intl.DateTimeFormat("es-HN",{day:"2-digit",month:"short",year:"numeric",timeZone:"America/Tegucigalpa"});
export default function ExpedienteClave({clave,apiFetch,automatico=true,expandido=false}) {
  const [consultar,activar]=useState(automatico);
  const [version,recargar]=useState(0);
  const [resultado,guardar]=useState(null);
  const pedir=useRef(apiFetch);
  pedir.current=apiFetch;
  const valor=String(clave||"").trim();
  const valida=/^\d{1,3}([- ./]+\d{1,3}){2,3}$/.test(valor);
  useEffect(()=>{
    if(!consultar || !valida)return;
    const control=new AbortController();
    guardar(null);
    async function leer(){
      try{
        const r=await pedir.current("/clandestinos/expediente?clave="+encodeURIComponent(valor),{signal:control.signal});
        if(!r.ok) throw new Error();
        const datos=await r.json();
        if(!Array.isArray(datos.eventos)) throw new Error();
        if(!control.signal.aborted) guardar({valor,datos});
      }catch{
        if(!control.signal.aborted) guardar({valor,error:true});
      }
    }
    const timer=setTimeout(leer,240);
    return ()=>{clearTimeout(timer);control.abort();};
  },[consultar,valida,valor,version]);
  if(!valida)return null;
  if(!consultar)return <button type="button" className="ec-link" onClick={()=>activar(true)}>Ver expediente de {valor}</button>;
  if(resultado?.valor!==valor)return <small role="status">Consultando antecedentes…</small>;
  if(resultado.error)return <button type="button" className="ec-link" onClick={()=>recargar(v=>v+1)}>Expediente no disponible · Reintentar</button>;
  const d=resultado.datos;
  return <section className="ec-clave" aria-label={"Expediente "+d.clave}>
    <div className="ec-cabeza"><strong>Expediente · {d.clave}</strong>
      <button type="button" className="ec-link" onClick={()=>recargar(v=>v+1)}>Actualizar</button></div>
    <div className="ec-senales">
      {d.fichas.map(f=><span key={f.id}>Clandestinos #{f.id} · {f.estado}</span>)}
      {d.banco.map(b=><span key={b.id}>Banco #{b.id} · {b.estado}</span>)}
      {d.reclamos>0 && <span className={d.abiertos?"ec-alerta":""}>Reclamos · {d.reclamos} ({d.abiertos} sin cerrar)</span>}
      {d.reportes>0 && <span>Reportes técnicos · {d.reportes}</span>}
      {d.inspecciones>0 && <span>Inspecciones · {d.inspecciones}</span>}
    </div>
    {d.eventos.length?<details open={expandido}>
      <summary>Historial · {d.eventos.length}</summary>
      <ol>{d.eventos.map((evento,i)=><li key={i}>
        <time dateTime={evento.fecha}>{fecha.format(new Date(evento.fecha))}</time>
        <div><b>{evento.tipo} #{evento.id}</b> · {evento.detalle}</div>
      </li>)}</ol>
    </details>:<small>Sin antecedentes visibles para esta clave exacta.</small>}
  </section>;
}
