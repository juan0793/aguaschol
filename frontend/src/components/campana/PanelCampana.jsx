import { Check, ChevronRight, ClipboardCheck, ClipboardList, Droplets, FileText, Megaphone, MessageSquare, MessageSquareWarning, Package, Settings2, Users, X } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useEffect, useMemo, useRef, useState } from "react";
import { agruparActividad, resumenTrabajo } from "../../modules/actividad/agruparActividad.js";
import { AvisosPush } from "../AvisosPush.jsx";
import { cuandoCorto, destinoDe, iniciales, nombreCorto, personasDe, resumenAviso } from "./campanaDatos.js";
import { Deslizable } from "./Deslizable.jsx";
import "./campana.css";

const ICONOS = { lote: Package, documento: FileText, reclamo: MessageSquareWarning, servicio: Droplets, banco: ClipboardList, inspeccion: ClipboardCheck, difusion: Megaphone, sistema: MessageSquare };
const REVISADOS = 10; // los demás, con "Ver más"
const SIN_INVITACION = "controlaguas.campana.sinInvitacion";
const invitacionQuitada = () => { try { return localStorage.getItem(SIN_INVITACION) === "1"; } catch { return false; } };
const cifra = (total) => Number(total).toLocaleString("es-HN");

export function PanelCampana(props) {
  const { apiFetch, preview, isAdmin, tab, setTab, cerrar, sinLeer, equipoNuevo, pendientes } = props;
  const [ajustes, setAjustes] = useState(false);
  const [invitar, setInvitar] = useState(() => !invitacionQuitada());
  const pestanas = [
    { id: "mensajes", nombre: "Mensajes", nuevos: sinLeer },
    ...(isAdmin ? [{ id: "equipo", nombre: "Equipo", nuevos: equipoNuevo }] : []),
    ...(pendientes.length ? [{ id: "revisar", nombre: "Por revisar", punto: pendientes.some((fila) => fila.nuevo) }] : [])
  ];
  // Si lo pendiente se acaba con la pestaña abierta, se vuelve a los mensajes.
  const actual = pestanas.some(({ id }) => id === tab) ? tab : "mensajes";
  const varias = pestanas.length > 1;

  const conFlechas = (event) => {
    const paso = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
    if (!paso) return;
    event.preventDefault();
    const indice = pestanas.findIndex(({ id }) => id === actual);
    const siguiente = pestanas[(indice + paso + pestanas.length) % pestanas.length].id;
    setTab(siguiente);
    document.getElementById(`campana-tab-${siguiente}`)?.focus();
  };
  const quitarInvitacion = () => {
    try { localStorage.setItem(SIN_INVITACION, "1"); } catch { /* Sin almacenamiento, solo por esta vez. */ }
    setInvitar(false);
  };

  return <>
    <header className="campana-cabeza">
      <h2>Notificaciones</h2>
      <button type="button" className="campana-icono" aria-label="Ajustes de avisos" title="Ajustes de avisos" aria-expanded={ajustes} aria-controls="campana-ajustes" onClick={() => setAjustes(!ajustes)}><Settings2 size={18} /></button>
      <button type="button" className="campana-icono campana-cerrar" aria-label="Cerrar notificaciones" onClick={cerrar}><X size={19} /></button>
    </header>

    {ajustes ? <section id="campana-ajustes" className="campana-ajustes" aria-label="Ajustes de avisos">
      <button type="button" role="switch" aria-checked={!props.silenciado} className="campana-interruptor" onClick={props.cambiarSonido}>
        <span><strong>Sonido</strong><small>Suena al llegar un mensaje o cuando el equipo termina un trabajo</small></span><i aria-hidden="true" />
      </button>
      {preview ? null : <AvisosPush apiFetch={apiFetch} />}
    </section> : null}

    {varias ? <div className="campana-pestanas" role="tablist" aria-label="Tipo de notificación" onKeyDown={conFlechas}>
      {pestanas.map(({ id, nombre, nuevos, punto }) => <button type="button" role="tab" key={id} id={`campana-tab-${id}`} aria-selected={actual === id} aria-controls="campana-panel" tabIndex={actual === id ? 0 : -1} onClick={() => setTab(id)}>
        {nombre}{nuevos > 0 ? <b>{nuevos > 99 ? "99+" : nuevos}<span className="campana-oculto"> nuevas</span></b> : null}{punto ? <i title="Hay algo nuevo" /> : null}
      </button>)}
    </div> : null}

    <div className="campana-cuerpo" id="campana-panel" key={actual} {...(varias ? { role: "tabpanel", "aria-labelledby": `campana-tab-${actual}` } : {})}>
      {actual === "mensajes" ? <Mensajes {...props} /> : actual === "equipo" ? <Equipo {...props} /> : <PorRevisar {...props} />}
    </div>

    {props.quitado ? <div className="campana-deshacer" role="status"><span>{props.quitado.texto}</span><button type="button" className="campana-enlace" onClick={props.deshacer}>Deshacer</button></div> : null}
    {!preview && !ajustes && invitar && actual === "mensajes" ? <AvisosPush apiFetch={apiFetch} invitacion={{ quitar: quitarInvitacion, ajustes: () => setAjustes(true) }} /> : null}
    {isAdmin && actual === "equipo" ? <footer><button type="button" onClick={props.verActividad}>Ver toda la actividad<ChevronRight size={16} /></button></footer> : null}
    {isAdmin && !preview && actual === "mensajes" ? <footer><button type="button" onClick={props.difundir}><Megaphone size={16} />Escribir a todo el equipo</button></footer> : null}
  </>;
}

function Vacio({ icono: Icono, titulo, children }) {
  return <div className="campana-vacio"><Icono size={22} aria-hidden="true" /><strong>{titulo}</strong><p>{children}</p></div>;
}

function Grupo({ titulo, accion, children }) {
  return <section className="campana-dia">
    <header><h3>{titulo}</h3>{accion}</header>
    <ul><AnimatePresence initial={false}>{children}</AnimatePresence></ul>
  </section>;
}

function Mensajes({ avisos, cargando, error, abrirAviso, marcarLeido, marcarTodos, quitarAvisos }) {
  const [todos, setTodos] = useState(false);
  const nuevos = avisos.filter((aviso) => !aviso.read_at);
  // Lo que es para todo el equipo va arriba hasta que se toca "Entendido".
  const importantes = nuevos.filter((aviso) => aviso.difusion);
  const porLeer = nuevos.filter((aviso) => !aviso.difusion);
  const revisados = avisos.filter((aviso) => aviso.read_at);
  const visibles = todos ? revisados : revisados.slice(0, REVISADOS);
  const fila = (aviso) => <Aviso key={aviso.id} aviso={aviso} abrir={abrirAviso} marcar={marcarLeido} quitar={() => quitarAvisos([aviso.id])} />;
  return <>
    {error ? <p className="campana-error" role="alert">{error}</p> : null}
    {!avisos.length && cargando ? <div className="campana-espera" role="status" aria-label="Cargando mensajes"><i /><i /><i /></div> : null}
    {!avisos.length && !cargando && !error ? <Vacio icono={MessageSquare} titulo="Estás al día">Aquí llegan los mensajes y los avisos de reclamos, inspecciones y entregas.</Vacio> : null}
    {importantes.length ? <section className="campana-dia is-importante">
      <header><h3>Importante para todos</h3></header>
      <ul>{importantes.map((aviso) => <Importante key={aviso.id} aviso={aviso} marcar={marcarLeido} />)}</ul>
    </section> : null}
    {porLeer.length ? <Grupo titulo="Nuevas" accion={<button type="button" className="campana-enlace" onClick={marcarTodos}>Marcar leídas</button>}>{porLeer.map(fila)}</Grupo> : null}
    {revisados.length ? <Grupo titulo="Ya revisadas" accion={<button type="button" className="campana-enlace" onClick={() => quitarAvisos(revisados.map(({ id }) => id))}>Limpiar</button>}>{visibles.map(fila)}</Grupo> : null}
    {visibles.length < revisados.length ? <button type="button" className="campana-mas" onClick={() => setTodos(true)}>Ver {revisados.length - visibles.length} más</button> : null}
  </>;
}

// Un mensaje para todo el equipo se lee completo aquí y se cierra con "Entendido".
function Importante({ aviso, marcar }) {
  return <li className="campana-fila is-difusion">
    <div className="campana-abrir">
      <span className="campana-marca" data-tipo="difusion" aria-hidden="true"><Megaphone size={17} /></span>
      <span className="campana-texto">
        <span className="campana-linea"><strong>{aviso.sender_name || "Control Aguas"}</strong><time dateTime={aviso.created_at}>{cuandoCorto(aviso.created_at)}</time></span>
        <span className="campana-completo">{aviso.body}</span>
      </span>
    </div>
    <button type="button" className="campana-entendido" onClick={() => marcar(aviso.id)}>Entendido</button>
  </li>;
}

function Aviso({ aviso, abrir, marcar, quitar }) {
  const [completo, setCompleto] = useState(false);
  const { tipo, accion } = destinoDe(aviso);
  const { titulo, detalle } = resumenAviso(aviso);
  const Icono = ICONOS[tipo];
  const nuevo = !aviso.read_at;
  // Sin pantalla propia, tocarlo lo muestra completo en su sitio.
  const tocar = () => {
    if (accion) return abrir(aviso);
    setCompleto(!completo);
  };
  // Se marca leído al cerrarlo: si cambiara de grupo al abrirlo, saltaría bajo el dedo.
  const alCerrar = useRef(null);
  alCerrar.current = completo && nuevo ? () => marcar(aviso.id) : null;
  useEffect(() => () => alCerrar.current?.(), []);
  return <Deslizable className={nuevo ? "is-nuevo" : ""} nombre={titulo} quitar={quitar}>
    <button type="button" className="campana-abrir" onClick={tocar} title={accion || undefined} aria-expanded={accion ? undefined : completo}>
      <span className="campana-marca" data-tipo={tipo} aria-hidden="true">{Icono ? <Icono size={17} /> : iniciales(aviso.sender_name || titulo)}</span>
      <span className="campana-texto">
        <span className="campana-linea"><strong>{titulo}</strong><time dateTime={aviso.created_at}>{cuandoCorto(aviso.created_at)}</time></span>
        {completo ? <span className="campana-completo">{aviso.body}</span> : detalle ? <span className="campana-detalle">{detalle}</span> : null}
        {nuevo ? <span className="campana-oculto">Sin leer.</span> : null}{accion ? <span className="campana-oculto">{accion}</span> : null}
      </span>
    </button>
  </Deslizable>;
}

function Equipo({ equipo, errorEquipo, esNueva, abrirTrabajo, quitarTrabajo, limpiarEquipo }) {
  const [persona, setPersona] = useState("");
  const [terminados, setTerminados] = useState(false);
  // Lo que una persona hizo sobre el mismo registro en pocos minutos es un solo trabajo.
  const trabajos = useMemo(() => agruparActividad(equipo), [equipo]);
  const personas = useMemo(() => personasDe(trabajos), [trabajos]);
  const visibles = trabajos.filter((trabajo) => (!persona || String(trabajo.actor_id ?? trabajo.actor_name) === persona) && (!terminados || trabajo.final));
  const nuevos = visibles.filter((trabajo) => trabajo.items.some(esNueva));
  const vistos = visibles.filter((trabajo) => !nuevos.includes(trabajo));
  const cerrados = trabajos.filter((trabajo) => trabajo.final).length;
  const fila = (trabajo) => <Deslizable key={trabajo.id} className={nuevos.includes(trabajo) ? "is-nuevo" : ""} nombre={`${trabajo.actor_name}, ${resumenTrabajo(trabajo)}`} quitar={() => quitarTrabajo(trabajo)}>
    <button type="button" className="campana-abrir" onClick={() => abrirTrabajo(trabajo)}>
      <span className="campana-marca" data-tipo="mensaje" aria-hidden="true">{iniciales(trabajo.actor_name)}{trabajo.final ? <i><Check size={10} strokeWidth={3.5} /></i> : null}</span>
      <span className="campana-texto">
        <span className="campana-linea"><strong className="campana-persona">{trabajo.actor_name}</strong><time dateTime={trabajo.hasta}>{cuandoCorto(trabajo.hasta)}</time></span>
        <span className="campana-detalle">{trabajo.items.length > 1 && trabajo.titulo ? `${trabajo.titulo} · ` : ""}{resumenTrabajo(trabajo)}</span>
        {trabajo.final ? <span className="campana-oculto">Terminado</span> : null}
      </span>
    </button>
  </Deslizable>;
  return <>
    {errorEquipo ? <p className="campana-error" role="alert">{errorEquipo}</p> : null}
    {trabajos.length ? <div className="campana-filtros" role="group" aria-label="Filtrar la actividad">
      {cerrados ? <button type="button" aria-pressed={terminados} onClick={() => setTerminados(!terminados)}><Check size={14} />Terminados <span>{cerrados}</span></button> : null}
      {personas.length > 1 ? personas.map(({ llave, nombre, total }) => <button type="button" key={llave} title={nombre} aria-pressed={persona === llave} onClick={() => setPersona(persona === llave ? "" : llave)}>{nombreCorto(nombre)} <span>{total}</span></button>) : null}
    </div> : null}
    {!trabajos.length && !errorEquipo ? <Vacio icono={Users} titulo="Sin actividad nueva">Aquí verás lo que el equipo hace en fichas, inspecciones, entregas y mapas.</Vacio> : null}
    {trabajos.length && !visibles.length ? <Vacio icono={Users} titulo="Nada con ese filtro">Quita el filtro para ver el resto de la actividad.</Vacio> : null}
    {nuevos.length ? <Grupo titulo="Nuevas">{nuevos.map(fila)}</Grupo> : null}
    {vistos.length ? <Grupo titulo="Ya vistas" accion={persona || terminados ? null : <button type="button" className="campana-enlace" onClick={() => limpiarEquipo(vistos)}>Limpiar</button>}>{vistos.map(fila)}</Grupo> : null}
  </>;
}

function PorRevisar({ pendientes, abrirPendiente }) {
  return <ul className="campana-pendientes">{pendientes.map(({ id, titulo, detalle, total, nuevo }) => <li key={id}>
    <button type="button" onClick={() => abrirPendiente(id)}>
      <span><strong>{titulo}{nuevo ? <i title="Nuevo desde la última vez que entraste"><span className="campana-oculto">, nuevo</span></i> : null}</strong><small>{detalle}</small></span>
      <b>{cifra(total)}</b><ChevronRight size={17} aria-hidden="true" />
    </button>
  </li>)}</ul>;
}
