import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import { informeCobranza, montoCobro } from "../informeCobranza";
import { useFiltro } from "../useVistaConsulta";
import FichasConsulta from "./FichasConsulta";
import SalidaBotones from "./SalidaBotones";
import Cartera from "./Cartera";
import { analizar, balance, tendencia } from "../cartera";
import "../cobranza.css";

const base = "/claves/cobranza";
const texto = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const fecha = s => new Date(s).toLocaleDateString("es-HN",{day:"numeric",month:"short",year:"numeric"});
const cantidad = n => n.toLocaleString("es-HN");
const vacio = [];
const opciones = { revisar:"Por revisar", inconsistencias:"Inconsistencias", seguimiento:"Seguimiento" };

async function consultar(api, ruta, config) {
  const res = await api(base + ruta, config);
  const datos = await res.json();
  if (!res.ok) throw new Error(datos.message || "No se pudo consultar Cobranza.");
  return datos;
}

export default function CobranzaTab({model, vista}) {
  const api = useRef(model.apiFetch);
  api.current = model.apiFetch;
  const [modo, cambiar] = useFiltro(vista, "vista", "revisar");
  const [busqueda, buscar] = useFiltro(vista, "busqueda", "");
  const [barrio, zona] = useFiltro(vista, "barrio", "");
  const [min,minimo] = useFiltro(vista,"min","1000");
  const [max,maximo] = useFiltro(vista,"max","");
  const [impresion,mostrar] = useFiltro(vista,"impresion","");
  const [mensaje,confirmar] = useState("");
  const desde = Math.round(Number(min)*100);
  const hasta = max === "" ? null : Math.round(Number(max)*100);
  const invalido = !Number.isSafeInteger(desde) || desde < 0 ||
    (hasta !== null && (!Number.isSafeInteger(hasta) || hasta < desde));
  const [datos, guardar] = useState(null);
  const [reporte, elegir] = useState("");
  const [historia, comparar] = useState(null);
  const [estado, filtrar] = useState("");
  const [seleccion, marcar] = useState(new Set());
  const [pagina, ir] = useState(0);
  const [ficha, abrir] = useState("");
  const [editar, modificar] = useState(null);
  const [ocupado, esperar] = useState(false);
  const [error, avisar] = useState("");
  const [adjuntar, manual] = useState(false);
  const [intento, recargar] = useState(0);
  const [emitido, emitir] = useState(null);
  const [historico, cargar] = useState(null);
  const [patron, clasificar] = useState("");
  const [tasa, simular] = useState(25);
  const [formato, formatoSalida] = useState("lista");
  const corte=datos?.corte;
  useEffect(()=>{
    if(!corte) return;
    const c=new AbortController();
    cargar(null); clasificar("");
    consultar(api.current,"?historial=1",{signal:c.signal}).then(h=>{
      if(!c.signal.aborted) cargar(h.corte===corte?h:{error:true});
    }).catch(()=>{if(!c.signal.aborted)cargar({error:true});});
    return ()=>c.abort();
  },[corte]);
  const hist=historico?.corte===corte && corte?historico:null;
  const seguimiento = modo === "seguimiento";
  const revisar = modo === "revisar" || modo === "nuevos";
  const resumen = model.cobranza.resumen;

  useEffect(() => {
    const c = new AbortController();
    avisar(""); guardar(null); emitir(null); marcar(new Set()); modificar(null); ir(0);
    consultar(api.current, "", {signal:c.signal}).then(d => {
      if (!c.signal.aborted) guardar(d);
    }).catch(e => { if (!c.signal.aborted) avisar(e.message); });
    return () => c.abort();
  }, [intento, resumen?.corte, model.cobranza.version]);

  const elegido = datos?.reportes.find(r => String(r.id) === reporte) || datos?.reportes[0];
  const id = seguimiento && elegido?.id;
  useEffect(() => {
    comparar(null);
    if (!id) return;
    const c = new AbortController();
    consultar(api.current, "?reporte=" + id, {signal:c.signal}).then(d => {
      if (!c.signal.aborted) comparar({...d,id});
    }).catch(e => { if (!c.signal.aborted) avisar(e.message); });
    return () => c.abort();
  }, [id, datos?.corte]);

  const filas = seguimiento ? (historia?.id === id ? historia.filas : vacio) : datos?.filas || vacio;
  const grupo = useMemo(() => filas.filter(f => {
    if (seguimiento) return true;
    if (modo === "inconsistencias") return !!f.motivo;
    if (modo === "excluidos") return f.excluido;
    if (modo === "notas") return !!f.nota;
    if (invalido || f.saldo < desde || (hasta !== null && f.saldo > hasta)) return false;
    if (impresion && f.impreso !== (impresion === "impresos")) return false;
    if (patron && tendencia(hist?.series[f.id])!==patron) return false;
    return !f.motivo && !f.excluido && (modo !== "nuevos" || f.nuevo);
  }), [filas,modo,desde,hasta,invalido,impresion,patron,hist]);
  const barrios = useMemo(() => [...new Set(filas.map(f => f.barrio).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")), [filas]);
  const lista = useMemo(() => {
    const q = texto(busqueda);
    return grupo.filter(f => (!barrio || f.barrio === barrio) && (!estado || f.estado === estado) &&
      (!q || texto([f.nombre,f.id,f.clave,f.barrio,f.motivo,f.nota].join(" ")).includes(q)));
  }, [grupo, barrio, estado, busqueda]);
  const elegidas = useMemo(()=>lista.filter(f => seleccion.has(f.indice)),[lista,seleccion]);
  const salida = elegidas.length ? elegidas : lista;
  const analisis=useMemo(()=>revisar?analizar(salida,hist):null,[salida,hist,revisar]);
  const resultado=seguimiento?balance(salida):null;
  const pag = Math.min(pagina, Math.max(0,Math.ceil(lista.length / 50)-1));
  const visibles = lista.slice(pag*50, pag*50+50);
  const suma = salida.reduce((n,f) => n+(f.saldo || 0),0);
  const limpiar = () => { ir(0); marcar(new Set()); emitir(null); modificar(null); manual(false); avisar(""); confirmar(""); };
  const ver = m => { limpiar(); cambiar(m); buscar(""); zona(""); filtrar(""); clasificar(""); formatoSalida("lista"); };
  const post = body => consultar(api.current, "", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({corte:datos.corte,...body})});

  async function accion(modoSalida, original = false) {
    if (ocupado || !salida.length) return;
    esperar(true); avisar(""); manual(false);
    try {
      let doc = {filas:salida, corte:datos.corte, fecha:datos.fecha, seguimiento,
        titulo: seguimiento ? "Seguimiento #" + id : modo === "notas" ? "Notas de cobranza" : modo === "excluidos" ? "Excluidos del corte" : "Inconsistencias"};
      if (modoSalida==="excel") {
        const res=await api.current(base,{method:"POST",headers:{"Content-Type":"application/json"},
          body:JSON.stringify({accion:"excel",corte,indices:salida.map(f=>f.indice),reporte:seguimiento?id:null})});
        if(!res.ok) throw new Error("No se pudo descargar Excel. Actualizá el listado.");
        const link=document.createElement("a");
        link.href=URL.createObjectURL(await res.blob());
        link.download="Cobranza-"+new Date().toISOString().slice(0,10)+".xlsx";
        link.click(); setTimeout(()=>URL.revokeObjectURL(link.href),30000);
        return;
      }
      if (revisar && formato!=="lista") {
        doc={...doc,formato,analisis,tasa,titulo:formato==="barrios"?"Cartera por barrio":"Estado de cartera"};
      } else if (revisar) {
        let r = emitido;
        if (!r) {
          r = await post({accion:"reporte",desde,hasta,ids:salida.map(f => f.id)});
          emitir(r);
          guardar(d => ({...d,reportes:[{id:r.id,creado:r.creado,corte:r.corte,cantidad:r.filas.length}, ...d.reportes]}));
        }
        doc = {...doc,filas:r.filas,titulo:"Cobranza · Por revisar #" + r.id};
      } else if (original) {
        doc = {titulo:"Cobranza · Por revisar #" + id,corte:elegido.corte,
          filas:filas.map(f=>({...f,saldo:f.antes}))};
      }
      if(!original) doc.filtros=[
        barrio && ["Barrio",barrio],
        revisar && ["Mora",montoCobro(desde)+(hasta===null?" o más":" a "+montoCobro(hasta))],
        revisar && patron && ["Tendencia",patron],
        revisar && impresion && ["Impresión",impresion],
        modo==="nuevos" && ["Ingreso","Solo nuevos"],
        estado && ["Estado",estado],
        busqueda && ["Búsqueda",busqueda],
        elegidas.length>0 && ["Selección",cantidad(elegidas.length)]
      ].filter(Boolean);
      manual(await informeCobranza(doc,modoSalida) === "adjuntar");
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  async function guardarNota() {
    esperar(true);
    try {
      const { id,nota,excluido } = editar;
      await post({accion:"nota",id,nota,excluido});
      guardar(d=>({...d, filas:d.filas.map(f=>f.id===id ? {...f,nota,excluido} : f)}));
      modificar(null); emitir(null); marcar(new Set()); avisar("");
      confirmar("Abonado "+id+" · "+(nota?"Nota guardada en «Con nota»":"Cambios guardados")+(excluido?" · Excluido en este corte":""));
      model.cobranza.refrescar();
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  async function marcarImpresion(rows, impreso) {
    const ids = new Set(rows.map(f=>f.id));
    esperar(true);
    try {
      await post({accion:"impresion", ids:[...ids], impreso});
      guardar(d=>({...d,filas:d.filas.map(f=>ids.has(f.id)?{...f,impreso}:f)}));
      marcar(new Set()); emitir(null); avisar("");
      confirmar((impreso?"Impresos":"Pendientes")+" · "+ids.size+" · Último abonado "+rows.at(-1).id);
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  if (!datos) return <div className="cb-mensaje" role="status">{error || "Leyendo el padrón…"}
    {error && <button type="button" className="pq-btn" onClick={()=>recargar(n=>n+1)}>Reintentar</button>}</div>;
  const limite = salida.length > 1000;
  const listado = !revisar || formato==="lista";
  const excluidos = datos.filas.filter(f => f.excluido).length;
  const todos = lista.length > 0 && elegidas.length === lista.length;
  return <div className="pq-panel cb">
    <div className="cb-fila">
      <div className="pq-segmented" role="group" aria-label="Cobranza">
        {Object.entries(opciones).map(([k, label]) => <button type="button" key={k} className={(k==="revisar"?revisar:modo===k)?"is-active":""}
          aria-pressed={k==="revisar"?revisar:modo===k} onClick={()=>ver(k)}>{label} · {cantidad(k==="seguimiento"?datos.reportes.length:k==="revisar"&&revisar?grupo.length:datos[k])}</button>)}
      </div>
      <button type="button" className="pq-link" aria-pressed={modo==="notas"} onClick={()=>ver("notas")}>Con nota · {datos.filas.filter(f=>f.nota).length}</button>
      {excluidos>0 && <button type="button" className="pq-link" onClick={()=>ver("excluidos")}>Excluidos · {excluidos}</button>}
      <span>{datos.fecha && fecha(datos.fecha)}</span>
    </div>
    {revisar && <div className="cb-fila cb-rango">
      <select aria-label="Rangos rápidos de mora" value="" onChange={e=>{
        const [a,b]=e.target.value.split("|"); limpiar(); minimo(a); maximo(b);
      }}>
        <option disabled value="">Rangos rápidos</option>
        <option value="1000|4999.99">L 1,000 a menos de 5,000</option>
        <option value="5000|9999.99">L 5,000 a menos de 10,000</option>
        <option value="10000|49999.99">L 10,000 a menos de 50,000</option>
        <option value="50000|">Desde L 50,000</option>
      </select>
      <label>Desde L <input type="number" min="0" step="0.01" value={min} placeholder="0" onChange={e=>{limpiar();minimo(e.target.value);}}/></label>
      <label>Hasta L <input type="number" min="0" step="0.01" value={max} placeholder="Sin límite" onChange={e=>{limpiar();maximo(e.target.value);}}/></label>
      <select aria-label="Estado de impresión" value={impresion} onChange={e=>{limpiar();mostrar(e.target.value);}}>
        <option value="">Estado de impresión</option><option value="pendientes">Sin imprimir</option><option value="impresos">Impresos</option>
      </select>
      <select aria-label="Comportamiento del saldo" disabled={!hist} value={patron} onChange={e=>{limpiar();clasificar(e.target.value);}}>
        <option value="">Toda la mora</option>
        {["Mora creciente","Mora persistente","En descenso","Nueva mora","Aumentó","Sin cambios","Sin comparación"].map(p=><option key={p}>{p}</option>)}
      </select>
      <button className="pq-link" type="button" onClick={()=>{ver("revisar");minimo("1000");maximo("");mostrar("");}}>Restablecer</button>
      {(elegidas.length>0 || emitido) && !limite && <button type="button" className="pq-btn" disabled={ocupado}
        onClick={()=>marcarImpresion(salida,!salida.every(f=>f.impreso))}>{salida.every(f=>f.impreso)?"Marcar pendientes":"Marcar impresos"} · {salida.length}</button>}
      {invalido && <span role="alert">Revisá el rango de mora.</span>}
    </div>}
    {revisar && salida.length>0 && <Cartera a={analisis} n={salida.length} tasa={tasa} simular={simular}
      estado={!historico?"Cargando historial…":historico.error?"Historial no disponible":hist?.incompleto?"Historial parcial":""}
      seleccionar={()=>{limpiar();marcar(new Set(salida.slice(0,analisis.mitad).map(f=>f.indice)));}}/>}
    {revisar && analisis.barrios.length>1 && !elegidas.length && <details className="cb-zonas">
      <summary>Mayor saldo por barrio · {analisis.barrios[0].nombre} · {montoCobro(analisis.barrios[0].saldo)}</summary>
      <div>{analisis.barrios.map(b=><button type="button" key={b.nombre} onClick={()=>{limpiar();zona(b.nombre);}}>
        <span>{b.nombre} · {cantidad(b.n)} cuentas</span><b>{montoCobro(b.saldo)}</b>
      </button>)}</div>
    </details>}
    {mensaje && <span role="status">{mensaje}</span>}
    {seguimiento && elegido && <div className="cb-fila">
      <select aria-label="Reporte" value={id} onChange={e=>{ver("seguimiento");elegir(e.target.value);}}>
        {datos.reportes.map(r=><option value={r.id} key={r.id}>#{r.id} · {fecha(r.creado)} · {r.cantidad} cuentas</option>)}
      </select>
      <button type="button" className="pq-link" disabled={!filas.length || ocupado} onClick={()=>accion("pdf",true)}>PDF original</button>
      {[...new Set(filas.map(f=>f.estado))].map(s=><button key={s} type="button" className="pq-link" aria-pressed={estado===s}
        onClick={()=>{limpiar();filtrar(estado===s?"":s);}}>{s} · {filas.filter(f=>f.estado===s).length}</button>)}
    </div>}
    <div className="cb-fila">
      <label className="pq-search"><Icon name="search"/><input type="search" value={busqueda} placeholder="Abonado, nombre o clave" aria-label="Buscar en cobranza"
        onChange={e=>{limpiar(); buscar(e.target.value);}}/></label>
      <select value={barrio} aria-label="Barrio" onChange={e=>{limpiar();zona(e.target.value);}}>
        <option value="">Todos los barrios</option>
        {barrios.map(b=><option key={b}>{b}</option>)}
      </select>
      {revisar && datos.nuevos>0 && <label><input type="checkbox" checked={modo==="nuevos"} onChange={()=>{limpiar();cambiar(modo==="nuevos"?"revisar":"nuevos");}}/> Solo nuevos · {datos.nuevos}</label>}
      <div className="cb-acciones">
        {revisar && <select aria-label="Informe para PDF e impresión" value={formato} onChange={e=>formatoSalida(e.target.value)}>
          <option value="lista">Listado de cobranza</option><option value="estado">Estado de cartera</option><option value="barrios">Cartera por barrio</option>
        </select>}
        <SalidaBotones onSalida={accion} disabled={ocupado || !salida.length || (listado && limite)} notify={avisar}/>
        <button className="pq-btn" type="button" disabled={ocupado || !salida.length} onClick={()=>accion("excel")}>Excel · Detalle</button>
        <button className="pq-btn" type="button" disabled={ocupado || !salida.length || (listado && limite)} onClick={()=>accion("whatsapp")}>WhatsApp</button>
      </div>
    </div>
    <div className="cb-fila cb-total" role="status">
      <strong>{cantidad(salida.length)} {elegidas.length ? "seleccionados" : "registros"} · {montoCobro(suma)}</strong>
      {elegidas.length>0 && <button className="pq-link" type="button" onClick={limpiar}>Quitar selección</button>}
      {seguimiento && resultado.n>0 && <span>Variación neta · {montoCobro(resultado.cambio)} · {resultado.n} comparables</span>}
      {listado && limite ? "Hasta 1,000 cuentas por listado PDF. Excel admite el detalle completo." : revisar && !listado ? "Informe financiero · "+(barrio||"Todos los barrios") : revisar ?
        (emitido ? "Reporte #" + emitido.id + " en seguimiento" : "Agua activa · Los reportes se guardan en Seguimiento.") : modo==="notas" ? "Notas de este corte" :
        seguimiento ? "La variación del saldo no confirma un pago." : modo==="excluidos" ? "Exclusiones de este corte" : "Fuera del listado de cobranza"}
    </div>
    {error && <p role="alert">{error}</p>}
    {adjuntar && <p>Adjuntá el PDF descargado en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</p>}
    {editar && <div className="cb-fila cb-editar">
      <strong>Abonado {editar.id}</strong>
      <input aria-label="Observación" placeholder="Observación opcional" maxLength={300} value={editar.nota} onChange={e=>modificar({...editar,nota:e.target.value})}/>
      <label><input type="checkbox" checked={editar.excluido} onChange={e=>modificar({...editar,excluido:e.target.checked})}/> Excluir en este corte</label>
      <button className="pq-btn" type="button" disabled={ocupado} onClick={guardarNota}>Guardar</button>
      <button className="pq-link" type="button" onClick={()=>modificar(null)}>Cancelar</button>
    </div>}
    <div className="pq-table-wrap" key={[pag,modo,barrio,busqueda,estado].join("|")}>
      <table className="pq-table">
        <thead><tr>
          <th><input type="checkbox" aria-label="Seleccionar todos los resultados filtrados" checked={todos}
            onChange={()=>{emitir(null); marcar(todos?new Set():new Set(lista.map(f=>f.indice)));}}/></th>
          <th>Abonado</th><th>Titular y clave</th><th>Barrio</th>
          {revisar && <><th className="cb-num">Capital</th><th className="cb-num">Intereses</th></>}
          {seguimiento && <th>Saldo inicial</th>}<th>Saldo actual</th>{revisar && <th>Impreso</th>}<th>{seguimiento?"Variación":"Observación"}</th>
        </tr></thead>
        <tbody>{visibles.map(f=><tr key={f.indice} className={seleccion.has(f.indice)?"is-selected":""}>
          <td><input type="checkbox" aria-label={"Seleccionar "+(f.id || f.clave)} checked={seleccion.has(f.indice)} onChange={()=>{
            const s = new Set(seleccion); if(s.has(f.indice)) s.delete(f.indice); else s.add(f.indice); emitir(null); marcar(s);
          }}/></td>
          <td>{(seguimiento ? f.saldo != null : f.unica) ? <button className="pq-link" type="button" onClick={()=>abrir(f.id)}>{f.id}</button> : f.id || "—"}</td>
          <td>{f.nombre || "—"}<small className="cb-sub">{f.clave || "—"}</small></td><td>{f.barrio || "—"}</td>
          {revisar && <><td className="cb-num">{montoCobro(f.capital)}</td><td className="cb-num">{montoCobro(f.intereses)}</td></>}
          {seguimiento && <td className="cb-num">{montoCobro(f.antes)}</td>}<td className="cb-num"><b>{montoCobro(f.saldo)}</b>
            {revisar && hist && <small className="cb-sub">{tendencia(hist.series[f.id])}</small>}
            {seguimiento && f.saldo!=null && <small className="cb-sub">{montoCobro(f.saldo-f.antes)}</small>}</td>
          {revisar && <td><input type="checkbox" aria-label={"Impreso "+f.id} disabled={ocupado} checked={!!f.impreso} onChange={()=>marcarImpresion([f],!f.impreso)}/>
            <button type="button" className="pq-link" disabled={ocupado} title="Seleccionar desde el inicio de la lista filtrada hasta este abonado"
              onClick={()=>{
                const tramo = lista.slice(0,lista.indexOf(f)+1);
                if (tramo.length>1000) return avisar("Seleccioná hasta 1,000 cuentas. Usá Sin imprimir para continuar.");
                emitir(null); avisar(""); marcar(new Set(tramo.map(row=>row.indice)));
                confirmar("Seleccionadas hasta el abonado "+f.id+" · "+tramo.length);
              }}>Hasta aquí</button></td>}
          <td>{seguimiento ? f.estado : f.motivo || <button type="button" className="pq-link" onClick={()=>modificar({...f})}>{f.nota || (f.excluido?"Reincorporar":"Nota o exclusión")}</button>}</td>
        </tr>)}</tbody>
      </table>
      {!lista.length && <p className="cb-mensaje">{seguimiento && !id ? "Aún no hay reportes." : seguimiento && !historia && !error ? "Comparando saldos…" : "Sin resultados"}</p>}
    </div>
    {lista.length>50 && <div className="cb-fila">
      <button type="button" className="pq-link" disabled={!pag} onClick={()=>ir(pag-1)}>Anterior</button>
      {pag+1} de {Math.ceil(lista.length/50)}
      <button type="button" className="pq-link" disabled={(pag+1)*50>=lista.length} onClick={()=>ir(pag+1)}>Siguiente</button>
    </div>}
    {ficha && <FichasConsulta key={ficha} individual ids={[ficha]} apiFetch={api.current} cerrar={()=>abrir("")}/>}
  </div>;
}
