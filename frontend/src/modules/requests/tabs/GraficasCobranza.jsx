import {useEffect,useRef,useState} from "react";
import {fechaCorta} from "../cartera";
import {formatCurrency} from "../../../utils/currency";

const dinero=n=>n==null?"Sin comparación":formatCurrency(n/100);

function Serie({serie,cargando}) {
  const [cantidad,cambiar]=useState(0);
  const [activo,enfocar]=useState(null);
  const puntos=serie.slice(0,cantidad || serie.length).reverse();
  const valores=puntos.filter(p=>p.saldo!=null).map(p=>p.saldo);
  if(cargando || valores.length<2) return <p>{cargando?"Cargando cortes…":"Se necesitan dos cortes con cuentas comparables."}</p>;
  const min=Math.min(...valores),max=Math.max(...valores);
  const x=i=>10+i*580/(puntos.length-1);
  const y=p=>min===max?95:174-158*(p.saldo-min)/(max-min);
  const i=activo??puntos.length-1;
  const punto=puntos[i];
  return <>
    <div className="cb-leyenda">
      <span>{fechaCorta(punto.fecha)} · {punto.cuentas} comparables <strong>{dinero(punto.saldo)}</strong></span>
      <select aria-label="Cortes visibles" value={cantidad} onChange={e=>{enfocar(null);cambiar(Number(e.target.value));}}>
        <option value="0">Todos los cortes</option>
        {[6,12].filter(n=>n<serie.length).map(n=><option key={n} value={n}>Últimos {n}</option>)}
      </select>
    </div>
    <svg viewBox="0 0 600 190" aria-label="Evolución del saldo comparable" onPointerLeave={()=>enfocar(null)}>
      {[16,95,174].map(h=><path key={h} d={"M10 "+h+"H590"} stroke="#dbe6ef" strokeDasharray="4 4"/>)}
      {puntos.map((p,j)=><g key={j}>
        {p.saldo!=null && puntos[j-1]?.saldo!=null && <line x1={x(j-1)} y1={y(puntos[j-1])} x2={x(j)} y2={y(p)} stroke="#176bb8" strokeWidth="2.5"/>}
        {p.saldo!=null && <circle cx={x(j)} cy={y(p)} r={i===j?6:3} fill={i===j?"#176bb8":"white"} stroke="#176bb8" strokeWidth="2"/>}
        <rect tabIndex={0} aria-label={fechaCorta(p.fecha)+" "+dinero(p.saldo)} x={x(j)-290/(puntos.length-1)} width={580/(puntos.length-1)} height="190" fill="transparent"
          onFocus={()=>enfocar(j)} onPointerEnter={()=>enfocar(j)} onClick={()=>enfocar(j)}/>
      </g>)}
    </svg>
    <div className="cb-leyenda"><span>{fechaCorta(puntos[0].fecha)}</span><span>{fechaCorta(puntos.at(-1).fecha)}</span></div>
  </>;
}

export default function GraficasCobranza({a,n,cargando,cerrar}) {
  const dialogo=useRef(null);
  const [vista,ver]=useState("Por barrio");
  const [buscar,filtrar]=useState("");
  useEffect(()=>{
    const el=dialogo.current;
    el.showModal();
    return ()=>el.close();
  },[]);
  const barrios=vista==="Por barrio";
  const filas=barrios?a.barrios.filter(b=>b.nombre.toLowerCase().includes(buscar.toLowerCase())):
    [{nombre:"Capital",saldo:a.capital},{nombre:"Intereses",saldo:a.intereses}];
  const max=Math.max(1,...filas.map(b=>b.saldo));
  return <dialog className="cb-dialogo" ref={dialogo} aria-labelledby="cb-graf-titulo"
    onCancel={cerrar} onClick={e=>{if(e.target===dialogo.current)cerrar();}}>
    <div>
      <div className="cb-leyenda"><h2 id="cb-graf-titulo">Cartera · {n.toLocaleString("es-HN")} cuentas</h2>
        <button className="pq-link" aria-label="Cerrar gráficas" type="button" onClick={cerrar}>✕</button></div>
      <strong>{dinero(a.total)}</strong>
      <div className="cb-vistas">{["Por barrio","Evolución","Capital e intereses"].map(v=>
        <button className="pq-link" type="button" key={v} aria-pressed={vista===v} onClick={()=>ver(v)}>{v}</button>)}</div>
      {vista==="Evolución"?<Serie serie={a.serie} cargando={cargando}/>:
        !barrios && !a.completo?<p>Desglose incompleto para estas cuentas.</p>:<>
          {barrios && <input type="search" placeholder="Buscar barrio" aria-label="Buscar barrio en gráfica" value={buscar} onChange={e=>filtrar(e.target.value)}/>}
          <div className="cb-barras">
            {!filas.length && <p>Sin resultados</p>}
            {filas.map(b=><div key={b.nombre}>
              <div className="cb-leyenda"><span>{b.nombre}{barrios?" · "+b.n+" cuentas":""}</span>
                <b>{dinero(b.saldo)} · {(100*b.saldo/a.total).toFixed(1)} %</b></div>
              <div className="cb-pista"><i style={{width:Math.max(0,100*b.saldo/(barrios?max:a.total))+"%"}}/></div>
            </div>)}
          </div>
        </>}
    </div>
  </dialog>;
}
