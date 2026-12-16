import {useEffect,useRef,useState} from "react";
import "./revisionPadron.css";

const tipos={alta:"Altas detectadas",servicio:"Nuevos servicios",diferencia:"Diferencias",pendiente:"Sin registro",existente:"Ya figuraban",revisar:"Por verificar"};
const fecha=d=>d?new Date(d).toLocaleDateString("es-HN",{day:"numeric",month:"short",year:"numeric",timeZone:"America/Tegucigalpa"}):"Sin fecha";

export default function RevisionPadron({modelo,solicitud,api,abrir,notify}){
  const {datos,error,cargando,actualizar,visto}=modelo;
  const [visible,mostrar]=useState(false);
  const [tipo,filtrar]=useState("");
  const [texto,buscar]=useState("");
  const [limite,ampliar]=useState(25);
  const [ocupado,esperar]=useState(false);
  const panel=useRef(null);
  useEffect(()=>{
    if(!solicitud)return;
    mostrar(true);
    panel.current?.scrollIntoView({block:"start"});
  },[solicitud]);
  useEffect(()=>{
    if(visible && datos?.casos && !datos.visto)visto();
  },[visible,datos?.version,datos?.casos]);
  const casos=datos?.casos||[];
  const q=texto.toLowerCase().trim();
  const lista=casos.filter(c=>(!tipo||c.senales.some(s=>s.tipo===tipo)) &&
    [c.clave,c.barrio,String(c.id)].some(v=>v?.toLowerCase().includes(q)));
  async function abrirCaso(id){
    esperar(true);
    try{
      const {items}=await api.fichasPorIds([id]);
      if(items[0])abrir(items[0]);
      else {notify("La ficha ya no está activa.");actualizar();}
    }catch(e){notify(e.message);}finally{esperar(false);}
  }
  return <section className="rev-padron" ref={panel}>
    <div className="rev-barra">
      <button type="button" aria-expanded={visible} onClick={()=>mostrar(!visible)}>
        {visible?"▾":"▸"} Revisión del padrón {datos && <b>{datos.total}</b>}
      </button>
      <span role="status">{error || (cargando?"Comparando cortes…":datos?.cortes?.length?
        fecha(datos.cortes[0].fecha)+" · "+datos.cortes.filter(c=>c.disponible).length+" cortes disponibles":"")}</span>
      <button type="button" disabled={cargando} onClick={actualizar}>Actualizar</button>
    </div>
    {datos?.incompleto && <p role="status">Historial parcial. Hay cortes que no se pudieron leer.</p>}
    {visible && datos?.casos && <>
      <div className="rev-filtros">
        <select aria-label="Motivo de revisión" value={tipo} onChange={e=>{filtrar(e.target.value);ampliar(25);}}>
          <option value="">Todos los casos · {casos.length}</option>
          {Object.entries(tipos).map(([k,v])=><option key={k} value={k}>{v} · {casos.filter(c=>c.senales.some(s=>s.tipo===k)).length}</option>)}
        </select>
        <input type="search" placeholder="Clave, barrio o número de ficha" aria-label="Buscar en revisión" value={texto} onChange={e=>{buscar(e.target.value);ampliar(25);}}/>
      </div>
      {!lista.length && <p>Sin casos con estos filtros.</p>}
      {lista.slice(0,limite).map(c=><article key={c.id}>
        <div><strong>{c.clave} · #{c.id}</strong><small>{c.barrio} · Ficha del {fecha(c.desde)}</small></div>
        <div>{c.senales.map((s,i)=><div key={i} className={"rev-"+s.tipo}>{s.texto}{s.fecha?" · "+fecha(s.fecha):""}</div>)}
          {c.serie.length>0 && <details><summary>Ver cortes</summary>
            <ol>{datos.cortes.map((corte,i)=><li key={corte.codigo}><time title={corte.codigo}>{fecha(corte.fecha)}</time> {c.serie[i]}</li>)}</ol>
          </details>}
        </div>
        <button type="button" disabled={ocupado} onClick={()=>abrirCaso(c.id)}>Abrir ficha →</button>
      </article>)}
      {lista.length>limite && <button type="button" onClick={()=>ampliar(n=>n+25)}>Mostrar 25 más</button>}
    </>}
  </section>;
}
