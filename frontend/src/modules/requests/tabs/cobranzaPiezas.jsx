import { useEffect, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";

const moneda = new Intl.NumberFormat("es-HN",{minimumFractionDigits:2,maximumFractionDigits:2});
const entero = new Intl.NumberFormat("es-HN",{maximumFractionDigits:0});
export const cantidad = n => entero.format(n);
// Los montos llegan en centavos.
export const L = n => n==null ? "Sin dato" : (n<0?"-":"")+"L "+moneda.format(Math.abs(n)/100);
export const lempiras = n => "L "+entero.format(Math.round(n/100));
export const cuentas = n => cantidad(n)+(n===1?" cuenta":" cuentas");
export const texto = s => String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();

// Cifras que dicen de qué se compone la lista; las que llevan `k` la filtran.
export function Franja({ casillas, activa, elegir, par=false }) {
  return <div className={"cz-franja"+(par?" par":"")}>{casillas.map(({k,titulo,valor,detalle,parte,tono=""},i)=>{
    const cuerpo=<><span>{titulo}</span><strong className={tono}>{valor}</strong>
      {parte!=null && <i className={"cz-pista "+tono}><em style={{width:Math.max(0,Math.min(100,parte))+"%"}}/></i>}
      <small>{detalle}</small></>;
    return k==null?<div key={i}>{cuerpo}</div>:
      <button key={k} type="button" aria-pressed={activa===k} onClick={()=>elegir(k)}>{cuerpo}</button>;
  })}</div>;
}

// Cifra con su porcentaje y una barra fina.
export const ConBarra = ({ valor, parte, verde=false }) => <span className={"pq-cell-service"+(verde?" v":"")}>
  <b>{valor}</b><small>{parte.toFixed(1)} %</small><i><em style={{width:Math.max(0,Math.min(100,parte))+"%"}}/></i></span>;

export function Paginas({ pagina, porPagina, total, ir }) {
  if(total<=porPagina) return null;
  return <div className="cz-pg"><span>{cantidad(pagina*porPagina+1)}–{cantidad(Math.min(total,(pagina+1)*porPagina))} de {cantidad(total)}</span>
    <button type="button" className="pq-btn izq" aria-label="Página anterior" disabled={!pagina} onClick={()=>ir(pagina-1)}><Icon name="chevronRight"/></button>
    <button type="button" className="pq-btn" aria-label="Página siguiente" disabled={(pagina+1)*porPagina>=total} onClick={()=>ir(pagina+1)}><Icon name="chevronRight"/></button>
  </div>;
}

export function Casilla({ marcada, parcial=false, cambiar, etiqueta }) {
  return <input type="checkbox" aria-label={etiqueta} checked={marcada} ref={el=>{if(el)el.indeterminate=parcial&&!marcada;}} onChange={cambiar}/>;
}

// Menú "Más": se cierra al elegir, al tocar fuera y con Escape.
export function MenuMas({ children }) {
  const [abierto,abrir]=useState(false);
  const caja=useRef(null);
  useEffect(()=>{
    if(!abierto) return;
    const fuera=e=>{ if(!caja.current?.contains(e.target)) abrir(false); };
    const tecla=e=>{ if(e.key==="Escape"){ abrir(false); caja.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown",fuera);
    document.addEventListener("keydown",tecla);
    return ()=>{ document.removeEventListener("pointerdown",fuera); document.removeEventListener("keydown",tecla); };
  },[abierto]);
  return <div className="cz-mas" ref={caja}>
    <button type="button" className="pq-btn" aria-expanded={abierto} onClick={()=>abrir(!abierto)}>Más<Icon name="chevronDown"/></button>
    {abierto && <div onClick={e=>{if(e.target.closest("button"))abrir(false);}}>{children}</div>}
  </div>;
}
