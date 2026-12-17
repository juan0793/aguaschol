import { Fragment, useMemo, useState } from "react";
import SalidaBotones from "./SalidaBotones";
import { Icon } from "../../../components/Icon";

const dinero = new Intl.NumberFormat("es-HN",{style:"currency",currency:"HNL"});
const L = n => n == null ? "Sin dato" : dinero.format(n/100);
const texto = s => s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
const suma = (lista,campo) => lista.reduce((n,f)=>n+f[campo],0);
const filtros = {
  "Con abono": f => f.abono > 0,
  "Abono parcial": f => f.abono > 0 && f.saldo > 0,
  "Sin reducción": f => !f.abono,
  "Al día": f => f.saldo <= 0,
  "Todos los impresos": () => true
};

export default function AbonosImpresos({ datos, cambios, actualizar }) {
  const [grupo, filtrar] = useState("Con abono");
  const [q,buscar] = useState("");
  const [seleccion,marcar] = useState(new Set());
  const [pagina,ir] = useState(0);
  const [abierto,abrir] = useState("");
  const [error,avisar] = useState("");
  const filas = useMemo(() => [...(cambios?.filas || [])].sort((a,b)=>b.abono-a.abono),[cambios]);
  const lista = useMemo(()=>filas.filter(f=>filtros[grupo](f) &&
    (!q || texto([f.nombre,f.id,f.clave,f.barrio,f.origen].join(" ")).includes(texto(q)))),[grupo,q,filas]);
  if (!cambios) return <p role="status">Comparando los impresos con el padrón actualizado…</p>;
  if (cambios.error) return <p role="alert">{cambios.error} <button type="button" className="pq-link" onClick={actualizar}>Actualizar</button></p>;
  const pag = Math.min(pagina,Math.max(0,Math.ceil(lista.length/50)-1));
  const visibles = lista.slice(pag*50,pag*50+50);
  const salida = seleccion.size ? lista.filter(f=>seleccion.has(f.id)) : lista;
  const abonaron = filas.filter(f=>f.abono>0);
  const parciales = abonaron.filter(f=>f.saldo>0);
  const limpiar = () => { marcar(new Set()); ir(0); abrir(""); avisar(""); };
  function alternar(cuentas) {
    const nueva = new Set(seleccion);
    const quitar = cuentas.every(f=>nueva.has(f.id));
    cuentas.forEach(f=>quitar?nueva.delete(f.id):nueva.add(f.id));
    marcar(nueva);
  }
  async function informe(modo,cuentas) {
    avisar("");
    try {
      const { informeAbonos } = await import("../informeCobranza");
      await informeAbonos(cuentas,datos,modo);
    } catch(e) { avisar(e.message); }
  }
  return <>
    <div className="ca-resumen">
      <div><span>Abonos estimados · FoxPro</span><strong>{L(suma(abonaron,"abono"))}</strong>
        <small>{abonaron.length} de {filas.length} cuentas comparadas</small></div>
      <div><span>Abonos parciales</span><strong>{L(suma(parciales,"abono"))}</strong>
        <small>{parciales.length} cuentas con saldo pendiente</small></div>
      <div><span>Cuentas que quedaron al día</span><strong>{abonaron.length-parciales.length}</strong>
        <small>{L(suma(abonaron,"abono")-suma(parciales,"abono"))} en deuda saldada</small></div>
      <div><span>Última actualización</span><b>{new Date(datos.fecha).toLocaleDateString("es-HN",{day:"numeric",month:"long",year:"numeric"})}</b>
        <button type="button" className="pq-link" onClick={actualizar}>Actualizar listado ↻</button></div>
    </div>
    <div className="cb-fila">Lote FoxPro {datos.corte} · El abono estimado es la baja neta del saldo desde la última impresión anterior. Puede incluir ajustes o nuevos cargos.</div>
    {(cambios.incompleto || cambios.verificar>0) && <div role="alert">Comparación parcial. {cambios.verificar} cuentas sin datos suficientes. Actualizá para reintentar.</div>}
    <div className="cb-fila">
      <label className="pq-search"><Icon name="search"/><input type="search" placeholder="Abonado, titular o clave" aria-label="Buscar en abonos" value={q} onChange={e=>{limpiar();buscar(e.target.value);}}/></label>
      <select aria-label="Estado del abono" value={grupo} onChange={e=>{limpiar();filtrar(e.target.value);}}>
        {Object.keys(filtros).map(k=><option key={k} value={k}>{k} · {filas.filter(filtros[k]).length}</option>)}
      </select>
      <div className="cb-acciones"><SalidaBotones primario onSalida={modo=>informe(modo,salida)} disabled={!salida.length || salida.length>1000}/></div>
    </div>
    <div className="cb-fila ca-aviso">
      <strong>{salida.length} {seleccion.size?"en la selección":"en el informe"} · Abono estimado {L(suma(salida,"abono"))}</strong>
      {seleccion.size>0 && <button type="button" className="pq-link" onClick={()=>marcar(new Set())}>Limpiar selección</button>}
      {salida.length>1000 && <span>Seleccioná hasta 1,000 cuentas por informe.</span>}
      {lista.length>50 && <div className="cb-acciones">
        <button type="button" className="pq-link" disabled={!pag} onClick={()=>ir(pag-1)}>Anterior</button>
        {pag+1} / {Math.ceil(lista.length/50)}
        <button type="button" className="pq-link" disabled={(pag+1)*50>=lista.length} onClick={()=>ir(pag+1)}>Siguiente</button>
      </div>}
    </div>
    {error && <p role="alert">{error}</p>}
    {!lista.length ? <p className="cb-mensaje">{!filas.length?"Todavía no hay impresos comparables. Marcá cuentas como impresas y actualizá el padrón en el próximo corte.":"Sin resultados para este filtro. Podés consultar todos los impresos."}</p> :
    <div className="pq-table-wrap" key={pag+grupo+q}>
      <table className="pq-table ca-tabla"><thead><tr>
        <th><input type="checkbox" aria-label="Seleccionar página" checked={visibles.every(f=>seleccion.has(f.id))}
          ref={el=>{if(el)el.indeterminate=!el.checked && visibles.some(f=>seleccion.has(f.id));}} onChange={()=>alternar(visibles)}/></th>
        <th>Abonado y titular</th><th>Al imprimir</th><th>Saldo actual</th><th>Capital</th><th>Mora (intereses)</th><th>Abono estimado</th><th>Detalle</th>
      </tr></thead><tbody>
      {visibles.map(f=><Fragment key={f.id}>
        <tr className={seleccion.has(f.id)?"is-selected":""}>
          <td><input type="checkbox" aria-label={"Seleccionar "+f.id} checked={seleccion.has(f.id)} onChange={()=>alternar([f])}/></td>
          <td><b>{f.id}</b> · {f.nombre}<small>{f.clave} · {f.barrio}</small></td>
          <td data-label="Al imprimir">{L(f.antes)}<small>{f.origen}</small></td>
          <td data-label="Saldo actual">{L(f.saldo)}<small>{f.estado}</small></td>
          <td data-label="Capital">{L(f.capital)}<small>Antes {L(f.capitalAntes)}</small></td>
          <td data-label="Mora">{L(f.intereses)}<small>Antes {L(f.interesesAntes)}</small></td>
          <td data-label="Abono estimado">{f.abono?<strong>{L(f.abono)}</strong>:"—"}</td>
          <td><button type="button" className="pq-link" aria-expanded={abierto===f.id} onClick={()=>abrir(abierto===f.id?"":f.id)}>{abierto===f.id?"Cerrar":"Informe individual"}</button></td>
        </tr>
        {abierto===f.id && <tr><td colSpan={8} className="ca-detalle">
          <div className="cb-fila"><b>Informe individual · {f.id}</b>
            <div className="cb-acciones"><SalidaBotones onSalida={modo=>informe(modo,[f])}/></div>
          </div>
          <div className="cb-fila ca-desglose">
            <span>Capital · {L(f.capitalAntes)} → {L(f.capital)}</span>
            <span>Mora · {L(f.interesesAntes)} → {L(f.intereses)}</span>
            <strong>Abono estimado · {L(f.abono)}</strong>
          </div>
        </td></tr>}
      </Fragment>)}
      </tbody></table>
    </div>}
  </>;
}
