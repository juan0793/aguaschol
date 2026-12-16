import {useEffect,useMemo,useState} from "react";
import "./revisionPadron.css";

const tipos={alta:"Altas detectadas",servicio:"Nuevos servicios",diferencia:"Diferencias",pendiente:"Sin registro",existente:"Ya figuraban",revisar:"Por verificar"};
const fecha=d=>d?new Date(d).toLocaleDateString("es-HN",{day:"numeric",month:"short",year:"numeric",timeZone:"America/Tegucigalpa"}):"Sin fecha";

export default function RevisionPadron({modelo,api,abrir,notify}){
  const {datos,error,cargando,actualizar,visto}=modelo;
  const [tipo,filtrar]=useState("");
  const [filtros,cambiar]=useState({});
  const [limite,ampliar]=useState(25);
  const [ocupado,esperar]=useState(false);
  useEffect(()=>{
    if(datos?.casos && !datos.visto)visto();
  },[datos?.version,datos?.casos,datos?.visto]);
  const casos=datos?.casos||[];
  const cortes=datos?.cortes||[];
  const campo=k=>({value:filtros[k]||"",onChange:e=>{cambiar({...filtros,[k]:e.target.value});ampliar(25);}});
  const base=useMemo(()=>{
    const q=(filtros.texto||"").trim().toLowerCase().replace(/^#/,"");
    return casos.filter(c=>{
      const dia=c.desde && new Date(c.desde).toLocaleDateString("sv-SE",{timeZone:"America/Tegucigalpa"});
      return (!filtros.barrio||c.barrio===filtros.barrio) && (!filtros.tecnico||c.tecnico===filtros.tecnico)
        && (!filtros.desde||dia>=filtros.desde) && (!filtros.hasta||dia<=filtros.hasta)
        && [c.clave,c.barrio,String(c.id)].some(v=>v?.toLowerCase().includes(q));
    });
  },[casos,filtros]);
  const coincide=(c,k)=>!k||c.senales.some(s=>s.tipo===k);
  const lista=base.filter(c=>coincide(c,tipo));
  const servicios=["Agua","Alcantarillado","Aseo"];
  const serie=cortes.map((c,i)=>({...c,n:lista.filter(f=>f.presencia?.[i]).length})).reverse();
  const max=Math.max(1,...serie.map(c=>c.n));
  async function abrirCaso(id){
    esperar(true);
    try{
      const {items}=await api.fichasPorIds([id]);
      if(items[0])abrir(items[0]);
      else {notify("La ficha ya no está activa.");actualizar();}
    }catch(e){notify(e.message);}finally{esperar(false);}
  }
  return <section className="rev-padron" aria-busy={cargando}>
    <div className="rev-barra">
      <strong>{cortes.length ? "Padrón al "+fecha(cortes[0].fecha)+" · "+cortes.filter(c=>c.disponible).length+" cortes" : "Padrón"}</strong>
      <button disabled={cargando} onClick={actualizar}>{cargando?"Actualizando…":"Actualizar"}</button>
    </div>
    {error && <p role="alert">{error}</p>}
    {datos?.incompleto && <p role="status">Historial parcial. Hay cortes que no se pudieron leer.</p>}
    {datos?.casos && <>
      <div className="rev-filtros">
        <input type="search" placeholder="Clave, barrio o ficha" aria-label="Buscar ficha" {...campo("texto")}/>
        {["barrio","tecnico"].map(k=><select key={k} aria-label={k} {...campo(k)}>
          <option value="">{k==="barrio"?"Todos los barrios":"Todos los técnicos"}</option>
          {[...new Set(casos.map(c=>c[k]).filter(Boolean))].sort().map(v=><option key={v}>{v}</option>)}
        </select>)}
        <label>Ficha desde <input type="date" {...campo("desde")}/></label>
        <label>Hasta <input type="date" {...campo("hasta")}/></label>
        <button onClick={()=>{cambiar({});filtrar("");ampliar(25);}}>Limpiar</button>
      </div>
      <div className="rev-metricas">
        {[["","Todas las fichas"],...Object.entries(tipos)].map(([k,v])=>
          <button key={k} aria-pressed={tipo===k} onClick={()=>{filtrar(k);ampliar(25);}}>
            {v}<strong>{base.filter(c=>coincide(c,k)).length}</strong>
          </button>)}
      </div>
      <small>Una ficha puede tener varios motivos de revisión. El cruce no confirma la regularización.</small>
      {!!lista.length && <div className="rev-graficas">
        <div><strong>Fichas con coincidencia única por corte</strong>
          <div className="rev-serie">{serie.map(c=>{
            const titulo=fecha(c.fecha)+" · "+(c.disponible?c.n:"Sin corte");
            return <span key={c.codigo} title={titulo} aria-label={titulo}>
              {c.disponible?c.n:"–"}<i style={{height:48*c.n/max+"px",background:c.disponible?"":"transparent"}}/>
            </span>;
          })}</div>
          {!!serie.length && <small>{fecha(serie[0].fecha)} <span style={{float:"right"}}>{fecha(cortes[0].fecha)}</span></small>}
        </div>
        <div><strong>Servicios activos en el último corte</strong>
          {servicios.map((s,i)=>{
            const n=lista.filter(c=>c.servicios?.[i]?.padron==="Si").length;
            return <div className="rev-bar-service" key={s}>{s}<progress value={n} max={lista.length}/><b>{n} / {lista.length}</b></div>;
          })}
        </div>
      </div>}
      {!lista.length ? <p>Sin fichas para estos filtros.</p> : <div className="rev-scroll">
        <table><thead><tr><th>N.º</th><th>Clave / ficha</th><th>Barrio / técnico</th>
          {servicios.map(s=><th key={s}>{s}<small>Ficha → Padrón</small></th>)}<th>Resultado</th></tr></thead>
          <tbody>{lista.slice(0,limite).map((c,n)=><tr key={c.id}>
            <td>{n+1}</td><td><button disabled={ocupado} onClick={()=>abrirCaso(c.id)}>{c.clave||"Sin clave"} · #{c.id}</button><small>{fecha(c.desde)}</small></td>
            <td>{c.barrio}<small>{c.tecnico||"Sin técnico"}</small></td>
            {servicios.map((s,i)=>{
              const {ficha,padron}=c.servicios?.[i]||{};
              const valor=v=>v==="Si"?"Sí":v||"—";
              return <td key={s} className={["Si","No"].includes(ficha) && padron && ficha!==padron?"rev-diferencia":""}>{valor(ficha)} → {valor(padron)}</td>;
            })}
            <td>{c.senales.filter(s=>s.tipo!=="diferencia").map((s,i)=><div key={i} className={"rev-"+s.tipo}>{s.texto}{s.fecha?" · "+fecha(s.fecha):""}</div>)}
              {coincide(c,"diferencia") && <div className="rev-diferencia">Servicios distintos</div>}
              {!!c.serie.length && <details><summary>Ver cortes</summary>
                {cortes.map((d,i)=><div key={d.codigo}>{fecha(d.fecha)} · {c.serie[i]}</div>)}
              </details>}
            </td>
          </tr>)}</tbody>
        </table>
      </div>}
      {lista.length>limite && <button onClick={()=>ampliar(n=>n+25)}>Mostrar más · {limite} de {lista.length}</button>}
    </>}
  </section>;
}
