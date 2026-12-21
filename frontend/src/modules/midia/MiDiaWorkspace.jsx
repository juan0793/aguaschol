import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { greetingFor, isWelcomeVisit } from "../../utils/greeting";
import { leerJson, textoError } from "../reclamos/reclamosFormato";
import BandaAgua, { textoNivel } from "./BandaAgua";
import TarjetaTiempos, { Medalla } from "./TarjetaTiempos";
import { armarAreas, armarPodio, cuandoJornada, fechaLarga, hechoHoy, loPrimero } from "./miDiaDatos";
import { guardarDia, guardarTecnicoVisto, leerDia, leerTecnicoVisto } from "./miDiaMemoria";
import "./miDia.css";

const REFRESCO_MS = 60000;
const hora = (iso) => new Date(iso).toLocaleTimeString("es-HN", { timeZone: "America/Tegucigalpa", hour: "numeric", minute: "2-digit" });

// Mi día: la portada de los técnicos. Todo lo que cada quien tiene pendiente, en una hoja;
// cada renglón abre directamente el reclamo, el lote, la inspección o el barrio.
export default function MiDiaWorkspace({ apiFetch, session, onIr }) {
  const user = session?.user;
  const vistaPrevia = Boolean(user?.preview);
  const [tecnico, setTecnico] = useState(() => (vistaPrevia ? leerTecnicoVisto() : ""));
  const [guardado, setGuardado] = useState(() => leerDia(user?.id, tecnico));
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const pedido = useRef(0);
  const dia = guardado?.dia || null;

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    const numero = ++pedido.current;
    if (!silencioso) setCargando(true);
    try {
      const ruta = `/mi-dia${tecnico ? `?tecnico=${encodeURIComponent(tecnico)}` : ""}`;
      const cuerpo = await leerJson(await apiFetch(ruta), "No se pudo cargar tu día.");
      if (numero !== pedido.current) return;
      const nuevo = { dia: cuerpo, en: new Date().toISOString() };
      setGuardado(nuevo);
      guardarDia(user?.id, tecnico, nuevo);
      setError("");
    } catch (reason) {
      if (numero === pedido.current) setError(textoError(reason, "Sin señal."));
    } finally {
      if (numero === pedido.current) setCargando(false);
    }
  }, [apiFetch, tecnico, user?.id]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") cargar({ silencioso: true }); };
    const intervalo = window.setInterval(tick, REFRESCO_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("online", tick);
    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("online", tick);
    };
  }, [cargar]);

  const verTecnico = (id) => { setTecnico(id); guardarTecnicoVisto(id); setGuardado(null); };
  const persona = vistaPrevia ? { full_name: dia?.tecnico?.nombre } : user;
  const primero = dia ? loPrimero(dia) : null;
  const areas = dia ? armarAreas(dia) : null;
  const pendientes = areas?.pendientes || [];
  const sinPendientes = areas?.fallidas.length
    ? "Lo que cargó está al día."
    : !dia?.vinculado ? "No hay inspecciones ni casas por revisar."
      : vistaPrevia ? "Está al día: no tiene nada pendiente." : "Estás al día: no tienes nada pendiente.";

  return <section className="md" aria-labelledby="md-titulo" aria-busy={cargando}>
    {vistaPrevia ? <div className="md-vista">
      <label htmlFor="md-tecnico">Estás viendo el día de</label>
      <select id="md-tecnico" value={dia?.tecnico?.id || ""} onChange={(event) => verTecnico(event.target.value)} disabled={!dia?.tecnicos?.length}>
        {dia?.tecnicos?.length
          ? dia.tecnicos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)
          : <option value="">{dia ? "Sin técnicos activos" : "Cargando…"}</option>}
      </select>
    </div> : null}

    <div className="md-hoja">
      <BandaAgua pendientes={dia?.reclamos?.pendientes} respondidos={dia?.reclamos?.respondidos_ciclo} listo={Boolean(dia)}>
        <div className="md-saludo">
          <h1 id="md-titulo">{greetingFor({ fullName: persona?.full_name, username: persona?.username, firstVisit: !vistaPrevia && isWelcomeVisit(user) })}</h1>
          <p>{dia ? fechaLarga(dia.hoy) : " "}</p>
        </div>
        <div className="md-primero">
          {!dia ? (error ? null : <span className="md-hueco" aria-hidden="true" />) : primero ? <>
            <p>{primero.frase}</p>
            <button type="button" className="md-btn is-claro" onClick={() => onIr(primero.destino)}>{primero.accion}<Icon name="arrowRight" /></button>
          </> : <p>{sinPendientes}</p>}
        </div>
        {dia?.reclamos ? <p className="ba-nivel md-nivel">{textoNivel({ pendientes: dia.reclamos.pendientes, respondidos: dia.reclamos.respondidos_ciclo })}</p> : null}
      </BandaAgua>

      {error && dia ? <p className="md-franja" role="status">
        <span>{error} A las {hora(guardado.en)} tenías esto:</span>
        <button type="button" className="md-enlace" onClick={() => cargar()} disabled={cargando}>{cargando ? "Reintentando…" : "Reintentar"}</button>
      </p> : null}

      <Podio podio={armarPodio(dia?.completados, { vistaPrevia })} />

      <div className="md-cuerpo">
        <div className="md-areas">
          {!dia ? (error ? <div className="md-sin-datos" role="alert">
            <strong>No se pudo cargar tu día</strong>
            <span>{error}</span>
            <button type="button" className="md-btn is-primario" onClick={() => cargar()} disabled={cargando}>{cargando ? "Reintentando…" : "Reintentar"}</button>
          </div> : <div className="md-cargando" role="status" aria-label="Cargando tu día">{[0, 1, 2].map((fila) => <span key={fila} />)}</div>) : <>
            {pendientes.map((area) => <Area key={area.clave} area={area} onIr={onIr} />)}
            {!pendientes.length && !areas.fallidas.length && dia.vinculado ? <p className="md-aldia">Cuando la oficina te asigne un reclamo, un lote, una inspección o casas por revisar, aparecerá aquí.</p> : null}
            {areas.fallidas.map((area) => <p className="md-falla" key={area.clave}>
              <span>{area.nombre}: no se pudo cargar.</span>
              <button type="button" className="md-enlace" onClick={() => cargar()} disabled={cargando}>Reintentar</button>
            </p>)}
            {areas.libres.length > 0 && pendientes.length > 0 ? <p className="md-libres">
              <Icon name="checkCircle" />
              <span>Sin pendientes en {areas.libres.map((area, indice) => <span key={area.clave}>
                {indice ? (indice === areas.libres.length - 1 ? " ni en " : ", ") : ""}
                <button type="button" className="md-enlace" onClick={() => onIr(area.destino)}>{area.nombre}</button>
              </span>)}</span>
            </p> : null}
            {dia.vinculado ? null : <p className="md-libres is-aviso">
              <Icon name="warning" />
              <span>{vistaPrevia ? "Este usuario no está enlazado" : "Tu usuario no está enlazado"} con una ficha de personal de campo: aquí no salen lotes ni reclamos. {vistaPrevia ? "Se enlaza en Entregas, pestaña Personal." : "Si repartes facturas, avisa a la oficina."}</span>
            </p>}
          </>}
        </div>
        <Lado dia={dia} onIr={onIr} vistaPrevia={vistaPrevia} />
      </div>
    </div>
  </section>;
}

// Los tres primeros del ciclo: medalla llena si ya terminó, solo el aro si va en camino.
function Podio({ podio }) {
  const [lugar, setLugar] = useState(0);
  if (!podio) return null;
  const abierto = podio.lista.find((fila) => fila.lugar === lugar && fila.tiempos);
  return <section className={`md-podio${podio.propio ? " is-propio" : ""}`} aria-labelledby="md-podio-titulo">
    <h2 id="md-podio-titulo">{podio.titulo}</h2>
    <ol>
      {podio.lista.map((fila) => <li key={fila.lugar} className={fila.propio ? "is-propio" : ""}>
        <Lugar fila={fila} onAbrir={() => setLugar(fila.lugar)} />
      </li>)}
    </ol>
    {abierto ? <TarjetaTiempos fila={abierto} onCerrar={() => setLugar(0)} /> : null}
  </section>;
}

// Con tiempos, el lugar se toca y abre su tarjeta; un servidor anterior no los manda.
function Lugar({ fila, onAbrir }) {
  const contenido = <>
    <Medalla fila={fila} />
    <span><b>{fila.nombre}</b><small>{fila.detalle}</small></span>
  </>;
  return fila.tiempos
    ? <button type="button" className="md-lugar" aria-haspopup="dialog" title="Ver sus tiempos por barrio" onClick={onAbrir}>{contenido}<Icon name="chevronRight" /></button>
    : <div className="md-lugar">{contenido}</div>;
}

function Area({ area, onIr }) {
  const restan = area.clave === "clandestinos" ? 0 : area.dato.pendientes - area.items.length;
  return <section className={`md-area is-${area.clave}`} aria-label={area.nombre}>
    <button type="button" className="md-area-cabeza" onClick={() => onIr(area.destino)}>
      <strong className="md-cifra">{area.dato.pendientes}</strong>
      <span><b>{area.titulo}</b>{area.detalle ? <small>{area.detalle}</small> : null}</span>
    </button>
    <ul>
      {area.items.map((item) => <li key={item.id}>
        <button type="button" onClick={() => onIr(item.destino)}>
          <span className={`md-espera is-${item.marca.tono}`}>{item.marca.antes ? `${item.marca.antes} ` : ""}<b>{item.marca.cifra}</b> {item.marca.unidad}</span>
          <span className="md-item">
            <b>{item.titulo}</b>
            {item.detalle || item.clave ? <small>{item.detalle}{item.clave ? <>{item.detalle ? " · " : ""}<strong>{item.clave}</strong></> : null}</small> : null}
          </span>
          <Icon name="chevronRight" />
        </button>
      </li>)}
      {restan > 0 ? <li><button type="button" className="md-mas" onClick={() => onIr(area.destino)}>Ver {restan} más</button></li> : null}
    </ul>
  </section>;
}

// En el teléfono el buscador de claves ya está arriba: ahí ese atajo no sale.
const ATAJOS = [
  { vista: "map", icono: "map", texto: "Marcar punto GPS" },
  { vista: "planos", icono: "plano", texto: "Ver planos" },
  { vista: "lookup", icono: "search", texto: "Buscar una clave", clase: "is-buscar" }
];

function Lado({ dia, onIr, vistaPrevia }) {
  const hecho = hechoHoy(dia?.hecho);
  const plan = dia?.entregas?.barrios_reparto ? dia.entregas.plan_manana : null;
  return <aside className="md-lado">
    <nav className="md-atajos" aria-label="Atajos">
      {ATAJOS.map((atajo) => <button type="button" key={atajo.vista} className={atajo.clase} onClick={() => onIr({ tipo: "vista", vista: atajo.vista })}><Icon name={atajo.icono} /><span>{atajo.texto}</span></button>)}
    </nav>
    {plan ? <section className={`md-plan${plan.barrios.length ? "" : " is-falta"}`}>
      <h2>Para {cuandoJornada(plan.fecha, dia.hoy)}</h2>
      {plan.barrios.length
        ? <p>{plan.barrios.map((barrio) => barrio.nombre).join(", ")}</p>
        : <p>{vistaPrevia ? "No ha anotado qué barrio va a trabajar." : "Todavía no anotas qué barrio vas a trabajar."}</p>}
      {vistaPrevia ? null : plan.barrios.length
        ? <button type="button" className="md-enlace" onClick={() => onIr({ tipo: "plan" })}>Cambiar</button>
        : <button type="button" className="md-btn is-borde" onClick={() => onIr({ tipo: "plan" })}>Anotar plan</button>}
    </section> : null}
    {dia ? <section>
      <h2>Hoy {vistaPrevia ? "lleva" : "llevas"}</h2>
      {hecho.length
        ? <ul className="md-hecho">{hecho.map((item) => <li key={item.clave}><b>{item.total}</b> {item.texto}</li>)}</ul>
        : <p>{dia.hecho ? "Nada registrado todavía." : "No se pudo cargar."}</p>}
    </section> : null}
  </aside>;
}
