import { Asignar, Inspecciones, Facturas } from "./ActividadComercial";
import { Fragment, useEffect, useRef, useState } from "react";
import { ClipboardList, ClipboardCheck, Receipt, Search, X, ArrowRight, Droplets, Landmark, CalendarDays, LogOut, KeyRound } from "lucide-react";
import { formatCurrency, roleLabel } from "../../utils/formatting";
import logo from "../../assets/logo-aguas-choluteca.png";
import "./consultaCuentas.css";

const dinero = n => n == null ? "Sin dato" : formatCurrency(n);
const fecha = new Intl.DateTimeFormat("es-HN", {day:"numeric",month:"long",year:"numeric",timeZone:"America/Tegucigalpa"});
const servicios = {agua:"Agua",alcantarillado:"Alcantarillado",barrido:"Barrido",recoleccion:"Recolección",desechos_peligrosos:"Desechos peligrosos"};

function Fuente({municipal=false, fuente, registros, soloLote}) {
  const titulo = municipal ? "Alcaldía Municipal" : "Aguas de Choluteca";
  const Icono = municipal ? Landmark : Droplets;
  return <section className={municipal?"cc-fuente cc-municipal":"cc-fuente"} aria-label={titulo}>
    <header><Icono size={21}/><h2>{titulo}</h2></header>
    {!registros.length && <p className="cc-ausente">{fuente.disponible?"Sin coincidencia en este padrón.":"Padrón no disponible."}</p>}
    {soloLote && <p className="cc-lote">Solo coincide el lote. Los datos municipales corresponden al predio completo.</p>}
    {registros.map((r,i)=><article key={i}>
      <div className="cc-clave">{!municipal && <b>Abonado {r.abonado}</b>}<span>Clave {r.clave}</span></div>
      <h3>{r.nombre || "Titular sin registrar"}</h3>
      <p>{r.direccion || "Sin dirección registrada"}</p>
      <dl>
        <div><dt>{municipal?"Monto":"Capital"}</dt><dd>{dinero(r.monto)}</dd></div>
        <div><dt>Intereses</dt><dd>{dinero(r.intereses)}</dd></div>
        <div className="cc-total"><dt>Saldo total</dt><dd>{dinero(r.total)}</dd></div>
      </dl>
      {municipal ? <>
        {r.monto==null && r.intereses==null && <p>El padrón municipal no incluye importes de deuda.</p>}
        <dl className="cc-extra">
          {r.periodo && <div><dt>Último período pagado</dt><dd>{r.periodo}</dd></div>}
          {r.terreno>0 && <div><dt>Avalúo del terreno</dt><dd>{dinero(r.terreno)}</dd></div>}
          {r.edificacion>0 && <div><dt>Avalúo de construcción</dt><dd>{dinero(r.edificacion)}</dd></div>}
        </dl>
      </> : <p>{r.servicios.map(k=>servicios[k]).join(" · ") || "Sin servicios activos"}</p>}
    </article>)}
    <footer><CalendarDays size={15}/>{fuente.fecha && Number.isFinite(Date.parse(fuente.fecha))?"Actualizado el "+fecha.format(new Date(fuente.fecha)):"Fecha de actualización no disponible"}</footer>
  </section>;
}

export default function ConsultaCuentas({user, apiFetch, onPassword, onLogout}) {
  const comercial = user.role==="comercializacion";
  const [vista,ver]=useState("buscar");
  const [aviso,notificar]=useState("");
  const [adjuntar,manual]=useState(false);
  const [texto, escribir] = useState("");
  const [datos, mostrar] = useState(null);
  const [indice, elegir] = useState(0);
  const [mensaje, avisar] = useState("");
  const input = useRef(null);
  const solicitud = useRef(null);
  const timer = useRef(null);
  function cancelar() {
    clearTimeout(timer.current);
    solicitud.current?.abort();
  }
  useEffect(()=>()=>cancelar(),[]);
  async function buscar(valor) {
    cancelar();
    const q = valor.trim();
    if (!q) return input.current.focus();
    const control = new AbortController();
    solicitud.current = control;
    avisar("Consultando…");
    try {
      const respuesta = await apiFetch("/claves/consulta?q="+encodeURIComponent(q),{signal:control.signal,cache:"no-store"});
      const data = await respuesta.json();
      if (control.signal.aborted) return;
      if (!respuesta.ok) throw new Error(data.message || "No se pudo consultar la cuenta.");
      elegir(0);
      mostrar(data);
      avisar(data.resultados.length?"":!data.aguas.disponible || !data.alcaldia.disponible?
        "Sin resultados. Al menos uno de los padrones no está disponible.":"No encontramos esa clave o abonado. Revisá los números.");
    } catch(e) {
      if (!control.signal.aborted) { mostrar(null); avisar(e.message || "No se pudo consultar. Intentá de nuevo."); }
    }
  }
  function cambiar(valor) {
    cancelar(); manual(false); escribir(valor); mostrar(null); avisar("");
    if (/\d$/.test(valor.trim())) timer.current=setTimeout(()=>buscar(valor),220);
  }
  function limpiar() { cambiar(""); input.current.focus(); }
  const fila = datos?.resultados[indice];
  async function salida(modo) {
    try {
      manual(false);
      const {informeCuenta}=await import("./informeCuenta");
      manual(await informeCuenta(fila,datos,modo)==="adjuntar");
    } catch(e) {avisar(e.message);}
  }
  return <div className="cc">
    <header className="cc-barra"><div>
      <img src={logo} alt="Aguas de Choluteca"/>
      <b>{roleLabel(user.role)}</b>
      <span>{user.full_name || user.username}</span>
      {!user.preview && <button type="button" title="Cambiar contraseña" aria-label="Cambiar contraseña" onClick={onPassword}><KeyRound/></button>}
      <button type="button" title="Cerrar sesión" aria-label="Cerrar sesión" onClick={onLogout}><LogOut/></button>
    </div></header>
    <div className={comercial?"cc-layout":""}>
    {comercial && <nav aria-label="Comercialización">
      {[[ "buscar","Buscar clave",Search],["pendientes","Por realizar",ClipboardList],["hechas","Realizadas",ClipboardCheck],["facturas","Facturas por día",Receipt]].map(([id,label,Icono])=><Fragment key={id}>
        {id==="pendientes" && <small>Inspecciones</small>}
        {id==="facturas" && <small>Entregas</small>}
        <button aria-pressed={vista===id} onClick={()=>{ver(id);notificar("");}}><Icono/>{label}</button></Fragment>)}
    </nav>}
    <main key={vista}>
    {vista==="facturas"?<Facturas api={apiFetch}/>:vista==="asignar"?<Asignar api={apiFetch} cuenta={fila.aguas} preview={user.preview} cancelar={()=>ver("buscar")} creada={n=>{notificar(n);ver("pendientes");}}/>:
    vista!=="buscar"?<Inspecciones api={apiFetch} finalizadas={vista==="hechas"} aviso={aviso} nueva={()=>{ver("buscar");notificar("Elegí una cuenta y pulsá Nueva inspección.");}}/>:<>
      {aviso && <p role="status">{aviso}</p>}
      <h1>Buscar clave</h1>
      <form role="search" onSubmit={e=>{e.preventDefault();buscar(texto);}}>
        <Search size={23}/>
        <input ref={input} autoFocus autoComplete="off" spellCheck={false} maxLength={32} aria-label="Clave catastral o número de abonado"
          placeholder="Clave o número de abonado" value={texto} onChange={e=>cambiar(e.target.value)}
          onKeyDown={e=>{if(e.key==="Escape") limpiar();}} onFocus={e=>e.target.select()}/>
        {texto && <button type="button" onClick={limpiar} title="Limpiar (Esc)" aria-label="Limpiar"><X/></button>}
        <button type="submit" className="cc-buscar" aria-label="Buscar"><span>Buscar</span><ArrowRight/></button>
      </form>
      {!texto && <div className="cc-ayuda">Ingresá una clave como <b>12-04-08-01</b> o un abonado como <b>12690</b>.</div>}
      <div role="status">{mensaje}</div>
      {datos?.resultados.length>1 && <label className="cc-opciones">{datos.resultados.length} coincidencias
        <select value={indice} onChange={e=>elegir(Number(e.target.value))}>
          {datos.resultados.map(({aguas,alcaldia},i)=><option key={i} value={i}>{aguas?"Abonado "+aguas.abonado:"Alcaldía"} · {(aguas || alcaldia[0]).clave} · {(aguas || alcaldia[0]).nombre}</option>)}
        </select>
      </label>}
      {fila && comercial && <div className="cc-acciones">
        {fila.aguas && <button className="cc-buscar" onClick={()=>{cancelar();ver("asignar");}}>Nueva inspección</button>}
        <button onClick={()=>salida("imprimir")}>Imprimir</button>
        <button onClick={()=>salida("pdf")}>Guardar PDF</button>
        <button onClick={()=>salida("whatsapp")}>WhatsApp</button>
        {adjuntar && <span>Adjuntá el PDF descargado en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</span>}
      </div>}
      {fila && <div className="cc-paneles">
        <Fuente fuente={datos.aguas} registros={fila.aguas?[fila.aguas]:[]}/>
        <Fuente municipal fuente={datos.alcaldia} registros={fila.alcaldia} soloLote={fila.soloLote}/>
      </div>}
    </>}</main></div>
  </div>;
}
