import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { plural } from "./reclamosFormato";

const MAX_MAPAS = 60;

// Qué reclamos, en qué forma y a dónde. Los elegidos con la casilla van primero; si no hay,
// el reporte lleva todo lo que cumple los filtros, no solo la página que se ve.
export default function ReporteReclamos({ elegidos, enLista, filtros, inicial, paso, error, onGenerar, onCerrar }) {
  const dialogo = useRef(null);
  const [cuales, setCuales] = useState(inicial);
  const [formato, setFormato] = useState("lista");
  const [porTecnico, setPorTecnico] = useState(false);
  const cantidad = cuales === "elegidos" ? elegidos : enLista;
  const ocupado = Boolean(paso);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);

  const opcion = (grupo, valor, actual, cambiar, contenido, deshabilitada = false) => <label key={valor} className={`${actual === valor ? "is-activo" : ""}${deshabilitada ? " is-apagado" : ""}`}>
    <input type="radio" name={`rc-rep-${grupo}`} checked={actual === valor} disabled={deshabilitada || ocupado} onChange={() => cambiar(valor)} />
    {contenido}
  </label>;

  return createPortal(<dialog ref={dialogo} className="rc rc-rep" aria-labelledby="rc-rep-titulo" onCancel={(event) => { event.preventDefault(); if (!ocupado) onCerrar(); }}
    onMouseDown={(event) => { if (event.target === dialogo.current && !ocupado) onCerrar(); }}>
    <div className="rc-rep-hoja">
      <header>
        <h2 id="rc-rep-titulo">Reporte de reclamos</h2>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={ocupado} aria-label="Cerrar"><Icon name="close" /></button>
      </header>

      <fieldset className="rc-rep-cuales">
        <legend>Qué reclamos</legend>
        {opcion("cuales", "elegidos", cuales, setCuales, <span><strong>{elegidos ? `Los ${elegidos} que elegí` : "Los que elija"}</strong><small>{elegidos ? "Marcados en la lista" : "Marca primero sus casillas en la lista"}</small></span>, !elegidos)}
        {opcion("cuales", "lista", cuales, setCuales, <span><strong>Toda la lista · {enLista}</strong><small>{filtros}</small></span>, !enLista)}
      </fieldset>

      <fieldset className="rc-rep-forma">
        <legend>Cómo lo quieres</legend>
        {opcion("forma", "lista", formato, setFormato, <>
          <span className="rc-rep-mini is-lista" aria-hidden="true"><b />{[0, 1, 2, 3, 4, 5].map((n) => <i key={n} />)}</span>
          <span><strong>Listado</strong><small>Un renglón por reclamo, con totales por técnico. Para informar.</small></span>
        </>)}
        {opcion("forma", "fichas", formato, setFormato, <>
          <span className="rc-rep-mini is-fichas" aria-hidden="true"><b /><i /><i /><u /><b /><i /><i /></span>
          <span><strong>Fichas</strong><small>Dos por hoja, con mapa y espacio para responder. Para el técnico.</small></span>
        </>)}
      </fieldset>

      <label className="rc-rep-separar"><input type="checkbox" checked={porTecnico} disabled={ocupado} onChange={(event) => setPorTecnico(event.target.checked)} />{formato === "lista" ? "Separar la lista por técnico" : "Ordenar las fichas por técnico"}</label>
      {formato === "fichas" && cantidad > MAX_MAPAS ? <p className="rc-nota">Con más de {MAX_MAPAS} fichas salen sin mapa.</p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}

      <footer>
        <span role="status">{paso || plural(cantidad, "reclamo", "reclamos")}</span>
        <button type="button" className="rc-boton" disabled={ocupado || !cantidad} onClick={() => onGenerar({ cuales, formato, porTecnico, modo: "pdf" })}><Icon name="download" />Guardar PDF</button>
        <button type="button" className="rc-boton is-primario" disabled={ocupado || !cantidad} onClick={() => onGenerar({ cuales, formato, porTecnico, modo: "imprimir" })}><Icon name="print" />Imprimir</button>
      </footer>
    </div>
  </dialog>, document.body);
}
