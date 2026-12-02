// Panel de supervisión de Puntos GPS (solo administración): quién marcó cada punto, a qué
// hora, cuánto rindió cada técnico y el informe en PDF por técnico y por horas.
// Las reglas viven en supervisionDatos.js; el PDF en informeTecnicos.js.
import { useMemo, useState } from "react";
import { Download, FileSpreadsheet, LoaderCircle, Map as MapIcon, Printer, RefreshCw, X } from "lucide-react";
import { getMapPointReferenceNote, getMapPointTechnicalDescription } from "../../utils/mapReport";
import { getPointTypeStyle } from "./pointTypes";
import { PointGlyph } from "./PointGlyph";
import {
  FILTRO_VACIO,
  alternarTecnico,
  claveTecnico,
  hayFiltro,
  matrizPorHora,
  resumenEquipo,
  textoDuracion,
  textoHora,
  textoHoraCorta,
  textoHoraRedonda,
  textoPuntos,
  textoRangoHoras,
  textoRitmo,
  textoTecnicos
} from "./supervisionDatos";
import { PAUSA_LARGA_MIN } from "./informeTecnicosPdf";

const PASO_LISTA = 60;

const resumenPunto = (point) =>
  [getMapPointReferenceNote(point), getMapPointTechnicalDescription(point)].filter(Boolean).join(" · ") || "Sin detalles todavía";

function Avatar({ tecnico, size = "md" }) {
  return (
    <span className={`sv-avatar is-${size}`} style={{ "--sv-tec": tecnico.color }} aria-hidden="true">
      {tecnico.iniciales}
    </span>
  );
}

export default function SupervisionPanel({
  tecnicosDia,
  tecnicosFiltro,
  puntosFiltro,
  filtro,
  onFiltro,
  selectedMapPointId,
  onSelectPoint,
  onRefresh,
  loading,
  onExcel,
  onOperaciones,
  onInforme,
  colorDe
}) {
  const [limite, setLimite] = useState(PASO_LISTA);
  const [conMapas, setConMapas] = useState(true);
  const [conDetalle, setConDetalle] = useState(true);
  const [progreso, setProgreso] = useState("");

  const resumen = useMemo(() => resumenEquipo(tecnicosFiltro), [tecnicosFiltro]);
  const matriz = useMemo(() => matrizPorHora(tecnicosDia), [tecnicosDia]);
  const elegidos = useMemo(() => new Set(filtro.tecnicos), [filtro.tecnicos]);
  const maxTecnico = Math.max(1, ...tecnicosDia.map((tecnico) => tecnico.total));
  const filtrado = hayFiltro(filtro);
  const horasDia = matriz.horas;
  const enRango = (hora) => (filtro.desde === null || hora >= filtro.desde) && (filtro.hasta === null || hora <= filtro.hasta);
  const ordenados = useMemo(
    () => [...puntosFiltro].sort((a, b) => new Date(b.created_at) - new Date(a.created_at) || Number(b.id || 0) - Number(a.id || 0)),
    [puntosFiltro]
  );
  const porClave = useMemo(() => new Map(tecnicosDia.map((tecnico) => [tecnico.clave, tecnico])), [tecnicosDia]);

  const cambiarFiltro = (siguiente) => {
    setLimite(PASO_LISTA);
    onFiltro(siguiente);
  };

  const elegirHora = (hora) => {
    const sola = filtro.desde === hora && filtro.hasta === hora;
    cambiarFiltro({ ...filtro, desde: sola ? null : hora, hasta: sola ? null : hora });
  };

  const elegirCasilla = (tecnico, hora) => {
    const misma = filtro.tecnicos.length === 1 && filtro.tecnicos[0] === tecnico.clave && filtro.desde === hora && filtro.hasta === hora;
    cambiarFiltro(misma ? FILTRO_VACIO : { tecnicos: [tecnico.clave], desde: hora, hasta: hora });
  };

  const cambiarRango = (campo, valor) => {
    const hora = valor === "" ? null : Number(valor);
    const siguiente = { ...filtro, [campo]: hora };
    if (siguiente.desde !== null && siguiente.hasta !== null && siguiente.desde > siguiente.hasta) {
      if (campo === "desde") siguiente.hasta = hora;
      else siguiente.desde = hora;
    }
    cambiarFiltro(siguiente);
  };

  const informe = async (imprimir) => {
    if (progreso || !tecnicosFiltro.length) return;
    setProgreso("Preparando…");
    try {
      await onInforme({ imprimir, mapas: conMapas, detalle: conDetalle, onProgreso: setProgreso });
    } finally {
      setProgreso("");
    }
  };

  const alcance = filtro.tecnicos.length === 0
    ? "Todo el equipo"
    : filtro.tecnicos.length === 1
      ? porClave.get(filtro.tecnicos[0])?.nombre || "1 técnico"
      : textoTecnicos(filtro.tecnicos.length);

  if (!tecnicosDia.length) {
    return (
      <div className="pg-empty">
        <strong>Sin puntos en esta jornada</strong>
        <p>Cuando los técnicos marquen puntos, aquí verás quién marcó cada uno y a qué hora.</p>
      </div>
    );
  }

  return (
    <div className="sv">
      <dl className="sv-kpis" aria-label="Cifras de la selección">
        <div><dt>Puntos</dt><dd>{resumen.total.toLocaleString("es-HN")}</dd></div>
        <div><dt>Técnicos</dt><dd>{resumen.tecnicos}</dd></div>
        <div><dt>Horario</dt><dd className="is-small">{resumen.primero ? `${textoHora(resumen.primero)} – ${textoHora(resumen.ultimo)}` : "—"}</dd></div>
        <div><dt>Prom. por hora</dt><dd>{textoRitmo(resumen.ritmo)}</dd></div>
      </dl>

      {filtrado ? (
        <div className="sv-filter" role="status">
          <span><strong>{alcance}</strong> · {textoRangoHoras(filtro)}</span>
          <button type="button" className="sv-clear" onClick={() => cambiarFiltro(FILTRO_VACIO)}><X size={14} />Quitar filtro</button>
        </div>
      ) : null}

      <section className="sv-block" aria-labelledby="sv-tec-title">
        <header className="sv-head">
          <h4 id="sv-tec-title">Técnicos</h4>
          <span className="sv-hint">Toca para ver solo sus puntos</span>
        </header>
        <ul className="sv-techs">
          {tecnicosDia.map((tecnico) => {
            const activo = elegidos.has(tecnico.clave);
            const apagado = elegidos.size > 0 && !activo;
            const pausaLarga = tecnico.total > 1 && tecnico.mayorPausaMin > PAUSA_LARGA_MIN;
            return (
              <li key={tecnico.clave}>
                <button
                  type="button"
                  className={`sv-tech ${activo ? "is-active" : ""} ${apagado ? "is-dim" : ""}`}
                  style={{ "--sv-tec": tecnico.color }}
                  aria-pressed={activo}
                  onClick={() => cambiarFiltro(alternarTecnico(filtro, tecnico.clave))}
                >
                  <Avatar tecnico={tecnico} />
                  <span className="sv-tech-main">
                    <strong>{tecnico.nombre}</strong>
                    <small>
                      {textoHora(tecnico.primero)} – {textoHora(tecnico.ultimo)} · {textoRitmo(tecnico.ritmo)}/h
                      {pausaLarga ? <span className="sv-pause" title={`Desde las ${textoHora(tecnico.pausaDesde)} sin marcar puntos`}>pausa {textoDuracion(tecnico.mayorPausaMin)}</span> : null}
                    </small>
                    <span className="sv-share" aria-hidden="true"><span style={{ width: `${(tecnico.total / maxTecnico) * 100}%` }} /></span>
                  </span>
                  <span className="sv-tech-count">{tecnico.total}<small>{tecnico.total === 1 ? "punto" : "puntos"}</small></span>
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="sv-block" aria-labelledby="sv-hora-title">
        <header className="sv-head">
          <h4 id="sv-hora-title">Rendimiento por hora</h4>
          <span className="sv-hint">Toca una casilla o una hora</span>
        </header>
        <div className="sv-heat-wrap">
          <table className="sv-heat" style={{ "--sv-cols": horasDia.length }}>
            <thead>
              <tr>
                <th scope="col"><span className="pg-visually-hidden">Técnico</span></th>
                {horasDia.map((hora) => (
                  <th key={hora} scope="col">
                    <button type="button" className={`sv-hour ${filtro.desde === hora && filtro.hasta === hora ? "is-active" : ""} ${enRango(hora) ? "" : "is-dim"}`} onClick={() => elegirHora(hora)} aria-label={`Ver de ${textoHoraRedonda(hora)} a ${textoHoraRedonda(hora + 1)}`}>
                      {textoHoraCorta(hora)}
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {matriz.filas.map((fila) => {
                const apagado = elegidos.size > 0 && !elegidos.has(fila.tecnico.clave);
                return (
                  <tr key={fila.tecnico.clave} className={apagado ? "is-dim" : ""}>
                    <th scope="row" title={fila.tecnico.nombre}><Avatar tecnico={fila.tecnico} size="sm" /></th>
                    {fila.conteos.map((valor, indice) => {
                      const hora = horasDia[indice];
                      const peso = valor ? 0.16 + 0.74 * (valor / Math.max(1, matriz.maximo)) : 0;
                      return (
                        <td key={hora}>
                          <button
                            type="button"
                            className={`sv-cell ${valor ? "" : "is-zero"} ${enRango(hora) ? "" : "is-dim"} ${peso > 0.55 ? "is-strong" : ""}`}
                            style={{ "--sv-tec": fila.tecnico.color, "--sv-w": `${Math.round(peso * 100)}%` }}
                            onClick={() => elegirCasilla(fila.tecnico, hora)}
                            disabled={!valor}
                            aria-label={`${fila.tecnico.nombre}, de ${textoHoraRedonda(hora)} a ${textoHoraRedonda(hora + 1)}: ${textoPuntos(valor)}`}
                          >
                            {valor || ""}
                          </button>
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">Eq.</th>
                {matriz.totales.map((valor, indice) => (
                  <td key={horasDia[indice]}>
                    <span className={`sv-total ${enRango(horasDia[indice]) ? "" : "is-dim"}`} title={`${textoPuntos(valor)} del equipo`}>
                      <span className="sv-total-bar" style={{ height: `${(valor / Math.max(1, matriz.maximoTotal)) * 100}%` }} />
                      <span className="sv-total-n">{valor || ""}</span>
                    </span>
                  </td>
                ))}
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="sv-range">
          <label>
            <span>Desde</span>
            <select value={filtro.desde ?? ""} onChange={(event) => cambiarRango("desde", event.target.value)}>
              <option value="">Inicio</option>
              {horasDia.map((hora) => <option key={hora} value={hora}>{textoHoraRedonda(hora)}</option>)}
            </select>
          </label>
          <label>
            <span>Hasta</span>
            <select value={filtro.hasta ?? ""} onChange={(event) => cambiarRango("hasta", event.target.value)}>
              <option value="">Final</option>
              {horasDia.map((hora) => <option key={hora} value={hora}>{textoHoraRedonda(hora + 1)}</option>)}
            </select>
          </label>
        </div>
      </section>

      <section className="sv-block sv-report" aria-labelledby="sv-inf-title">
        <header className="sv-head">
          <h4 id="sv-inf-title">Informe de trabajo</h4>
          <span className="sv-hint">{alcance} · {textoRangoHoras(filtro)}</span>
        </header>
        <p className="sv-report-copy">
          {textoPuntos(resumen.total)} de {textoTecnicos(resumen.tecnicos)}: resumen del equipo, rendimiento por hora y una hoja por técnico con su mapa y cada punto.
        </p>
        <div className="sv-checks">
          <label><input type="checkbox" checked={conMapas} onChange={(event) => setConMapas(event.target.checked)} />Mapas</label>
          <label><input type="checkbox" checked={conDetalle} onChange={(event) => setConDetalle(event.target.checked)} />Detalle de cada punto</label>
        </div>
        <div className="sv-report-actions">
          <button type="button" className="pg-button is-primary" onClick={() => informe(false)} disabled={Boolean(progreso) || !resumen.total}>
            {progreso ? <LoaderCircle size={16} className="sv-spin" /> : <Download size={16} />}Descargar PDF
          </button>
          <button type="button" className="pg-button" onClick={() => informe(true)} disabled={Boolean(progreso) || !resumen.total}>
            <Printer size={16} />Imprimir
          </button>
        </div>
        {progreso ? <p className="pg-note" role="status">{progreso}</p> : null}
        <div className="sv-links">
          <button type="button" className="pg-link-button" onClick={onRefresh} disabled={loading}><RefreshCw size={15} />{loading ? "Actualizando…" : "Actualizar"}</button>
          <button type="button" className="pg-link-button" onClick={onExcel}><FileSpreadsheet size={15} />Excel de la jornada</button>
          <button type="button" className="pg-link-button" onClick={onOperaciones}><MapIcon size={15} />Operaciones</button>
        </div>
      </section>

      <section className="sv-block" aria-labelledby="sv-pts-title">
        <header className="sv-head">
          <h4 id="sv-pts-title">Puntos {filtrado ? "de la selección" : "de la jornada"}</h4>
          <span className="pg-count">{ordenados.length}</span>
        </header>
        {ordenados.length ? (
          <ol className="pg-list sv-list">
            {ordenados.slice(0, limite).map((point) => {
              const tecnico = porClave.get(claveTecnico(point));
              return (
                <li key={point.id}>
                  <button type="button" className={`pg-row sv-row ${selectedMapPointId === point.id ? "is-active" : ""}`} aria-pressed={selectedMapPointId === point.id} onClick={() => onSelectPoint(point.id)}>
                    <PointGlyph type={point.point_type} size={18} pending={point.pending} />
                    <span className="pg-row-main">
                      <strong>{getPointTypeStyle(point.point_type).label}</strong>
                      <small>{resumenPunto(point)}</small>
                    </span>
                    <span className="pg-row-meta">
                      <time>{textoHora(new Date(point.created_at))}</time>
                      {tecnico ? <span className="sv-chip" style={{ "--sv-tec": colorDe(point) }} title={tecnico.nombre}>{tecnico.nombre.split(" ")[0]}</span> : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <div className="pg-empty"><strong>Sin puntos en esta selección</strong><p>Cambia el técnico o las horas.</p></div>
        )}
        {ordenados.length > limite ? (
          <button type="button" className="pg-button pg-more" onClick={() => setLimite((actual) => actual + PASO_LISTA)}>
            Ver {Math.min(PASO_LISTA, ordenados.length - limite)} puntos más
          </button>
        ) : null}
      </section>
    </div>
  );
}
