import { Icon } from "../../components/Icon";
import { useMapaOperaciones } from "./useMapaOperaciones";
import "./operaciones.css";

// Mapa de operaciones: los tres procesos de campo (clandestinos, inspecciones y
// entregas) como cadenas de pasos con lo que hay hoy en cada uno. Arriba va lo
// que traba el trabajo, lo más grave primero; cada paso abre su módulo filtrado.
const hora = (date) => date.toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit" });

export default function MapaOperaciones({ apiFetch, onGo, onDownloadMemoria }) {
  const { fuentes, mapa, fallas, loading, actualizado, cargar, ir } = useMapaOperaciones({ apiFetch, onGo });

  return <section className="op" aria-label="Mapa de operaciones" aria-busy={loading}>
    <header className="op-head">
      <div>
        <h1>Mapa de operaciones</h1>
        <p>Dónde está el trabajo hoy y dónde se traba. Toca un paso para abrirlo.</p>
      </div>
      <div className="op-head-actions">
        {actualizado ? <span className="op-updated">Actualizado a las {hora(actualizado)}</span> : null}
        <button type="button" className="op-btn" onClick={() => cargar()} disabled={loading}><Icon name="refresh" />{loading ? "Actualizando…" : "Actualizar"}</button>
        {onDownloadMemoria ? <button type="button" className="op-btn is-quiet" onClick={onDownloadMemoria} title="Informe de todo lo trabajado desde el primer registro, para presentar"><Icon name="download" />Memoria en PDF</button> : null}
      </div>
    </header>

    {!fuentes ? <div className="op-skeleton" role="status" aria-label="Cargando el mapa"><span /><span /><span /></div> : <>
      <section className="op-cuellos" aria-labelledby="op-cuellos-title">
        <h2 id="op-cuellos-title">Pendientes de operación</h2>
        {mapa.cuellos.length ? <ol>
          {mapa.cuellos.map((cuello) => <li key={cuello.key} className={cuello.grado >= 3 ? "is-critico" : "is-atencion"}>
            <i aria-hidden="true" />
            <p>{cuello.texto}</p>
            <button type="button" onClick={() => ir(cuello.destino)}>{cuello.accion}<Icon name="arrowRight" /></button>
          </li>)}
        </ol> : <p className="op-ok"><Icon name="checkCircle" />Nada trabado: ningún paso tiene atrasos.</p>}
      </section>

      <section className="op-mapa" aria-labelledby="op-mapa-title">
        <h2 id="op-mapa-title">Cómo avanza cada proceso</h2>
        {mapa.carriles.map((carril) => <div className="op-carril" key={carril.key}>
          <header><h3>{carril.label}</h3><p>{carril.detalle}</p></header>
          <ol className="op-pasos" style={{ "--pasos": carril.pasos.length }} aria-label={`Pasos de ${carril.label.toLowerCase()}`}>
            {carril.pasos.map((paso) => {
              // El verde de lo cerrado solo cuando hay algo cerrado.
              const tono = paso.tono === "hecho" && !paso.value ? "" : paso.tono;
              return <li key={paso.key} className={`op-paso ${tono ? `is-${tono}` : ""}`.trim()}>
              <button type="button" onClick={() => ir(paso.destino)}>
                <span className="op-paso-label">{paso.label}</span>
                <strong>{paso.value.toLocaleString("es-HN")}</strong>
                <small>{paso.nota || " "}</small>
              </button>
              {paso.flecha ? <span className="op-flecha" aria-hidden="true">
                <em>{paso.flecha}</em>
                <svg viewBox="0 0 40 10" focusable="false"><line x1="0" y1="5" x2="36" y2="5" /><polyline points="31,1 37,5 31,9" /></svg>
              </span> : null}
            </li>;
            })}
          </ol>
        </div>)}
      </section>
      {fallas.length ? <p className="op-falla" role="alert"><Icon name="warning" />No se pudo leer {fallas.join(", ")}. <button type="button" onClick={() => cargar()}>Reintentar</button></p> : null}
    </>}
  </section>;
}
