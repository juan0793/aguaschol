import { SERVICE_COLUMNS } from "../requests/utils/serviceTable";
import { ImpresionEstado } from "../requests/estadoCuenta/EstadoCuentaImpresion";
import { desglosarSaldo } from "../requests/estadoCuenta/estadoCuentaDatos";
import { createReportId } from "../../utils/printDocument";
import { informeCuenta } from "./informeCuenta";
import AvisosComerciales from "./AvisosComerciales";
import { Asignar, Inspecciones, Facturas } from "./ActividadComercial";
import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { EntregasPage, ReclamosWorkspace } from "../../app/lazyModules";
import { ModuleSkeleton } from "../../components/ds/Skeleton";
import { Archive, MessageSquareWarning, Scale, Printer, FileDown, MessageCircle, ClipboardPlus, Info, ClipboardList, ClipboardCheck, Receipt, Search, X, ArrowRight, Droplets, Landmark, CalendarDays, LogOut, KeyRound } from "lucide-react";
import { roleLabel } from "../../utils/formatting";
import logo from "../../assets/logo-aguas-choluteca.png";
import "./consultaCuentas.css";

const moneda = new Intl.NumberFormat("es-HN",{style:"currency",currency:"HNL"});
const dinero = n => n == null ? "Sin dato" : moneda.format(n);
const fecha = new Intl.DateTimeFormat("es-HN", {day:"numeric",month:"long",year:"numeric",timeZone:"America/Tegucigalpa"});
function Saldo({registro:r, municipal}) {
  const saldo = desglosarSaldo({tarifa:r.monto, intereses:r.intereses, total:r.total});
  const deuda = saldo.estado==="deuda" && r.monto>=0 && r.intereses>=0 && r.monto!=null && r.intereses!=null;
  return <div className="cc-saldo">
    <div className="cc-cifra">
      <span>{saldo.estado==="a-favor"?"Saldo a favor":"Saldo total"}</span>
      <strong>{dinero(r.total==null?null:Math.abs(r.total))}</strong>
    </div>
    {deuda && <div className="cc-linea" aria-hidden="true"><i style={{width:saldo.parteCapital+"%"}}/></div>}
    <dl>
      <div><dt>{municipal?"Monto":"Capital"}</dt><dd>{dinero(r.monto)}{deuda && <small>{saldo.parteCapital}%</small>}</dd></div>
      <div><dt>Intereses</dt><dd>{dinero(r.intereses)}{deuda && <small>{saldo.parteIntereses}%</small>}</dd></div>
    </dl>
  </div>;
}

function Fuente({municipal=false, fuente, registros, soloLote}) {
  const titulo = municipal ? "Alcaldía Municipal" : "Aguas de Choluteca";
  const Icono = municipal ? Landmark : Droplets;
  return <section className={municipal?"cc-fuente cc-municipal":"cc-fuente"} aria-label={titulo}>
    <header><Icono size={21}/><h2>{titulo}</h2></header>
    {!registros.length && <p className="cc-ausente">{fuente.disponible?"Sin coincidencia en este padrón.":"Padrón no disponible."}</p>}
    {registros.map((r,i)=><article key={i}>
      <div className="cc-clave">{!municipal && <b>Abonado {r.abonado}</b>}<span>Clave {r.clave}</span></div>
      <h3>{r.nombre || "Titular sin registrar"}</h3>
      <p>{r.direccion || "Sin dirección registrada"}</p>
      {(!municipal || r.monto!=null || r.intereses!=null) && <Saldo registro={r} municipal={municipal}/>}
      {municipal ? <dl className="cc-extra"><div><dt>Último período pagado</dt><dd>{r.periodo || "Sin dato"}</dd></div></dl>
      : <div className="cc-servicios">
        <h4>Servicios activos</h4>
        {SERVICE_COLUMNS.filter(([key])=>r.servicios.includes(key)).map(([key,label])=><span key={key}>{label}</span>)}
        {!r.servicios.length && <span className="cc-sin-servicios">Ninguno</span>}
      </div>}
    </article>)}
    {/* Un solo aviso aunque el lote tenga varios registros municipales. */}
    {soloLote && registros.length>0 && <p className="cc-lote"><Info size={18}/>Solo coincide el lote. La información municipal corresponde al predio completo.</p>}
    <footer><CalendarDays size={15}/>{fuente.fecha && Number.isFinite(Date.parse(fuente.fecha))?"Actualizado el "+fecha.format(new Date(fuente.fecha)):"Fecha de actualización no disponible"}</footer>
  </section>;
}

// El perfil "Reclamos" es el supervisor de entregas: además de buscar cuentas abre
// Control de entregas completo (con su Cuadre por técnico) y Reclamos de entrega.
const NAV_SUPERVISOR = [["buscar","Buscar clave",Search],["entregas","Control de entregas",Archive],["cuadre","Cuadre por técnico",Scale],["reclamos","Reclamos de entrega",MessageSquareWarning]];
const NAV_COMERCIAL = [["buscar","Buscar clave",Search],["pendientes","Por realizar",ClipboardList],["hechas","Realizadas",ClipboardCheck],["facturas","Facturas por día",Receipt]];
const vistaInicial = supervisor => supervisor && /^#entregas\//.test(window.location.hash) ? "entregas" : "buscar";
const enCuadre = () => /^#entregas\/cuadre\b/.test(window.location.hash);

export default function ConsultaCuentas({user, session, apiFetch, showAlert, onPassword, onLogout}) {
  const comercial = user.role==="comercializacion";
  const supervisor = user.role==="reclamos";
  const [hoja,setHoja] = useState(null);
  const [generando,preparar] = useState(false);
  const [vista,ver]=useState(()=>vistaInicial(supervisor));
  const [cuadre,marcarCuadre]=useState(enCuadre);
  useEffect(()=>{
    if (!supervisor) return undefined;
    const cambio = ()=>marcarCuadre(enCuadre());
    window.addEventListener("hashchange",cambio);
    return ()=>window.removeEventListener("hashchange",cambio);
  },[supervisor]);
  function irModulo(id) {
    notificar("");
    if (id==="cuadre" || id==="entregas") {
      const destino = id==="cuadre" ? "#entregas/cuadre" : (cuadre || !/^#entregas\//.test(window.location.hash) ? "#entregas/lotes" : window.location.hash);
      if (window.location.hash!==destino) window.location.hash = destino.slice(1);
      marcarCuadre(id==="cuadre");
      ver("entregas");
      return;
    }
    if (/^#entregas\//.test(window.location.hash)) window.history.replaceState(null,"",window.location.pathname+window.location.search);
    ver(id);
  }
  const abrirLote = id => { window.location.hash = "entregas/lotes?lote="+Number(id); marcarCuadre(false); ver("entregas"); };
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
    avisar("");
    try {
      const respuesta = await apiFetch("/claves/consulta?q="+encodeURIComponent(q),{signal:control.signal,cache:"no-store"});
      const data = await respuesta.json();
      if (control.signal.aborted) return;
      if (!respuesta.ok) throw new Error(data.message || "No se pudo consultar la cuenta.");
      elegir(0);
      mostrar(data);
      avisar(data.resultados.length?"":!data.aguas.disponible || !data.alcaldia.disponible?
        "Sin resultados. Al menos uno de los padrones no está disponible.":data.porNombre?"No encontramos ese nombre en Alcaldía.":"No encontramos esa clave o abonado.");
    } catch(e) {
      if (!control.signal.aborted) { mostrar(null); avisar(e.message || "No se pudo consultar. Intentá de nuevo."); }
    }
  }
  function cambiar(valor) {
    cancelar(); manual(false); escribir(valor); mostrar(null); avisar("");
    const q = valor.trim();
    if (/^\d+$/.test(q) || /^\d{1,3}[-. ]\d{1,3}[-. ]\d{1,3}([-. ]\d{1,3})?$/.test(q) || (q.match(/\p{L}/gu)||[]).length>=3)
      timer.current=setTimeout(()=>buscar(valor),/^\d/.test(q)?125:180);
  }
  function limpiar() { cambiar(""); input.current.focus(); }
  const fila = datos?.resultados[indice];
  async function salida(modo) {
    try {
      manual(false);
      const documento = informeCuenta(fila,datos,createReportId());
      if (modo==="imprimir") { setHoja(documento); return; }
      preparar(true);
      const {descargarEstadoCuentaPdf}=await import("../requests/estadoCuenta/estadoCuentaPdf");
      manual(await descargarEstadoCuentaPdf(documento,modo==="whatsapp")==="adjuntar");
    } catch(e) {avisar(e.message);} finally {preparar(false);}
  }
  return <div className="cc">
    {hoja && <ImpresionEstado hoja={hoja} setHoja={setHoja}/>}
    <header className="cc-barra"><div>
      <img src={logo} alt="Aguas de Choluteca"/>
      <b>{roleLabel(user.role)}</b>
      <span>{user.full_name || user.username}</span>
      {(comercial || supervisor) && <AvisosComerciales api={apiFetch} preview={user.preview} onLote={supervisor ? abrirLote : null}/>}
      {!user.preview && <button type="button" title="Cambiar contraseña" aria-label="Cambiar contraseña" onClick={onPassword}><KeyRound/></button>}
      <button type="button" title="Cerrar sesión" aria-label="Cerrar sesión" onClick={onLogout}><LogOut/></button>
    </div></header>
    <div className={comercial || supervisor?"cc-layout":""}>
    {comercial && <nav aria-label="Comercialización">
      {NAV_COMERCIAL.map(([id,label,Icono])=><Fragment key={id}>
        {id==="pendientes" && <small>Inspecciones</small>}
        {id==="facturas" && <small>Entregas</small>}
        <button aria-pressed={vista===id} onClick={()=>{ver(id);notificar("");}}><Icono/>{label}</button></Fragment>)}
    </nav>}
    {supervisor && <nav aria-label="Supervisión de entregas">
      {NAV_SUPERVISOR.map(([id,label,Icono])=><Fragment key={id}>
        {id==="entregas" && <small>Supervisión</small>}
        <button aria-pressed={id==="cuadre"?vista==="entregas" && cuadre:id==="entregas"?vista==="entregas" && !cuadre:vista===id} onClick={()=>irModulo(id)}><Icono/>{label}</button></Fragment>)}
    </nav>}
    {supervisor && vista==="entregas" ? <div className="cc-modulo">
      <Suspense fallback={<ModuleSkeleton title="Control de entregas"/>}>
        <EntregasPage apiFetch={apiFetch} session={session} showAlert={showAlert} navigate={null}/>
      </Suspense>
    </div> : supervisor && vista==="reclamos" ? <main className="cc-modulo reclamos-layout">
      <Suspense fallback={<ModuleSkeleton title="los reclamos de entrega" toolbar={false} rows={6}/>}>
        <ReclamosWorkspace apiFetch={apiFetch} session={session} showAlert={showAlert} focusRequest={null} onFocusConsumed={()=>{}}/>
      </Suspense>
    </main> :
    <main key={vista}>
    {vista==="facturas"?<Facturas api={apiFetch}/>:vista==="asignar"?<Asignar api={apiFetch} cuenta={fila.aguas} preview={user.preview} cancelar={()=>ver("buscar")} creada={n=>{notificar(n);ver("pendientes");}}/>:
    vista!=="buscar"?<Inspecciones api={apiFetch} finalizadas={vista==="hechas"} aviso={aviso} nueva={()=>{ver("buscar");notificar("Elegí una cuenta y pulsá Nueva inspección.");}}/>:<>
      {aviso && <p role="status">{aviso}</p>}
      <div className="cc-busqueda"><h1>Buscar clave</h1>
      <form role="search" onSubmit={e=>{e.preventDefault();buscar(texto);}}>
        <Search size={23}/>
        <input ref={input} autoFocus autoComplete="off" spellCheck={false} maxLength={100} aria-label="Clave catastral, abonado o nombre en Alcaldía"
          placeholder="Clave, abonado o nombre" value={texto} onChange={e=>cambiar(e.target.value)}
          onKeyDown={e=>{if(e.key==="Escape") limpiar();}} onFocus={e=>e.target.select()}/>
        {texto && <button type="button" onClick={limpiar} title="Limpiar (Esc)" aria-label="Limpiar"><X/></button>}
        <button type="submit" className="cc-buscar" aria-label="Buscar"><span>Buscar</span><ArrowRight/></button>
      </form></div>
      <div className="cc-ayuda" role="status">{mensaje || (datos?.hayMas?"Primeras 50 coincidencias. Agregá otro apellido para precisar la búsqueda.":datos?.porNombre?"Resultados por nombre en Alcaldía":!fila?"Buscá por clave, número de abonado o nombre del titular en Alcaldía.":"")}</div>
      <div className="cc-herramientas">
      {datos?.resultados.length>1 && <label className="cc-opciones">{datos.resultados.length} coincidencias
        <select value={indice} onChange={e=>{manual(false);elegir(Number(e.target.value));}}>
          {datos.resultados.map(({aguas,alcaldia},i)=><option key={i} value={i}>{datos.porNombre?[alcaldia[0].nombre,alcaldia[0].clave,alcaldia[0].direccion,aguas && "Abonado "+aguas.abonado].filter(Boolean).join(" · "):[aguas?"Abonado "+aguas.abonado:"Alcaldía",(aguas || alcaldia[0]).clave,(aguas || alcaldia[0]).nombre].join(" · ")}</option>)}
        </select>
      </label>}
      {fila && (comercial || supervisor) && <div className="cc-acciones">
        {fila.aguas && comercial && <button className="cc-buscar" onClick={()=>{cancelar();ver("asignar");}}><ClipboardPlus/>Nueva inspección</button>}
        <button disabled={generando} onClick={()=>salida("imprimir")}><Printer/>Imprimir</button>
        <button disabled={generando} onClick={()=>salida("pdf")}><FileDown/>Guardar PDF</button>
        <button disabled={generando} onClick={()=>salida("whatsapp")}><MessageCircle/>WhatsApp</button>
        {adjuntar && <span>Adjuntá el PDF descargado en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</span>}
      </div>}
      </div>
      {fila && <div className="cc-paneles">
        <Fuente fuente={datos.aguas} registros={fila.aguas?[fila.aguas]:[]}/>
        <Fuente municipal fuente={datos.alcaldia} registros={fila.alcaldia} soloLote={fila.soloLote}/>
      </div>}
    </>}</main>}</div>
  </div>;
}
