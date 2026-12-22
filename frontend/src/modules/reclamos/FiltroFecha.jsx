import { Icon } from "../../components/Icon";
import { modoFecha, moverFecha, periodoHn, periodosHasta, tituloPeriodo } from "./reclamosFormato";

const MODOS = [["", "Todas las fechas"], ["dia", "Un día"], ["mes", "Un mes"], ["anio", "Un año"]];

// Día, mes o año en que entró el reclamo. `valor` es "2026-10-15", "2026-10", "2026" o vacío.
export default function FiltroFecha({ valor, primero, onCambiar }) {
  const ahora = new Date().toISOString();
  const modo = modoFecha(valor);
  const hoy = periodoHn(ahora, modo || "dia");
  const inicio = periodoHn(primero || ahora, modo || "dia");
  // Al cambiar de día a mes o año se conserva el periodo que se estaba viendo.
  const elegirModo = (nuevo) => onCambiar(nuevo ? periodoHn(ahora, nuevo).length < valor.length ? valor.slice(0, periodoHn(ahora, nuevo).length) : periodoHn(ahora, nuevo) : "");
  const nombre = { dia: "Día", mes: "Mes", anio: "Año" }[modo];
  return <div className="rc-fecha" role="group" aria-label="Fecha en que entró">
    <select value={modo} onChange={(event) => elegirModo(event.target.value)} aria-label="Filtrar por fecha">
      {MODOS.map(([id, rotulo]) => <option key={id} value={id}>{rotulo}</option>)}
    </select>
    {modo ? <span className="rc-fecha-paso">
      <button type="button" className="rc-icono-boton" disabled={valor <= inicio} onClick={() => onCambiar(moverFecha(valor, -1))} aria-label={`${nombre} anterior`} title={`${nombre} anterior`}><Icon name="arrowLeft" /></button>
      {modo === "dia"
        ? <input type="date" value={valor} min={inicio} max={hoy} onChange={(event) => { if (event.target.value) onCambiar(event.target.value); }} aria-label="Día" />
        : <select value={valor} onChange={(event) => onCambiar(event.target.value)} aria-label={nombre}>
          {periodosHasta(inicio < valor ? inicio : valor, hoy).map((periodo) => <option key={periodo} value={periodo}>{tituloPeriodo(periodo, modo)}</option>)}
        </select>}
      <button type="button" className="rc-icono-boton" disabled={valor >= hoy} onClick={() => onCambiar(moverFecha(valor, 1))} aria-label={`${nombre} siguiente`} title={`${nombre} siguiente`}><Icon name="arrowRight" /></button>
    </span> : null}
  </div>;
}
