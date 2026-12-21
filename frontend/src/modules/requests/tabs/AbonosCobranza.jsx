import { useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import { abonosDe, dia, sumar } from "../cartera";
import { fichaDeAbonos } from "../datosFichaCobranza";
import SalidaBotones from "./SalidaBotones";
import { Casilla, ConBarra, Franja, L, Paginas, cantidad, cuentas, texto } from "./cobranzaPiezas";

const PAGINA=50;
const TITULOS={ todo:"Quién abonó", abono:"Impresas que abonaron", otros:"Abonaron sin marcar", igual:"Impresas sin abonar" };
const antes=(a,b)=>a==null?"Sin dato":a===b?"Sin cambio":"Antes "+L(a);

export default function AbonosCobranza({ datos, cambios, actualizar, inicial={}, abrirFicha }) {
  const [grupo,cambiar]=useState(inicial.grupo||"todo");
  const [q,buscar]=useState(inicial.q||"");
  const [barrio,zona]=useState("");
  const [resultado,filtrar]=useState("");
  const [seleccion,elegir]=useState(new Set());
  const [pagina,ir]=useState(0);
  const [error,avisar]=useState("");
  const [trabajando,esperar]=useState(false);
  const abonos=useMemo(()=>abonosDe(cambios),[cambios]);
  const filas=abonos[grupo];
  const barrios=useMemo(()=>[...new Set(filas.map(f=>f.barrio).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")),[filas]);
  const lista=useMemo(()=>{
    const t=texto(q);
    return filas.filter(f=>(!barrio||f.barrio===barrio) && (!resultado||(f.saldo<=0)===(resultado==="dia")) &&
      (!t||texto([f.nombre,f.id,f.clave,f.barrio].join(" ")).includes(t)));
  },[filas,barrio,resultado,q]);
  if(!cambios) return <p className="cb-mensaje" role="status">Comparando los saldos con el corte anterior…</p>;
  if(cambios.error) return <p className="cb-mensaje" role="alert">{cambios.error} <button type="button" className="pq-link" onClick={actualizar}>Reintentar</button></p>;

  const pag=Math.min(pagina,Math.max(0,Math.ceil(lista.length/PAGINA)-1));
  const visibles=lista.slice(pag*PAGINA,(pag+1)*PAGINA);
  const elegidas=lista.filter(f=>seleccion.has(f.id));
  const salida=elegidas.length?elegidas:lista;
  const limpiar=()=>{ elegir(new Set()); ir(0); avisar(""); };
  const alternar=grupoFilas=>{
    const s=new Set(seleccion), quitar=grupoFilas.every(f=>s.has(f.id));
    grupoFilas.forEach(f=>quitar?s.delete(f.id):s.add(f.id));
    elegir(s);
  };
  async function sacar(modo,cual,individual=false) {
    avisar(""); esperar(true);
    try {
      const { fichaCobranza,informeAbonos,informeIndividual }=await import("../informeCobranza");
      const ficha = fichaDeAbonos(cual, datos);
      if (ficha) await fichaCobranza(ficha, modo);
      else if(individual) await informeIndividual(cual,datos,modo);
      else await informeAbonos(cual,{...datos,titulo:TITULOS[grupo],grupo,filtros:[barrio,resultado&&(resultado==="dia"?"quedaron al día":"con saldo pendiente"),q&&"búsqueda «"+q+"»",elegidas.length>0&&"solo las elegidas"].filter(Boolean)},modo);
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }
  const alDia=abonos.todo.filter(f=>f.saldo<=0).length;
  const total=sumar(lista,"abono"), debian=sumar(lista,"antes");
  const suma=campo=>lista.some(f=>f[campo]==null)?"—":L(sumar(lista,campo));
  return <>
    <Franja activa={grupo} elegir={k=>{limpiar();cambiar(k);zona("");filtrar("");}} casillas={[
      {k:"todo",titulo:"Abonaron en total",valor:L(sumar(abonos.todo,"abono")),detalle:cuentas(abonos.todo.length)+" · "+cantidad(alDia)+(alDia===1?" quedó al día":" quedaron al día")},
      {k:"abono",titulo:"Impresas",valor:L(sumar(abonos.abono,"abono")),detalle:cantidad(abonos.abono.length)+" de "+cuentas(abonos.impresas)},
      {k:"otros",titulo:"Sin marcar",valor:cambios.otros?L(sumar(abonos.otros,"abono")):"—",detalle:cambios.otros?cuentas(abonos.otros.length):"Sin corte anterior"},
      {k:"igual",titulo:"Impresas sin abonar",valor:cantidad(abonos.igual.length),detalle:abonos.igual.length===1?"cuenta":"cuentas"}
    ]}/>
    {(cambios.incompleto || cambios.verificar>0) && <p className="cz-aviso" role="status">{cambios.verificar>0
      ? cuentas(cambios.verificar)+(cambios.verificar===1?" impresa no se pudo comparar":" impresas no se pudieron comparar")+": cambió el titular, la clave o ya no está."
      : "Falta leer algún corte anterior. Toca Actualizar para completar la comparación."}</p>}
    <div className="cz-her">
      <label className="pq-search"><Icon name="search"/><input type="search" placeholder="Abonado, titular o clave" aria-label="Buscar en abonos" value={q} onChange={e=>{limpiar();buscar(e.target.value);}}/></label>
      <select aria-label="Barrio" className={barrio?"act":""} value={barrio} onChange={e=>{limpiar();zona(e.target.value);}}>
        <option value="">Barrio</option>{barrios.map(b=><option key={b}>{b}</option>)}</select>
      {grupo!=="igual" && <select aria-label="Cómo quedó la cuenta" className={resultado?"act":""} value={resultado} onChange={e=>{limpiar();filtrar(e.target.value);}}>
        <option value="">Cómo quedó</option><option value="dia">Al día</option><option value="debe">Con saldo pendiente</option></select>}
      <div className="cz-sal"><SalidaBotones primario onSalida={modo=>sacar(modo,salida)} disabled={!salida.length||trabajando}/></div>
    </div>
    {elegidas.length>0 && <div className="cz-linea on"><b>{cantidad(elegidas.length)} {elegidas.length===1?"elegida":"elegidas"} · Abono {L(sumar(elegidas,"abono"))}</b>
      <button type="button" className="pq-btn" disabled={trabajando} onClick={()=>sacar("imprimir",elegidas,true)}><Icon name="print"/>Informe de cada una</button>
      <button type="button" className="pq-btn" onClick={()=>elegir(new Set())}>Quitar</button></div>}
    {error && <p role="alert">{error}</p>}
    <div className="pq-table-wrap is-flat"><table className="pq-table cz-tabla"><thead><tr>
      <th className="ck"><Casilla etiqueta="Elegir página" marcada={visibles.length>0&&visibles.every(f=>seleccion.has(f.id))} parcial={visibles.some(f=>seleccion.has(f.id))} cambiar={()=>alternar(visibles)}/></th>
      <th className="iz">Abonado y titular</th><th>{grupo==="abono"||grupo==="igual"?"Al imprimir":"Antes"}</th><th>Capital</th><th>Mora (intereses)</th><th>Saldo actual</th>
      <th className="foco v">Abono estimado</th><th className="iz">Informe</th></tr></thead>
      <tbody>{lista.length>0 && <tr className="tt"><td/><td className="iz quien">TOTAL<small>{cuentas(lista.length)}</small></td><td>{L(debian)}</td><td>{suma("capital")}</td><td>{suma("intereses")}</td><td>{L(sumar(lista,"saldo"))}</td>
        <td className="foco v"><ConBarra verde valor={L(total)} parte={debian?100*total/debian:0}/></td><td/></tr>}
      {visibles.map(f=><tr key={f.id} className={seleccion.has(f.id)?"is-selected":""}
        onClick={e=>{if(!e.target.closest("button,input,label,a") && !window.getSelection()?.toString()) alternar([f]);}}>
        <td className="ck"><Casilla etiqueta={"Elegir "+f.id} marcada={seleccion.has(f.id)} cambiar={()=>alternar([f])}/></td>
        <td className="iz quien"><button type="button" className="cz-id" title="Ver ficha del abonado" onClick={()=>abrirFicha(f.id)}>{f.id}</button><span className="pt"> · </span>{f.nombre}
          <small>{f.clave} · {f.barrio||"Sin barrio"}{grupo==="todo"&&f.marcada?" · Impresa":""}</small><small className="solo">{L(f.antes)} → <b>{L(f.saldo)}</b></small></td>
        <td>{L(f.antes)}<small>{dia(f.origen)}</small></td>
        <td>{L(f.capital)}<small>{antes(f.capitalAntes,f.capital)}</small></td>
        <td>{L(f.intereses)}<small>{antes(f.interesesAntes,f.intereses)}</small></td>
        <td><b>{L(f.saldo)}</b>{f.saldo<=0?<small>Al día</small>:!f.abono&&f.saldo>f.antes&&<small>Aumentó</small>}</td>
        <td className="foco v">{f.abono?<ConBarra verde valor={L(f.abono)} parte={100*f.abono/f.antes}/>:"—"}</td>
        <td className="iz"><button type="button" className="fic" title="Imprimir informe" aria-label={"Imprimir informe de "+f.id} disabled={trabajando} onClick={()=>sacar("imprimir",[f],true)}><Icon name="print"/></button>
          <button type="button" className="fic" title="Guardar PDF" aria-label={"Guardar PDF de "+f.id} disabled={trabajando} onClick={()=>sacar("pdf",[f],true)}><Icon name="download"/></button></td>
      </tr>)}</tbody></table>
      {!lista.length && <p className="pq-table-empty">{filas.length?"Ninguna cuenta con esos filtros.":grupo==="otros"&&!cambios.otros?"No hay un corte anterior para comparar.":grupo==="igual"?"Todas las impresas abonaron, o todavía no hay impresas de un corte anterior.":"Nadie bajó su saldo desde el corte anterior."}</p>}
    </div>
    <Paginas pagina={pag} porPagina={PAGINA} total={lista.length} ir={ir}/>
    <p className="cz-nota">El abono es lo que bajó el saldo; puede ser un pago o un ajuste.</p>
  </>;
}
