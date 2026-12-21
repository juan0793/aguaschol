import FichaResumen from "./FichaResumen";
import { ContactRound } from "lucide-react";
import { useEffect, useRef, useState, useMemo } from "react";
import { Icon } from "../../../components/Icon";
import { abonosDe, analizar, diaYMes, porCobrar, porciento, sumar } from "../cartera";
import { L, cantidad, cuentas, lempiras } from "./cobranzaPiezas";

const Grande = ({ n }) => {
  const [enteros,centavos]=L(n).split(".");
  return <strong className="xl">{enteros}<small>.{centavos}</small></strong>;
};
const Ola = () => <svg className="cz-ola" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
  <path d="M0 120c130-60 250-70 400-20s270 40 400-40v140H0z"/><path d="M0 165c150-50 270-10 420 0s260-40 380-70v105H0z"/></svg>;

function Lista({ titulo, tono, ver, enlace, filas, vacio, detalle, ajustar }) {
  const pendiente=useRef();
  useEffect(()=>()=>clearTimeout(pendiente.current),[]);
  function clic(e,f) {
    clearTimeout(pendiente.current);
    if(!e.detail) return f.abrir();
    if(e.detail===1) pendiente.current=setTimeout(f.abrir,350);
  }
  function mostrar(f) {
    clearTimeout(pendiente.current);
    detalle(f);
  }
  const mayor=Math.max(1,...filas.map(f=>f.valor));
  return <section className={tono}>
    {ajustar && <div className="cz-divisor" role="separator" aria-orientation="vertical" aria-label={"Ajustar ancho de "+titulo} tabIndex={0}
      onPointerDown={e=>e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={e=>{
        if(!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const caja=e.currentTarget.closest(".cz-lis").getBoundingClientRect();
        ajustar((e.clientX-caja.left)/caja.width*100);
      }}
      onKeyDown={e=>{
        if(["ArrowLeft","ArrowRight"].includes(e.key)){e.preventDefault();ajustar(null,e.key==="ArrowLeft"?-2:2);}
      }}/>}
    <header><h2>{titulo}</h2>{filas.length>0 && <button type="button" className="pq-link" onClick={ver}>{enlace}</button>}</header>
    {filas.map(f=><div className="cz-renglon" key={f.clave}>
      <button type="button" className="fl" onClick={e=>clic(e,f)} onDoubleClick={()=>mostrar(f)} title={f.nombre+" · Doble clic para ver ficha"}>
      <span>{f.nombre}</span><b>{lempiras(f.valor)}</b><i style={{width:100*f.valor/mayor+"%"}}/></button>
      <button type="button" className="cz-ver" aria-label={"Ver ficha de "+f.nombre} title="Ver ficha" onClick={()=>mostrar(f)}><ContactRound size={17}/></button>
    </div>)}
    {!filas.length && <p>{vacio}</p>}
  </section>;
}

// Lo primero que se ve al entrar: cuánto se debe, quién abonó y qué falta. Todo abre su lista.
export default function ResumenCobranza({ datos, cambios, ir, reintentar }) {
  const filas=useMemo(()=>porCobrar(datos.filas),[datos.filas]);
  const a=useMemo(()=>analizar(filas,null),[filas]);
  const abonos=useMemo(()=>abonosDe(cambios),[cambios]);
  const [seleccion,detalle]=useState(null);
  const [limite,limitar]=useState(6);
  const [ancho,dimensionar]=useState([100/3,200/3]);
  const ajustar=i=>(valor,paso)=>dimensionar(prev=>{
    const nuevo=[...prev];
    const min=i===0?23:prev[0]+23;
    const max=i===0?prev[1]-23:77;
    nuevo[i]=Math.min(max,Math.max(min,valor??prev[i]+paso));
    return nuevo;
  });
  const listo=cambios && !cambios.error;
  const pendientes=[
    ["az","print",filas.filter(f=>!f.impreso).length,"sin imprimir",()=>ir("revisar",{impresion:"pendientes"})],
    ["ro","history",filas.filter(f=>f.impreso).length,"impresas en este lote",()=>ir("revisar",{impresion:"impresos"})],
    ["am","edit",datos.inconsistencias,"por corregir",()=>ir("inconsistencias")]
  ];
  return <>
    <div className="cz-res">
      <section className="cz-deu"><Ola/>
        <div><h2>Por cobrar</h2><Grande n={a.total}/><p>{cuentas(filas.length)}</p></div>
        {a.completo && a.total>0 && <div><div className="cz-ban" aria-hidden="true"><i style={{width:100*a.capital/a.total+"%"}}/><i/></div>
          <div className="cz-dos">
            <div><span>Capital<em>{porciento(a.capital,a.total)}</em></span><b>{L(a.capital)}</b></div>
            <div><span>Intereses<em>{porciento(a.intereses,a.total)}</em></span><b>{L(a.intereses)}</b></div>
          </div></div>}
      </section>
      <section className="cz-abo" aria-busy={!cambios}><Ola/>
        <h2>{abonos.desde?"Abonaron desde el "+diaYMes(abonos.desde):"Abonaron"}</h2>
        {!cambios ? <p className="cz-espera" role="status">Comparando con el corte anterior…</p> :
        cambios.error ? <><p role="alert">{cambios.error}</p><div><button type="button" className="cz-pta" onClick={reintentar}><span>Reintentar</span><Icon name="refresh"/></button></div></> : <>
          <Grande n={sumar(abonos.todo,"abono")}/><p>{cuentas(abonos.todo.length)}</p>
          <div>
            <button type="button" className="cz-pta" onClick={()=>ir("abonos",{grupo:"abono"})}><span>Impresas · {cantidad(abonos.abono.length)}</span><b>{L(sumar(abonos.abono,"abono"))}</b><Icon name="chevronRight"/></button>
            {cambios.otros ? <button type="button" className="cz-pta" onClick={()=>ir("abonos",{grupo:"otros"})}><span>Sin marcar · {cantidad(abonos.otros.length)}</span><b>{L(sumar(abonos.otros,"abono"))}</b><Icon name="chevronRight"/></button>
              : <p>No hay un corte anterior para comparar las demás.</p>}
          </div></>}
      </section>
    </div>
    <div className="cz-fal">{pendientes.map(([tono,icono,n,rotulo,abrir])=><button type="button" className={tono} key={tono} onClick={abrir}>
      <span className="ico"><Icon name={icono}/></span><strong>{n==null?"…":cantidad(n)}</strong><span>{rotulo}</span><Icon name="chevronRight"/></button>)}</div>
    <section className="cz-impresas">
      <header><h2>Seguimiento de impresas</h2>
        <button type="button" className="pq-link" onClick={()=>ir("seguimiento")}>Ver reportes ({cantidad(datos.reportes.length)}) →</button>
      </header>
      {listo && (abonos.impresas ? <>
        <div className="cz-resultado">
          <button type="button" onClick={()=>ir("abonos",{grupo:"abono"})}><b>{cantidad(abonos.abono.length)}</b> con abono · {L(sumar(abonos.abono,"abono"))}</button>
          <button type="button" onClick={()=>ir("abonos",{grupo:"igual"})}><b>{cantidad(abonos.igual.length)}</b> sin abono</button>
        </div>
        <div className="cz-progreso" aria-hidden="true"><i style={{width:100*abonos.abono.length/abonos.impresas+"%"}}/></div>
        <small>{porciento(abonos.abono.length,abonos.impresas)} con abono de {cuentas(abonos.impresas)} comparadas. Una baja de saldo también puede ser un ajuste.</small>
      </> : <small>No hay impresas comparables de lotes anteriores.</small>)}
      {listo && cambios.verificar>0 && <p>Por verificar porque no se pudieron comparar: {cantidad(cambios.verificar)}.</p>}
      {!listo && <small>{cambios?.error || "Comparando las impresas con FoxPro…"}</small>}
    </section>
    <div className="cz-config">
      <span>Doble clic para ver la ficha</span>
      <label>Filas <select value={limite} onChange={e=>limitar(Number(e.target.value))}>
        {[6,10,15,25,50].map(n=><option key={n}>{n}</option>)}
      </select></label>
      <button type="button" className="pq-link" onClick={()=>{dimensionar([100/3,200/3]);limitar(6);}}>Restablecer</button>
    </div>
    <div className="cz-lis" style={{"--anchos":ancho[0]+"fr "+(ancho[1]-ancho[0])+"fr "+(100-ancho[1])+"fr"}}>
      <Lista detalle={detalle} ajustar={ajustar(0)} titulo="Quién abonó" tono="ve" enlace={"Ver "+cantidad(abonos.todo.length)} ver={()=>ir("abonos")} vacio={cambios?"Nadie bajó su saldo desde el corte anterior.":"Comparando…"}
        filas={abonos.todo.slice(0,limite).map(f=>({cuenta:f,clave:f.id,nombre:f.nombre,valor:f.abono,abrir:()=>ir("abonos",{q:f.id})}))}/>
      <Lista detalle={detalle} ajustar={ajustar(1)} titulo="Quién debe más" tono="az" enlace={"Ver "+cantidad(filas.length)} ver={()=>ir("revisar")} vacio="Sin cuentas por cobrar."
        filas={filas.slice(0,limite).map(f=>({cuenta:f,clave:f.indice,nombre:f.nombre,valor:f.saldo,abrir:()=>ir("revisar",{q:f.id})}))}/>
      <Lista detalle={b=>detalle({...b,grupo:filas.filter(f=>f.barrio===b.nombre)})} titulo="Barrios que más deben" tono="ho" enlace="Ver todos" ver={()=>ir("barrios")} vacio="Sin barrios por cobrar."
        filas={a.barrios.slice(0,limite).map(b=>({clave:b.nombre,nombre:b.nombre,valor:b.saldo,abrir:()=>ir("revisar",{barrio:b.nombre})}))}/>
    </div>
    {seleccion && <FichaResumen seleccion={seleccion} datos={datos} cerrar={()=>detalle(null)}/>}
  </>;
}
