import { useEffect, useState } from "react";
import { ChevronDown, Plus, RefreshCw } from "lucide-react";

const fecha = new Intl.DateTimeFormat("es-HN",{day:"numeric",month:"short",year:"numeric",timeZone:"America/Tegucigalpa"});
const numero = n => n.toLocaleString("es-HN");
const estados = {ASIGNADA:"Asignada",EN_PROCESO:"En proceso",SEGUIMIENTO:"Seguimiento",FINALIZADA:"Finalizada"};

function useDatos(api, ruta) {
  const [version, recargar] = useState(0);
  const [resultado,guardar] = useState({});
  useEffect(()=>{
    const c = new AbortController();
    guardar({});
    api(ruta,{signal:c.signal}).then(async res=>{
      const data = await res.json();
      if(!res.ok) throw new Error(data.message || "Error de consulta.");
      if(!c.signal.aborted) guardar({ruta,data});
    }).catch(e=>{if(!c.signal.aborted) guardar({ruta,error:e.message});});
    return ()=>c.abort();
  },[api,ruta,version]);
  return {...(resultado.ruta===ruta?resultado:{}),actualizar:()=>recargar(v=>v+1)};
}

function Estado({data,error,actualizar}) {
  if(error) return <p role="alert">{error} <button type="button" onClick={actualizar}>Reintentar</button></p>;
  return data?null:<p role="status">Consultando…</p>;
}

export function Asignar({api, cuenta, cancelar, creada, preview}) {
  const lista = useDatos(api,"/inspecciones/tecnicos");
  const [error,avisar] = useState("");
  const [enviando,esperar] = useState(false);
  async function enviar(event) {
    event.preventDefault();
    if (enviando || preview) return;
    const campos = Object.fromEntries(new FormData(event.currentTarget));
    esperar(true); avisar("");
    try {
      const res = await api("/inspecciones",{method:"POST", headers:{"Content-Type":"application/json"},
        body:JSON.stringify({...campos,clave_catastral:cuenta.clave,abonado_numero:cuenta.abonado,inspeccion_general:!cuenta.abonado})});
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "No se pudo crear la inspección.");
      creada(data.numero_inspeccion);
    } catch(e) { avisar(e.message); esperar(false); }
  }
  return <section className="cc-actividad">
    <h1>Nueva inspección</h1>
    <form className="cc-asignar" onSubmit={enviar}>
      <strong>{cuenta.nombre} · {cuenta.clave}</strong>
      <span>{cuenta.abonado?"Abonado "+cuenta.abonado:"Inspección general"} · {cuenta.direccion}</span>
      <label>Técnico responsable
        <select required name="tecnico_responsable_id" defaultValue="">
          <option value="" disabled>Elegí un técnico</option>
          {lista.data?.map(t=><option key={t.id} value={t.id}>{t.full_name} · {t.inspecciones_activas} activas</option>)}
        </select>
      </label>
      <Estado {...lista}/>
      {lista.data?.length===0 && <p>No hay técnicos activos disponibles.</p>}
      <label>Motivo<input name="motivo" required maxLength={180} placeholder="Ej. Verificación de conexión"/></label>
      <label>Trabajo solicitado<textarea name="trabajo_solicitado" rows={4} required maxLength={2000} placeholder="Indicá qué debe verificar el técnico y dónde."/></label>
      {error && <p role="alert">{error}</p>}
      {preview && <p>La asignación está desactivada en la vista previa.</p>}
      <div className="cc-acciones"><button type="button" disabled={enviando} onClick={cancelar}>Cancelar</button>
        <button className="cc-buscar" disabled={!lista.data?.length || enviando || preview}>{enviando?"Asignando…":"Crear y asignar"}</button>
      </div>
    </form>
  </section>;
}

export function Inspecciones({api, finalizadas, nueva, aviso}) {
  const [q,escribir] = useState("");
  const [filtro,filtrar] = useState("");
  const [page,ir] = useState(1);
  useEffect(()=>{
    const timer=setTimeout(()=>{filtrar(q.trim());ir(1);},220);
    return ()=>clearTimeout(timer);
  },[q]);
  const params = new URLSearchParams({estado:finalizadas?"FINALIZADA":"PENDIENTES",orden:finalizadas?"finalizacion":"",page,limit:20,q:filtro});
  const lista = useDatos(api,"/inspecciones?"+params);
  const {data} = lista;
  return <section className="cc-actividad">
    <h1>Inspecciones {finalizadas?"realizadas":"por realizar"}</h1>
    {aviso && <p role="status">{aviso} creada y asignada.</p>}
    <div className="cc-acciones">
      <input type="search" aria-label="Buscar inspecciones" placeholder="N.º, abonado, clave o motivo" value={q} onChange={e=>escribir(e.target.value)}/>
      <button onClick={lista.actualizar} aria-label="Actualizar"><RefreshCw/></button>
      {!finalizadas && <button className="cc-buscar" onClick={nueva}><Plus/>Nueva inspección</button>}
    </div>
    <Estado {...lista}/>
    {data && <>
      <p>{data.total?numero(data.total)+" inspecciones":"Sin inspecciones para esta consulta."}</p>
      {data.items.map(i=>{
        const dia = finalizadas?i.fecha_finalizacion:i.fecha_asignacion;
        return <details key={i.id}>
          <summary><span><b>{i.numero_inspeccion}</b><small>{dia?fecha.format(new Date(dia)):"Sin fecha"}</small></span>
            <span>{i.abonado_nombre_snapshot}<small>{i.clave_catastral} · {i.barrio_snapshot}</small></span>
            <span>{i.tecnico_responsable_nombre || "Sin responsable"}<small>{estados[i.estado]}</small></span><ChevronDown/></summary>
          <div><b>{i.motivo}</b><p>{i.trabajo_solicitado}</p>
            {i.abonado_numero && <p>Abonado {i.abonado_numero}</p>}
            {i.informacion_encontrada && <p><b>Resultado</b> · {i.informacion_encontrada}</p>}
            {i.observaciones && <p>{i.observaciones}</p>}
            {i.seguimiento_detalle && <p>Seguimiento · {i.seguimiento_detalle}</p>}
          </div>
        </details>;
      })}
      {data.total_pages>1 && <div className="cc-acciones">
        <button disabled={data.page===1} onClick={()=>ir(data.page-1)}>Anterior</button>
        {data.page} / {data.total_pages}
        <button disabled={data.page===data.total_pages} onClick={()=>ir(data.page+1)}>Siguiente</button>
      </div>}
    </>}
  </section>;
}

export function Facturas({api}) {
  const [mes,elegir] = useState(()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Tegucigalpa",year:"numeric",month:"2-digit"}).format(new Date()));
  const lista = useDatos(api,"/entregas/facturas-diarias?mes="+mes);
  const dias = lista.data?.dias;
  const max = Math.max(1,...(dias || []).map(d=>d.entregadas));
  return <section className="cc-actividad">
    <h1>Facturas entregadas por día</h1>
    <div className="cc-acciones">
      <input aria-label="Mes de entregas" type="month" value={mes} onChange={e=>{if(e.target.value)elegir(e.target.value);}}/>
      <button aria-label="Actualizar" onClick={lista.actualizar}><RefreshCw/></button>
      {dias && <strong>{numero(dias.reduce((s,d)=>s+d.entregadas,0))} facturas en el mes</strong>}
    </div>
    <p>Por fecha de jornada. Solo lotes cerrados o revisados, descontando sobrantes.</p>
    <Estado {...lista}/>
    {dias?.length===0 && <p>Sin entregas registradas en este mes.</p>}
    {dias?.map(d=><details key={d.fecha}>
      <summary><span>{fecha.format(new Date(d.fecha+"T12:00:00Z"))}</span>
        <meter min={0} max={max} value={d.entregadas} aria-label="Facturas del día"/>
        <strong>{numero(d.entregadas)} facturas</strong><ChevronDown/></summary>
      <div>{d.detalles.map(f=><div className="cc-lote-dia" key={f.id}><span>{f.tecnico}</span><span>{f.barrio || "Sin barrio"}</span><b>{numero(f.entregadas)}</b></div>)}</div>
    </details>)}
  </section>;
}
