import { useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import ConsumoApp from "./ConsumoApp";
import RegistroActividad from "./RegistroActividad";
import { isoDia, sumarDias } from "./jornadas";
import "./actividad.css";

// Actividad del equipo. El Registro dice qué hizo cada quien (de la bitácora, en vivo); el
// Consumo, cuánto le pide cada persona y departamento al servidor (solo administración).
const PERIODOS = [["hoy", "Hoy", 0], ["7d", "7 días", 6], ["30d", "30 días", 29]];

export default function TeamActivityWorkspace({ apiFetch, session, onOpen }) {
  const hoy = isoDia();
  const [vista, setVista] = useState("registro");
  const [periodo, setPeriodo] = useState("7d");
  const [rango, setRango] = useState({ desde: sumarDias(hoy, -6), hasta: hoy });
  const [recarga, setRecarga] = useState(0);
  const [cargando, setCargando] = useState(false);
  const copiaConsumo = useRef({});
  const dias = PERIODOS.find(([clave]) => clave === periodo)?.[2];
  const desde = dias == null ? rango.desde : sumarDias(hoy, -dias);
  const hasta = dias == null ? rango.hasta : hoy;
  const puedeConsumo = session?.user?.role === "admin" && !session.user.preview;
  const consumo = puedeConsumo && vista === "consumo";
  const comunes = { apiFetch, desde, hasta, recarga, onCargando: setCargando };

  return <section className="ta" aria-label="Actividad del equipo">
    <header className="ta-head">
      <div>
        <h1>Actividad del equipo</h1>
        <p>{consumo ? "Cuánto le pide al servidor cada persona y cada departamento." : <>Lo que hacen en el sistema técnicos y operadores, al momento. <span className="ta-live"><i aria-hidden="true" />En vivo</span></>}</p>
      </div>
      {puedeConsumo ? <div className="ta-segmented is-vista" role="group" aria-label="Qué ver">
        {[["registro", "Registro", "activity"], ["consumo", "Consumo", "barChart"]].map(([clave, nombre, icono]) => <button type="button" key={clave} aria-pressed={vista === clave} onClick={() => setVista(clave)}><Icon name={icono} />{nombre}</button>)}
      </div> : null}
    </header>

    <div className="ta-filters">
      <div className="ta-segmented" role="group" aria-label="Periodo">
        {[...PERIODOS, ["rango", "Fechas"]].map(([clave, nombre]) => <button type="button" key={clave} aria-pressed={periodo === clave} onClick={() => setPeriodo(clave)}>{nombre}</button>)}
      </div>
      {periodo === "rango" ? <div className="ta-range">
        <label><span>Desde</span><input type="date" value={rango.desde} max={rango.hasta} onChange={(event) => event.target.value && setRango((actual) => ({ ...actual, desde: event.target.value }))} /></label>
        <label><span>Hasta</span><input type="date" value={rango.hasta} min={rango.desde} max={hoy} onChange={(event) => event.target.value && setRango((actual) => ({ ...actual, hasta: event.target.value }))} /></label>
      </div> : null}
      <button type="button" className="ta-quiet" disabled={cargando} onClick={() => setRecarga((n) => n + 1)}><Icon name="refresh" />{cargando ? "Actualizando…" : "Actualizar"}</button>
    </div>

    {consumo
      ? <ConsumoApp {...comunes} periodo={periodo} copia={copiaConsumo} onDia={(dia) => { setRango({ desde: dia, hasta: dia }); setPeriodo("rango"); }} />
      : <RegistroActividad {...comunes} session={session} onOpen={onOpen} />}
  </section>;
}
