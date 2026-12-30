import AvisosComerciales from "./AvisosComerciales";
import { Asignar, Inspecciones, Facturas } from "./ActividadComercial";
import BuscarCuenta from "./BuscarCuenta";
import { Fragment, Suspense, useEffect, useRef, useState } from "react";
import { Constancias, EntregasPage, ReclamosComercial, ReclamosWorkspace, ServiciosWorkspace } from "../../app/lazyModules";
import { ModuleSkeleton } from "../../components/ds/Skeleton";
import { Archive, Droplets, FileCheck2, MessageSquareWarning, Scale, ClipboardList, ClipboardCheck, Receipt, Search, LogOut, KeyRound } from "lucide-react";
import { roleLabel } from "../../utils/formatting";
import { fijarVista } from "../../utils/vistaActual";
import { useConteoReclamos } from "../../utils/conteoReclamos";
import logo from "../../assets/logo-aguas-choluteca.png";
import "@fontsource-variable/figtree";
import "./consultaCuentas.css";

// El perfil "Reclamos" es el supervisor de entregas: además de buscar cuentas abre
// Control de entregas completo (con su Cuadre por técnico) y Reclamos de entrega. Aparte, los
// Reclamos de servicio (agua, alcantarillado, basura…), que no son de los técnicos.
const NAV_SUPERVISOR = [["buscar","Buscar clave",Search],["entregas","Control de entregas",Archive],["cuadre","Cuadre por técnico",Scale],["reclamos","Reclamos de entrega",MessageSquareWarning,"Entrega","entrega"],["servicios","Reclamos de servicio",Droplets,"Servicio","servicio"]];
const NAV_COMERCIAL = [["buscar","Buscar clave",Search],["reclamos","Reclamos",MessageSquareWarning],["constancias","Constancias",FileCheck2],["pendientes","Por realizar",ClipboardList],["hechas","Realizadas",ClipboardCheck],["facturas","Facturas por día",Receipt]];
// Entra directo a los reclamos, que es su trabajo; un aviso puede abrir uno en particular.
const vistaInicial = (supervisor,comercial) => !supervisor ? (comercial && reclamoDe(new URL(window.location.href)) ? "reclamos" : "buscar") : /^#entregas\//.test(window.location.hash) ? "entregas" : window.location.hash==="#atrasados" ? "servicios" : "reclamos";
const reclamoDe = url => /^\/reclamos\/?$/.test(url.pathname) ? Number(url.searchParams.get("reclamo")) || null : null;
// Nombre de cada vista para medir el consumo (ver utils/vistaActual.js).
const PANTALLA = {buscar:"lookup",asignar:"inspecciones",pendientes:"inspecciones",hechas:"inspecciones",facturas:"entregas"};
const enCuadre = () => /^#entregas\/cuadre\b/.test(window.location.hash);

export default function ConsultaCuentas({user, session, apiFetch, showAlert, onPassword, onLogout}) {
  const comercial = user.role==="comercializacion";
  const supervisor = user.role==="reclamos";
  const [vista,ver]=useState(()=>vistaInicial(supervisor,comercial));
  fijarVista(PANTALLA[vista] || vista);
  const abiertos = useConteoReclamos(apiFetch,supervisor);
  const [cuadre,marcarCuadre]=useState(enCuadre);
  const [foco,enfocar]=useState(()=>{ const id = (supervisor || comercial) && reclamoDe(new URL(window.location.href)); return id ? {reclamoId:id} : null; });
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
  const abrirReclamo = id => { llenarReclamo(""); irModulo("reclamos"); enfocar({reclamoId:Number(id)}); };
  // Reclamos de servicio lee "#atrasados" y abre esa pestaña.
  const abrirAtrasados = () => { irModulo("servicios"); window.location.hash = "atrasados"; };
  // Tocar una notificación con la app abierta: el service worker manda aquí su dirección.
  const alAviso = useRef(null);
  alAviso.current = destino => {
    if (destino.hash==="#avisos") return window.dispatchEvent(new Event("controlaguas:abrir-campana"));
    if (destino.hash==="#atrasados") return supervisor && abrirAtrasados();
    const lote = supervisor && destino.hash.match(/^#entregas\/lotes\?lote=(\d+)/);
    if (lote) return abrirLote(lote[1]);
    if (/^\/reclamos\/?$/.test(destino.pathname)) { const id = reclamoDe(destino); if (id) abrirReclamo(id); else irModulo("reclamos"); }
  };
  useEffect(()=>{
    if (!(supervisor || comercial) || !("serviceWorker" in navigator)) return undefined;
    const recibir = e=>{
      if (e.data?.type!=="controlaguas:abrir-aviso") return;
      let destino;
      try { destino = new URL(e.data.url,window.location.origin); } catch { return; }
      if (destino.origin===window.location.origin) alAviso.current(destino);
    };
    navigator.serviceWorker.addEventListener("message",recibir);
    return ()=>navigator.serviceWorker.removeEventListener("message",recibir);
  },[supervisor,comercial]);
  const [aviso,notificar]=useState("");
  const [cuenta,asignarCuenta]=useState(null);
  const [paraConstancia,llenarConstancia]=useState({});
  const [quienReclama,llenarReclamo]=useState("");
  return <div className={comercial?"cc is-comercial":"cc"}>
    <header className="cc-barra"><div>
      <img src={logo} alt="Aguas de Choluteca"/>
      <b>{roleLabel(user.role)}</b>
      <span>{user.full_name || user.username}</span>
      {(comercial || supervisor) && <AvisosComerciales api={apiFetch} tokenReclamos={supervisor ? session?.token : null} preview={user.preview} onLote={supervisor ? abrirLote : null} onReclamo={supervisor || comercial ? abrirReclamo : null} onAtrasados={supervisor ? abrirAtrasados : null}/>}
      {!user.preview && <button type="button" title="Cambiar contraseña" aria-label="Cambiar contraseña" onClick={onPassword}><KeyRound/></button>}
      <button type="button" title="Cerrar sesión" aria-label="Cerrar sesión" onClick={onLogout}><LogOut/></button>
    </div></header>
    <div className={comercial || supervisor?"cc-layout":""}>
    {comercial && <nav aria-label="Comercialización">
      {NAV_COMERCIAL.map(([id,label,Icono])=><Fragment key={id}>
        {id==="pendientes" && <small>Inspecciones</small>}
        {id==="facturas" && <small>Entregas</small>}
        <button aria-pressed={vista===id} onClick={()=>{ver(id);notificar("");llenarConstancia({});llenarReclamo("");enfocar(null);}}><Icono/>{label}</button></Fragment>)}
    </nav>}
    {supervisor && <nav aria-label="Supervisión de entregas">
      {NAV_SUPERVISOR.map(([id,label,Icono,corto,cuenta])=><Fragment key={id}>
        {id==="entregas" && <small>Supervisión</small>}
        {id==="reclamos" && <small>Reclamos</small>}
        <button aria-pressed={id==="cuadre"?vista==="entregas" && cuadre:id==="entregas"?vista==="entregas" && !cuadre:vista===id} onClick={()=>irModulo(id)} aria-label={corto && label+(abiertos[cuenta] ? `, ${abiertos[cuenta]} sin cerrar` : "")}><Icono/>{corto ? <><span className="cc-nav-largo">{label}</span><span className="cc-nav-corto">{corto}</span>{abiertos[cuenta] ? <em>{abiertos[cuenta]}</em> : null}</> : label}</button></Fragment>)}
    </nav>}
    {supervisor && vista==="entregas" ? <div className="cc-modulo">
      <Suspense fallback={<ModuleSkeleton title="Control de entregas"/>}>
        <EntregasPage apiFetch={apiFetch} session={session} showAlert={showAlert} navigate={null}/>
      </Suspense>
    </div> : supervisor && vista==="reclamos" ? <main className="cc-modulo reclamos-layout">
      <Suspense fallback={<ModuleSkeleton title="los reclamos de entrega" toolbar={false} rows={6}/>}>
        <ReclamosWorkspace apiFetch={apiFetch} session={session} showAlert={showAlert} focusRequest={foco} onFocusConsumed={()=>enfocar(null)}/>
      </Suspense>
    </main> : supervisor && vista==="servicios" ? <main className="cc-modulo reclamos-layout">
      <Suspense fallback={<ModuleSkeleton title="los reclamos de servicio" toolbar={false} rows={6}/>}>
        <ServiciosWorkspace apiFetch={apiFetch} session={session} showAlert={showAlert}/>
      </Suspense>
    </main> :
    <main key={vista}>
    {vista==="constancias"?<Suspense fallback={<ModuleSkeleton title="las constancias" toolbar={false} rows={5}/>}>
      <Constancias apiFetch={apiFetch} user={user} claveInicial={paraConstancia.clave} tipoInicial={paraConstancia.tipo} preview={Boolean(user.preview)}/>
    </Suspense>:vista==="reclamos"?<Suspense fallback={<ModuleSkeleton title="los reclamos" toolbar={false} rows={5}/>}>
      <ReclamosComercial apiFetch={apiFetch} user={user} preview={Boolean(user.preview)} inicial={quienReclama} foco={foco?.reclamoId} cerrarFoco={()=>enfocar(null)}/>
    </Suspense>:vista==="facturas"?<Facturas api={apiFetch}/>:vista==="asignar"?<Asignar api={apiFetch} cuenta={cuenta} preview={user.preview} cancelar={()=>ver("buscar")} creada={n=>{notificar(n);ver("pendientes");}}/>:
    vista!=="buscar"?<Inspecciones api={apiFetch} finalizadas={vista==="hechas"} aviso={aviso} nueva={()=>{ver("buscar");notificar("Elegí una cuenta y pulsá Nueva inspección.");}}/>:<>
      {aviso && <p className="cc-aviso" role="status">{aviso}</p>}
      <BuscarCuenta apiFetch={apiFetch} puedeImprimir={comercial || supervisor}
        onNuevaInspeccion={comercial ? c=>{asignarCuenta(c);ver("asignar");} : null}
        onConstancia={comercial ? (clave,tipo)=>{llenarConstancia({clave,tipo});ver("constancias");} : null}
        onReclamo={comercial ? c=>{llenarReclamo(c.abonado || c.clave);enfocar(null);ver("reclamos");} : null}/>
    </>}</main>}</div>
  </div>;
}
