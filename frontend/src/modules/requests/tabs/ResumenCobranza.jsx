import FichaResumen from "./FichaResumen";
import { ContactRound } from "lucide-react";
import { useEffect, useRef, useState, useMemo } from "react";
import { Icon } from "../../../components/Icon";
import { desdeCuando, diaYMes, fechaVigente, porCobrar, porciento } from "../cartera";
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
      <span>{f.nombre||"Sin titular"}{f.dato && <small>{f.dato}</small>}</span><b>{lempiras(f.valor)}</b><i style={{"--parte":Math.max(1,100*f.valor/mayor)+"%"}}/></button>
      <button type="button" className="cz-ver" aria-label={"Ver ficha de "+f.nombre} title="Ver ficha" onClick={()=>mostrar(f)}><ContactRound size={17}/></button>
    </div>)}
    {!filas.length && <p>{vacio}</p>}
  </section>;
}

// Mientras llegan los datos: el mismo acomodo, para que nada salte al llenarse.
export const EsperaResumen=()=><div className="cz-hueco" role="status" aria-label="Leyendo las cuentas…">
  <div className="cz-res"><i/><i/></div><div className="cz-medio"><i/><i/></div><div className="cz-lis" style={{"--anchos":"1fr 1fr 1fr"}}><i/><i/><i/></div></div>;

const PARTES=[100/3,200/3];

// Lo primero que se ve al entrar: cuánto se debe, quién abonó y qué falta. Todo abre su lista.
// `r` trae las cifras ya sumadas y puede llegar antes que la lista completa (`datos`).
export default function ResumenCobranza({ r, datos, falla, ir, reintentar }) {
  const [seleccion,detalle]=useState(null);
  const [limite,limitar]=useState(6);
  const [ancho,dimensionar]=useState(PARTES);
  const ajustar=i=>(valor,paso)=>dimensionar(prev=>{
    const nuevo=[...prev];
    const min=i===0?23:prev[0]+23;
    const max=i===0?prev[1]-23:77;
    nuevo[i]=Math.min(max,Math.max(min,valor??prev[i]+paso));
    return nuevo;
  });
  const { abonos }=r;
  const desde=desdeCuando(abonos?.origenes);
  // La ficha de un barrio lleva todas sus cuentas: espera a la lista si aún no llega.
  const grupo=useMemo(()=>seleccion?.barrio && datos ? porCobrar(datos.filas).filter(f=>f.barrio===seleccion.nombre) : undefined,[seleccion,datos]);
  const pendientes=[
    ["az","print",r.revisar-r.impresas,"sin imprimir",()=>ir("revisar",{impresion:"pendientes"})],
    ["ro","history",r.impresas,"impresas en este lote",()=>ir("revisar",{impresion:"impresos"})],
    ["am","edit",r.inconsistencias,"por corregir",()=>ir("inconsistencias")]
  ];
  return <>
    <div className="cz-res">
      <section className="cz-deu"><Ola/>
        <div><h2>Por cobrar</h2><Grande n={r.total}/><p>{cuentas(r.revisar)} · saldos del {diaYMes(fechaVigente(r))}</p></div>
        {r.completo && r.total>0 && <div><div className="cz-ban" aria-hidden="true"><i style={{width:100*r.capital/r.total+"%"}}/><i/></div>
          <div className="cz-dos">
            <div><span>Capital<em>{porciento(r.capital,r.total)}</em></span><b>{L(r.capital)}</b></div>
            <div><span>Intereses<em>{porciento(r.intereses,r.total)}</em></span><b>{L(r.intereses)}</b></div>
          </div></div>}
      </section>
      <section className="cz-abo" aria-busy={!abonos && !falla}><Ola/>
        <h2>{desde?"Abonaron desde el "+diaYMes(desde):"Abonaron"}</h2>
        {!abonos ? falla ? <><p role="alert">{falla}</p><div><button type="button" className="cz-pta" onClick={reintentar}><span>Reintentar</span><Icon name="refresh"/></button></div></> :
          <p className="cz-espera" role="status">Comparando con el corte anterior…</p> : <>
          <Grande n={abonos.todo.suma}/><p>{cuentas(abonos.todo.n)}</p>
          <div>
            <button type="button" className="cz-pta" onClick={()=>ir("abonos",{grupo:"abono"})}><span>Impresas · {cantidad(abonos.abono.n)}</span><b>{L(abonos.abono.suma)}</b><Icon name="chevronRight"/></button>
            {abonos.otros ? <button type="button" className="cz-pta" onClick={()=>ir("abonos",{grupo:"otros"})}><span>Sin marcar · {cantidad(abonos.otros.n)}</span><b>{L(abonos.otros.suma)}</b><Icon name="chevronRight"/></button>
              : <p>No hay un corte anterior para comparar las demás.</p>}
          </div></>}
      </section>
    </div>
    <div className="cz-medio">
      <div className="cz-fal">{pendientes.map(([tono,icono,n,rotulo,abrir])=><button type="button" className={tono} key={tono} onClick={abrir}>
        <span className="ico"><Icon name={icono}/></span><strong>{cantidad(n)}</strong><span>{rotulo}</span><Icon name="chevronRight"/></button>)}</div>
      <section className="cz-impresas">
        <header><h2>Seguimiento de impresas</h2>
          <button type="button" className="pq-link" onClick={()=>ir("seguimiento")}>Ver reportes ({cantidad(r.reportes)})</button>
        </header>
        {!abonos ? <small>{falla || "Comparando las impresas con FoxPro…"}</small> : abonos.impresas ? <>
          <div className="cz-resultado">
            <button type="button" onClick={()=>ir("abonos",{grupo:"abono"})}><b>{cantidad(abonos.abono.n)}</b> con abono</button>
            <button type="button" onClick={()=>ir("abonos",{grupo:"igual"})}><b>{cantidad(abonos.igual)}</b> sin abono</button>
          </div>
          <div className="cz-progreso" aria-hidden="true"><i style={{width:100*abonos.abono.n/abonos.impresas+"%"}}/></div>
          <small>{porciento(abonos.abono.n,abonos.impresas)} de {cuentas(abonos.impresas)}{abonos.verificar>0 && " · "+cantidad(abonos.verificar)+" por verificar"}. Una baja puede ser un ajuste.</small>
        </> : <small>No hay impresas comparables de lotes anteriores{abonos.verificar>0 && " · "+cantidad(abonos.verificar)+" por verificar"}.</small>}
      </section>
    </div>
    <div className="cz-lis" style={{"--anchos":ancho[0]+"fr "+(ancho[1]-ancho[0])+"fr "+(100-ancho[1])+"fr"}}>
      <Lista detalle={detalle} ajustar={ajustar(0)} titulo="Quién abonó" tono="ve" enlace={abonos?"Ver "+cantidad(abonos.todo.n):""} ver={()=>ir("abonos")} vacio={abonos?"Nadie bajó su saldo desde el corte anterior.":falla||"Comparando…"}
        filas={(abonos?.primeros||[]).slice(0,limite).map(f=>({cuenta:f,clave:f.id,nombre:f.nombre,dato:f.saldo<=0&&"Al día",valor:f.abono,abrir:()=>ir("abonos",{q:f.id})}))}/>
      <Lista detalle={detalle} ajustar={ajustar(1)} titulo="Quién debe más" tono="az" enlace={"Ver "+cantidad(r.revisar)} ver={()=>ir("revisar")} vacio="Sin cuentas por cobrar."
        filas={r.deudores.slice(0,limite).map(f=>({cuenta:f,clave:f.indice,nombre:f.nombre,valor:f.saldo,abrir:()=>ir("revisar",{q:f.id})}))}/>
      <Lista detalle={b=>detalle({nombre:b.nombre,barrio:true})} titulo="Barrios que más deben" tono="ho" enlace="Ver todos" ver={()=>ir("barrios")} vacio="Sin barrios por cobrar."
        filas={r.barrios.slice(0,limite).map(b=>({clave:b.nombre,nombre:b.nombre,dato:cuentas(b.n),valor:b.saldo,abrir:()=>ir("revisar",{barrio:b.nombre})}))}/>
    </div>
    <div className="cz-config">
      <span>Un clic abre la lista; doble clic, la ficha.</span>
      {(limite!==6 || ancho!==PARTES) && <button type="button" className="pq-link" onClick={()=>{dimensionar(PARTES);limitar(6);}}>Restablecer</button>}
      <label>Filas <select value={limite} onChange={e=>limitar(Number(e.target.value))}>
        {[6,10,15,25,50].map(n=><option key={n}>{n}</option>)}
      </select></label>
    </div>
    {seleccion && (seleccion.cuenta || grupo) && <FichaResumen seleccion={{...seleccion,grupo}} datos={datos||r} cerrar={()=>detalle(null)}/>}
  </>;
}
