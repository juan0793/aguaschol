import { useState } from "react";
import { GRANULARIDADES, UNIDAD, etiquetaPeriodo, rotuloEje } from "../periodos";

// Cómo se lee cada etapa detrás de un número: [una, varias].
const ETAPA_NOMBRE = { draft: ["borrador", "borradores"], pending: ["por visitar", "por visitar"], visit: ["en visita", "en visita"], confirmed: ["con aviso pendiente", "con aviso pendiente"], regularization: ["en seguimiento", "en seguimiento"], regularized: ["cerrada", "cerradas"], discarded: ["descartada", "descartadas"] };
// Cada cuántas barras va un rótulo en el eje, para que no se encimen.
const PASO_ROTULO = { dia: 5, semana: 3, mes: 1, anio: 1 };
// Techo del eje redondeado a un número fácil de leer y cercano al máximo
// (22 → 25, no 50), para que las barras usen el alto del gráfico.
const techo = (max) => {
  if (max <= 4) return Math.max(max, 1);
  const base = 10 ** Math.floor(Math.log10(max));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((paso) => paso * base).find((valor) => valor >= max);
};
const TOTALES = [["hoy", "Hoy", "dia"], ["semana", "Semana", "semana"], ["mes", "Mes", "mes"], ["anio", "Año", "anio"]];

/**
 * Ritmo de trabajo: fichas levantadas por día, semana, mes o año (barras en un solo
 * azul; el periodo actual en azul profundo; el promedio en línea discontinua) junto a
 * los totales del momento y los barrios con más fichas, que filtran el listado.
 */
export default function RitmoTrabajo({ ritmo, granularidad, onGranularidad, barrioActivo, onBarrio }) {
  const [foco, setFoco] = useState(null);
  const serie = ritmo?.serie || [];
  const max = techo(Math.max(0, ...serie.map((punto) => punto.total)));
  const vacio = !serie.some((punto) => punto.total);
  const actual = serie.at(-1);
  const leido = foco != null ? serie[foco] : actual;
  const totales = ritmo?.totales || {};
  const maxBarrio = Math.max(1, ...(ritmo?.barrios || []).map((item) => item.total));
  const detalle = (punto) => {
    const etapas = Object.entries(punto.etapas || {}).sort((a, b) => b[1] - a[1]).map(([key, value]) => `${value} ${ETAPA_NOMBRE[key]?.[value === 1 ? 0 : 1] || key}`).join(", ");
    return `${etiquetaPeriodo(punto.periodo, granularidad, ritmo?.hoy)}: ${punto.total} ${punto.total === 1 ? "ficha" : "fichas"}${etapas ? ` (${etapas})` : ""}`;
  };

  return <section className="fb-ritmo" aria-labelledby="fb-ritmo-title" aria-busy={!ritmo}>
    <div className="fb-ritmo-main">
      <header className="fb-block-head">
        <h3 id="fb-ritmo-title">Ritmo de trabajo<span className="fb-sr">: fichas levantadas por {UNIDAD[granularidad]}</span></h3>
        <div className="fb-seg" role="group" aria-label="Agrupar por">
          {GRANULARIDADES.map(([key, label]) => <button type="button" key={key} aria-pressed={granularidad === key} className={granularidad === key ? "is-active" : undefined} onClick={() => onGranularidad(key)}>{label}</button>)}
        </div>
      </header>
      {/* Lectura del periodo bajo el cursor (o del actual) y el promedio, en una línea: nunca tapa las barras ni la escala. */}
      <p className={`fb-ritmo-read${foco != null ? " is-focus" : ""}`} aria-live="polite">{ritmo && leido ? detalle(leido) : " "}{foco == null && ritmo?.promedio ? <span> · promedio {ritmo.promedio} por {UNIDAD[granularidad]} con trabajo</span> : null}</p>
      <div className={`fb-chart${vacio ? " is-empty" : ""}`} style={{ "--cols": Math.max(serie.length, 1) }} onPointerLeave={() => setFoco(null)}>
        <div className="fb-chart-scale" aria-hidden="true"><span>{max}</span><span>{Number.isInteger(max / 2) ? max / 2 : (max / 2).toFixed(1)}</span><span>0</span></div>
        <div className="fb-chart-plot">
          {ritmo?.promedio && !vacio ? <i className="fb-chart-avg" style={{ top: `calc(${1 - Math.min(ritmo.promedio / max, 1)} * 64px)` }} aria-hidden="true" /> : null}
          <ol className="fb-chart-bars" aria-label={`Fichas por ${UNIDAD[granularidad]}`}>
            {serie.map((punto, index) => <li key={punto.periodo}>
              <button type="button" className={[index === serie.length - 1 ? "is-current" : "", foco === index ? "is-focus" : ""].filter(Boolean).join(" ") || undefined} aria-label={detalle(punto)} onPointerEnter={() => setFoco(index)} onFocus={() => setFoco(index)} onBlur={() => setFoco(null)}>
                <span style={{ transform: `scaleY(${punto.total / max})` }} />
              </button>
              <small aria-hidden="true" className={index === serie.length - 1 - PASO_ROTULO[granularidad] ? "is-penultimo" : undefined}>{index % PASO_ROTULO[granularidad] === (serie.length - 1) % PASO_ROTULO[granularidad] ? rotuloEje(punto.periodo, granularidad) : ""}</small>
            </li>)}
          </ol>
          {vacio && ritmo ? <p className="fb-chart-empty">Sin fichas levantadas en este periodo con los filtros actuales.</p> : null}
        </div>
      </div>
    </div>
    <aside className="fb-ritmo-side" aria-label="Totales y barrios">
      <dl className="fb-totals">
        {TOTALES.map(([key, label, gran]) => <div key={key} className={gran === granularidad ? "is-current" : undefined}><dt>{label}</dt><dd>{ritmo ? (totales[key] || 0).toLocaleString("es-HN") : "—"}</dd></div>)}
      </dl>
      <h4>Barrios con más fichas</h4>
      {ritmo?.barrios?.length ? <ul className="fb-barrios">
        {ritmo.barrios.slice(0, 5).map((item) => <li key={item.barrio}><button type="button" aria-pressed={barrioActivo === item.barrio} className={barrioActivo === item.barrio ? "is-active" : undefined} title={barrioActivo === item.barrio ? "Quitar el filtro de barrio" : `Ver solo ${item.barrio}`} onClick={() => onBarrio(barrioActivo === item.barrio ? "" : item.barrio)}>
          <span>{item.barrio}</span><i aria-hidden="true"><b style={{ transform: `scaleX(${item.total / maxBarrio})` }} /></i><strong>{item.total}</strong>
        </button></li>)}
      </ul> : <p className="fb-note">{ritmo ? "Sin fichas con estos filtros." : "Cargando…"}</p>}
    </aside>
  </section>;
}
