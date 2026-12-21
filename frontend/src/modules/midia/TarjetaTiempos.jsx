import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { duracion } from "./miDiaDatos";
import "./tiempos.css";

export const Medalla = ({ fila }) => <span className={`md-medalla is-${fila.lugar}${fila.terminado ? "" : " is-camino"}`}><span className="sr-only">Lugar </span>{fila.lugar}</span>;

const numero = (valor) => Number(valor).toLocaleString("en-US");

// La tarjeta de un técnico: cada barrio con qué parte de su tiempo y de sus facturas
// se llevó. Las dos barras comparten escala: si la verde pasa a la azul, ahí fue más rápido.
export default function TarjetaTiempos({ fila, onCerrar }) {
  const dialogo = useRef(null);
  const { minutos, documentos, efectividad, barrios } = fila.tiempos;
  const maximo = Math.max(1, ...barrios.flatMap((barrio) => [barrio.parte_tiempo || 0, barrio.parte_documentos]));
  const sinTiempo = barrios.some((barrio) => barrio.minutos == null);

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    return () => elemento.close();
  }, []);

  const barra = (tipo, parte) => <span className={`tt-barra is-${tipo}`}>
    <i aria-hidden="true"><i style={{ width: `${((parte || 0) / maximo) * 100}%` }} /></i>
    <span>{parte == null ? "—" : `${parte}%`}<span className="sr-only"> {tipo === "tiempo" ? "de su tiempo" : "de sus facturas"}</span></span>
  </span>;

  return createPortal(<dialog ref={dialogo} className="tt" aria-labelledby="tt-titulo" onCancel={(event) => { event.preventDefault(); onCerrar(); }}
    onClick={(event) => { if (event.target === dialogo.current) onCerrar(); }}>
    <div className="tt-hoja">
      <header>
        {fila.lugar ? <Medalla fila={fila} /> : null}
        <div><h2 id="tt-titulo">{fila.nombre}</h2><p>{fila.detalle}</p></div>
        <button type="button" className="tt-cerrar" onClick={onCerrar} aria-label="Cerrar"><Icon name="close" /></button>
      </header>
      <dl>
        {minutos ? <div><dt>Tiempo</dt><dd>{duracion(minutos)}</dd></div> : null}
        <div><dt>Facturas entregadas</dt><dd>{numero(documentos)} <small>{efectividad}%</small></dd></div>
        {minutos ? <div><dt>Por hora</dt><dd>{numero(Math.round(documentos / (minutos / 60)))}</dd></div> : null}
      </dl>
      <p className="tt-leyenda"><span className="is-tiempo">% de su tiempo</span><span className="is-facturas">% de sus facturas</span></p>
      <ul>
        {barrios.map((barrio) => <li key={barrio.nombre}>
          <p><b>{barrio.nombre}</b><span>{barrio.minutos == null ? (barrio.jornadas === 1 ? "1 jornada" : `${barrio.jornadas} jornadas`) : duracion(barrio.minutos)} · {numero(barrio.documentos)} {barrio.documentos === 1 ? "factura" : "facturas"}</span></p>
          {barra("tiempo", barrio.parte_tiempo)}
          {barra("facturas", barrio.parte_documentos)}
        </li>)}
      </ul>
      <p className="tt-nota">El tiempo va de abrir el lote a cerrarlo.{sinTiempo ? " Con “—” no se puede medir: el lote se cerró otro día o se anotó después." : ""}</p>
    </div>
  </dialog>, document.body);
}
