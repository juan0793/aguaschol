import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import LatticeLoader from "../../../components/micro/LatticeLoader";
import { avanceDeResumen, avancePorResponsable } from "../selectors/entregasSelectors";
import { formatFullDate, formatNumber, formatPercent } from "../utils/entregasFormatters";
import { bitacoraDelDia, haceCuanto, horaDeBitacora, lotesEnRuta, tramosDelArco } from "../utils/hoyJornada.js";
import "../styles/hoy.css";

const documentos = (tipo, n) => {
  if (tipo === "NOTA_COBRO") return n === 1 ? "nota de cobro" : "notas de cobro";
  return n === 1 ? "factura" : "facturas";
};
const clave = (fila) => String(fila.responsable_id ?? fila.responsable_nombre ?? "");

// Largo del arco (radio 90, media vuelta) en unidades del dibujo: los tramos se
// miden en esas unidades porque Chrome no escala el trazo CSS con pathLength.
const ARCO = Math.PI * 90;

// Marcas de la escala: cada 10 %, más largas en 0, 50 y 100.
const MARCAS = Array.from({ length: 11 }, (_, i) => {
  const angulo = Math.PI * (1 - i / 10);
  const larga = i % 5 === 0;
  const r1 = 101;
  const r2 = larga ? 109 : 105;
  return { i, larga, x1: 110 + r1 * Math.cos(angulo), y1: 112 - r1 * Math.sin(angulo), x2: 110 + r2 * Math.cos(angulo), y2: 112 - r2 * Math.sin(angulo) };
});

// Medidor del día: un arco de un solo trazo con lo confirmado, lo no entregado y
// lo que sigue en ruta. Al entrar, una máscara lo descubre de una vez (hoy.css);
// después los tramos se mueven con los datos (transición).
function Medidor({ avance }) {
  const tramos = tramosDelArco(avance.tramos);
  const descripcion = `${formatNumber(avance.confirmadas)} de ${formatNumber(avance.asignadas)} documentos confirmados, ${formatNumber(avance.no_entregadas)} no entregados y ${formatNumber(avance.en_ruta)} en ruta.`;
  return (
    <figure className="hoy-medidor">
      <svg viewBox="0 0 220 122" role="img" aria-label={descripcion}>
        <defs>
          <pattern id="hoy-rayado" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <rect width="6" height="6" fill="#e3eaf2" />
            <rect width="3" height="6" fill="#c3d0de" />
          </pattern>
          {/* Un solo barrido descubre los tres tramos juntos, como un trazo. */}
          <mask id="hoy-revelar" maskUnits="userSpaceOnUse" x="0" y="0" width="220" height="130">
            <path className="hoy-revelar" d="M20 112 A90 90 0 0 1 200 112" />
          </mask>
        </defs>
        {MARCAS.map((marca) => (
          <line key={marca.i} x1={marca.x1} y1={marca.y1} x2={marca.x2} y2={marca.y2} className={marca.larga ? "hoy-marca is-larga" : "hoy-marca"} />
        ))}
        <path className="hoy-arco-pista" d="M20 112 A90 90 0 0 1 200 112" />
        <g mask="url(#hoy-revelar)">
        {tramos.map((tramo) => (
          <path
            key={tramo.clase}
            className={`hoy-arco ${tramo.clase}`}
            d="M20 112 A90 90 0 0 1 200 112"
            style={{ strokeDasharray: `${(tramo.largo * ARCO) / 100} ${ARCO}`, strokeDashoffset: (-tramo.desde * ARCO) / 100 }}
          />
        ))}
        </g>
      </svg>
      <figcaption>
        <strong>{formatPercent(avance.avance).replace("%", "")}<small>%</small></strong>
        <span>{formatNumber(avance.confirmadas)} de {formatNumber(avance.asignadas)} confirmadas</span>
      </figcaption>
    </figure>
  );
}

function Barra({ avance }) {
  return (
    <span className="hoy-barra" aria-hidden="true">
      <i className="is-confirmadas" style={{ width: `${avance.tramos.confirmadas}%` }} />
      <i className="is-no-entregadas" style={{ width: `${avance.tramos.no_entregadas}%` }} />
      <i className="is-en-ruta" style={{ width: `${avance.tramos.en_ruta}%` }} />
    </span>
  );
}

function Renglon({ evento, hoy, propioId, onAbrir }) {
  const { lote, tipo } = evento;
  const propio = propioId != null && Number(lote.responsable_id) === Number(propioId);
  const quien = lote.responsable_nombre || "Sin responsable";
  const barrio = lote.barrio_nombre || "Sin barrio";
  const asignadas = Number(lote.total_asignadas) || 0;
  const sobrantes = Number(lote.total_sobrantes) || 0;
  const hora = horaDeBitacora(tipo === "cerro" ? lote.closed_at : lote.created_at, hoy);
  return (
    <li className={`hoy-renglon is-${tipo}`}>
      <button type="button" onClick={() => onAbrir(lote)} title={`Abrir el lote #${lote.id}`}>
        <time>{hora || "—"}</time>
        <span className="hoy-renglon-texto">
          {tipo === "cerro" ? (
            <>
              <span>{propio ? "Cerraste " : <><strong>{quien}</strong> cerró </>}<strong>{barrio}</strong></span>
              <small>{formatNumber(asignadas - sobrantes)} de {formatNumber(asignadas)} entregadas{sobrantes ? <> · <span className="is-ocre">{formatNumber(sobrantes)} no {sobrantes === 1 ? "entregada" : "entregadas"}</span></> : null}</small>
            </>
          ) : (
            <>
              <span>Se abrió <strong>{barrio}</strong>{propio ? " para ti" : <> para {quien}</>}</span>
              <small>Lote #{lote.id} · {formatNumber(asignadas)} {documentos(lote.tipo_documento, asignadas)}</small>
            </>
          )}
        </span>
        {tipo === "cerro" ? <span className="hoy-renglon-cifra">{formatPercent(lote.efectividad)}</span> : null}
      </button>
    </li>
  );
}

export default function HoyJornada({ model, fecha, oficina, propioId, puedeCerrar, onAbrirLote, onEditar, onCerrar, plan = null }) {
  const { lotesHoy, resumenHoy, totalHoy, loading, error, reload, actualizado } = model;
  const [quien, setQuien] = useState("");
  const avance = avanceDeResumen(resumenHoy, totalHoy);
  const filas = useMemo(() => avancePorResponsable(lotesHoy), [lotesHoy]);
  const filaElegida = filas.find((fila) => clave(fila) === quien);
  const propios = (lote) => !quien || String(lote.responsable_id ?? lote.responsable_nombre ?? "") === quien;
  const enRuta = useMemo(() => lotesEnRuta(lotesHoy), [lotesHoy]).filter(propios);
  const eventos = useMemo(() => bitacoraDelDia(lotesHoy), [lotesHoy]).filter((evento) => propios(evento.lote));
  // Si el técnico elegido ya no tiene lotes (se borró o se cambió), se suelta el filtro.
  useEffect(() => { if (quien && !filaElegida) setQuien(""); }, [quien, filaElegida]);
  const parciales = totalHoy > lotesHoy.length;
  const conEquipo = oficina || filas.length > 1;
  const sinLotes = !lotesHoy.length;
  const ahora = Date.now();
  const tituloRuta = oficina
    ? "En ruta"
    : enRuta.length === 1 ? "Tu lote por cerrar" : "Por cerrar";

  return (
    <section className={`hoy ${oficina ? "is-oficina" : "is-tecnico"}`} aria-labelledby="hoy-titulo" aria-busy={loading}>
      <header className="hoy-cab">
        <div>
          <h2 id="hoy-titulo">{formatFullDate(fecha)}</h2>
          <p>
            {sinLotes ? "Jornada de hoy" : `${formatNumber(avance.cerrados)} de ${formatNumber(avance.lotes)} ${avance.lotes === 1 ? "lote cerrado" : "lotes cerrados"}`}
            {actualizado ? ` · actualizado ${actualizado.toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" })}` : ""}
          </p>
        </div>
        <button type="button" className="hoy-refrescar" onClick={reload} disabled={loading} aria-label={loading ? "Actualizando…" : "Actualizar la jornada"} title="Actualizar">
          <Icon name="refresh" className={loading ? "is-girando" : ""} />
        </button>
      </header>

      {error ? <p className="hoy-error" role="alert">{lotesHoy.length ? "No se pudo actualizar; se ve lo último que llegó." : `No se pudo cargar la jornada: ${error}`} <button type="button" onClick={reload}>Reintentar</button></p> : null}

      {sinLotes ? (error ? null : (
        <div className="hoy-vacio">
          {loading && !actualizado ? <LatticeLoader label="Cargando la jornada…" /> : (
            <>
              <p><strong>Todavía no hay lotes hoy.</strong><span>Cuando se abra el primero, aquí se ve cuánto va y qué pasó en el día. Lo de otros días está en Anteriores.</span></p>
            </>
          )}
          {plan}
        </div>
      )) : (
        <div className="hoy-cuerpo">
          <div className="hoy-col hoy-col-medidor">
            <div className="hoy-bloque-medidor">
              <Medidor avance={avance} />
              <ul className="hoy-leyenda">
                <li><i className="is-confirmadas" />{formatNumber(avance.confirmadas)} confirmadas</li>
                <li><i className="is-no-entregadas" />{formatNumber(avance.no_entregadas)} no entregadas</li>
                <li><i className="is-en-ruta" />{formatNumber(avance.en_ruta)} en ruta</li>
              </ul>
            </div>

            {conEquipo ? (
              <div className="hoy-equipo">
                <h3>Por técnico</h3>
                <ul>
                  {filas.map((fila) => {
                    const activo = clave(fila) === quien;
                    return (
                      <li key={clave(fila)}>
                        <button type="button" className="hoy-tec" aria-pressed={activo} onClick={() => setQuien(activo ? "" : clave(fila))} title={activo ? "Ver todo el equipo" : `Ver solo lo de ${fila.responsable_nombre}`}>
                          <span className="hoy-tec-nombre">{fila.responsable_nombre}</span>
                          <span className="hoy-tec-cifra">{formatNumber(fila.confirmadas)}<small> / {formatNumber(fila.asignadas)}</small></span>
                          <Barra avance={fila} />
                          <span className="hoy-tec-sub">
                            {fila.abiertos ? <em>{formatNumber(fila.abiertos)} en ruta</em> : <span>{formatPercent(fila.avance)}</span>}
                            {" · "}{fila.barrios.join(", ") || `${formatNumber(fila.lotes)} ${fila.lotes === 1 ? "lote" : "lotes"}`}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}
          </div>

          <div className="hoy-col hoy-col-libro">
            {enRuta.length ? (
              <div className="hoy-ruta">
                <h3>{tituloRuta}{enRuta.length > 1 || oficina ? <span>{formatNumber(enRuta.length)}</span> : null}</h3>
                <ul>
                  {enRuta.map((lote) => {
                    const propio = propioId != null && Number(lote.responsable_id) === Number(propioId);
                    const asignadas = Number(lote.total_asignadas) || 0;
                    const hace = haceCuanto(lote.created_at, ahora);
                    return (
                      <li key={lote.id}>
                        <button type="button" className="hoy-ruta-info" onClick={() => onAbrirLote(lote)} aria-label={`Ver el lote ${lote.id} de ${lote.barrio_nombre || "sin barrio"}`}>
                          <strong>{lote.barrio_nombre || "Sin barrio"}</strong>
                          <small>{propio ? "Tuyo" : lote.responsable_nombre || "Sin responsable"} · {formatNumber(asignadas)} {documentos(lote.tipo_documento, asignadas)}{hace ? ` · abierto ${hace}` : ""}</small>
                        </button>
                        {(onEditar || puedeCerrar) && <div className="ent-ruta-acciones">
                          {onEditar && <button type="button" className="cl-secondary ent-editar-directo"
                            aria-label={`Editar lote #${lote.id}`} title="Editar lote" onClick={() => onEditar(lote)}>
                            <Icon name="edit" />
                          </button>}
                          {puedeCerrar && <button type="button" className={oficina ? "cl-secondary" : "cl-primary"} onClick={() => onCerrar(lote)}>
                            Cerrar lote<Icon name="arrowRight" />
                          </button>}
                        </div>}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : (
              <p className="hoy-listo"><Icon name="checkCircle" />{quien ? `${filaElegida?.responsable_nombre || "Este técnico"} ya cerró todo lo de hoy.` : "Todo lo de hoy está cerrado."}</p>
            )}

            {plan ? <div className="hoy-plan">{plan}</div> : null}

            <div className="hoy-bitacora">
              <h3>
                Lo que pasó hoy
                {filaElegida ? (
                  <button type="button" className="hoy-filtro" onClick={() => setQuien("")}>
                    {filaElegida.responsable_nombre}<Icon name="close" /><span className="sr-only">Ver todo el equipo</span>
                  </button>
                ) : null}
              </h3>
              <ol>
                {eventos.map((evento) => (
                  <Renglon key={evento.clave} evento={evento} hoy={fecha} propioId={propioId} onAbrir={onAbrirLote} />
                ))}
              </ol>
              {parciales ? <p className="hoy-nota">Se ven los {formatNumber(lotesHoy.length)} lotes más recientes; el medidor cuenta los {formatNumber(totalHoy)}.</p> : null}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
