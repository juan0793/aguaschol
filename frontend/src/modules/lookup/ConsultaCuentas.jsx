import AvisosComerciales from "./AvisosComerciales";
import { Asignar, Inspecciones, Facturas } from "./ActividadComercial";
import BuscarCuenta from "./BuscarCuenta";
import { Fragment, Suspense, useEffect, useState } from "react";
import { EntregasPage, ReclamosWorkspace } from "../../app/lazyModules";
import { ModuleSkeleton } from "../../components/ds/Skeleton";
import { Archive, MessageSquareWarning, Scale, ClipboardList, ClipboardCheck, Receipt, Search, LogOut, KeyRound } from "lucide-react";
import { roleLabel } from "../../utils/formatting";
import logo from "../../assets/logo-aguas-choluteca.png";
import "./consultaCuentas.css";

// El perfil "Reclamos" es el supervisor de entregas: además de buscar cuentas abre
// Control de entregas completo (con su Cuadre por técnico) y Reclamos de entrega.
const NAV_SUPERVISOR = [["buscar","Buscar clave",Search],["entregas","Control de entregas",Archive],["cuadre","Cuadre por técnico",Scale],["reclamos","Reclamos de entrega",MessageSquareWarning]];
const NAV_COMERCIAL = [["buscar","Buscar clave",Search],["pendientes","Por realizar",ClipboardList],["hechas","Realizadas",ClipboardCheck],["facturas","Facturas por día",Receipt]];
const vistaInicial = supervisor => supervisor && /^#entregas\//.test(window.location.hash) ? "entregas" : "buscar";
const enCuadre = () => /^#entregas\/cuadre\b/.test(window.location.hash);

export default function ConsultaCuentas({user, session, apiFetch, showAlert, onPassword, onLogout}) {
  const comercial = user.role==="comercializacion";
  const supervisor = user.role==="reclamos";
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
  const [cuenta,asignarCuenta]=useState(null);
  return <div className="cc">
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
    {vista==="facturas"?<Facturas api={apiFetch}/>:vista==="asignar"?<Asignar api={apiFetch} cuenta={cuenta} preview={user.preview} cancelar={()=>ver("buscar")} creada={n=>{notificar(n);ver("pendientes");}}/>:
    vista!=="buscar"?<Inspecciones api={apiFetch} finalizadas={vista==="hechas"} aviso={aviso} nueva={()=>{ver("buscar");notificar("Elegí una cuenta y pulsá Nueva inspección.");}}/>:<>
      {aviso && <p className="cc-aviso" role="status">{aviso}</p>}
      <BuscarCuenta apiFetch={apiFetch} puedeImprimir={comercial || supervisor}
        onNuevaInspeccion={comercial ? c=>{asignarCuenta(c);ver("asignar");} : null}/>
    </>}</main>}</div>
  </div>;
}
