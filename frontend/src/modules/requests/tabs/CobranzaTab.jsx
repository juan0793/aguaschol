import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import { informeCobranza, montoCobro } from "../informeCobranza";
import { useFiltro } from "../useVistaConsulta";
import FichasConsulta from "./FichasConsulta";
import SalidaBotones from "./SalidaBotones";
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
    return !f.motivo && !f.excluido && (modo !== "nuevos" || f.nuevo);
  }), [filas,modo]);
  const barrios = useMemo(() => [...new Set(grupo.map(f => f.barrio).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"es")), [grupo]);
  const lista = useMemo(() => {
    const q = texto(busqueda);
    return grupo.filter(f => (!barrio || f.barrio === barrio) && (!estado || f.estado === estado) &&
      (!q || texto([f.nombre,f.id,f.clave,f.barrio,f.motivo,f.nota].join(" ")).includes(q)));
  }, [grupo, barrio, estado, busqueda]);
  const elegidas = lista.filter(f => seleccion.has(f.indice));
  const salida = elegidas.length ? elegidas : lista;
  const pag = Math.min(pagina, Math.max(0,Math.ceil(lista.length / 50)-1));
  const visibles = lista.slice(pag*50, pag*50+50);
  const suma = salida.reduce((n,f) => n+(f.saldo || 0),0);
  const limpiar = () => { ir(0); marcar(new Set()); emitir(null); modificar(null); manual(false); avisar(""); };
  const ver = m => { limpiar(); cambiar(m); buscar(""); zona(""); filtrar(""); };
  const post = body => consultar(api.current, "", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({corte:datos.corte,...body})});

  async function accion(modoSalida, original = false) {
    if (ocupado || !salida.length) return;
    esperar(true); avisar(""); manual(false);
    try {
      let doc = {filas:salida, corte:datos.corte, fecha:datos.fecha, seguimiento,
        titulo: seguimiento ? "Seguimiento #" + id : modo === "excluidos" ? "Excluidos del corte" : "Inconsistencias"};
      if (revisar) {
        let r = emitido;
        if (!r) {
          r = await post({accion:"reporte",ids:salida.map(f => f.id)});
          emitir(r);
          guardar(d => ({...d,reportes:[{id:r.id,creado:r.creado,corte:r.corte,cantidad:r.filas.length}, ...d.reportes]}));
        }
        doc = {...doc,filas:r.filas,titulo:"Cobranza · Por revisar #" + r.id};
      } else if (original) {
        doc = {titulo:"Cobranza · Por revisar #" + id,corte:elegido.corte,
          filas:filas.map(f=>({...f,saldo:f.antes}))};
      }
      manual(await informeCobranza(doc,modoSalida) === "adjuntar");
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  async function guardarNota() {
    esperar(true);
    try {
      const { id,nota,excluido } = editar;
      await post({accion:"nota",id,nota,excluido});
      limpiar(); model.cobranza.refrescar();
    } catch(e) { avisar(e.message); }
    finally { esperar(false); }
  }

  if (!datos) return <div className="cb-mensaje" role="status">{error || "Leyendo el padrón…"}
    {error && <button type="button" className="pq-btn" onClick={()=>recargar(n=>n+1)}>Reintentar</button>}</div>;
  const limite = salida.length > 1000;
  const excluidos = datos.filas.filter(f => f.excluido).length;
  const todos = lista.length > 0 && elegidas.length === lista.length;
  return <div className="pq-panel cb">
    <div className="cb-fila">
      <div className="pq-segmented" role="group" aria-label="Cobranza">
        {Object.entries(opciones).map(([k, label]) => <button type="button" key={k} className={(k==="revisar"?revisar:modo===k)?"is-active":""}
          aria-pressed={k==="revisar"?revisar:modo===k} onClick={()=>ver(k)}>{label} · {cantidad(k==="seguimiento"?datos.reportes.length:datos[k])}</button>)}
      </div>
      {excluidos>0 && <button type="button" className="pq-link" onClick={()=>ver("excluidos")}>Excluidos · {excluidos}</button>}
      <span>{datos.fecha && fecha(datos.fecha)}</span>
    </div>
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
        <SalidaBotones onSalida={accion} disabled={ocupado || !salida.length || limite} notify={avisar}/>
        <button className="pq-btn" type="button" disabled={ocupado || !salida.length || limite} onClick={()=>accion("whatsapp")}>WhatsApp</button>
      </div>
    </div>
    <div className="cb-fila cb-total" role="status">
      <strong>{cantidad(salida.length)} {elegidas.length ? "seleccionados" : "registros"} · {montoCobro(suma)}</strong>
      {elegidas.length>0 && <button className="pq-link" type="button" onClick={limpiar}>Quitar selección</button>}
      {limite ? "Filtrá o seleccioná hasta 1,000 cuentas por documento." : revisar ?
        (emitido ? "Reporte #" + emitido.id + " en seguimiento" : "Agua activa · Desde L 1,000 · Al generar el listado se guarda en Seguimiento.") :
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
          <th>Abonado</th><th>Titular</th><th>Clave</th><th>Barrio</th>
          {seguimiento && <th>Saldo inicial</th>}<th>Saldo actual</th><th>{seguimiento?"Variación":"Observación"}</th>
        </tr></thead>
        <tbody>{visibles.map(f=><tr key={f.indice} className={seleccion.has(f.indice)?"is-selected":""}>
          <td><input type="checkbox" aria-label={"Seleccionar "+(f.id || f.clave)} checked={seleccion.has(f.indice)} onChange={()=>{
            const s = new Set(seleccion); if(s.has(f.indice)) s.delete(f.indice); else s.add(f.indice); emitir(null); marcar(s);
          }}/></td>
          <td>{(seguimiento ? f.saldo != null : f.unica) ? <button className="pq-link" type="button" onClick={()=>abrir(f.id)}>{f.id}</button> : f.id || "—"}</td>
          <td>{f.nombre || "—"}</td><td>{f.clave || "—"}</td><td>{f.barrio || "—"}</td>
          {seguimiento && <td>{montoCobro(f.antes)}</td>}<td><b>{montoCobro(f.saldo)}</b></td>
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
