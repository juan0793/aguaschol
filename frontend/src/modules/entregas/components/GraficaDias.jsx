import { useEffect, useRef, useState } from "react";
import { formatNumber, formatPercent } from "../utils/entregasFormatters";
import { seleccionEnPalabras, topeDeEscala } from "../utils/anteriores";

// Facturas por día (o por semana en rangos largos): entregadas en azul, no
// entregadas en ocre encima y lo que sigue en ruta rayado. Tocar una columna
// filtra la lista a ese día; tocarla otra vez lo quita.
const resumenColumna = (columna, modo, anio) => {
  const cuando = modo === "semana" ? seleccionEnPalabras(columna.desde, columna.hasta, anio) : seleccionEnPalabras(columna.desde, columna.desde, anio);
  if (!columna.lotes) return `${cuando}: sin lotes`;
  const partes = [
    `${formatNumber(columna.lotes)} ${columna.lotes === 1 ? "lote" : "lotes"}`,
    `${formatNumber(columna.entregadas)} entregadas`,
    `${formatNumber(columna.sobrantes)} no entregadas`
  ];
  if (columna.en_ruta) partes.push(`${formatNumber(columna.en_ruta)} en ruta`);
  if (columna.efectividad != null) partes.push(`efectividad ${formatPercent(columna.efectividad)}`);
  return `${cuando}: ${partes.join(", ")}`;
};

export default function GraficaDias({ serie, seleccion, anio, onElegir }) {
  const { modo, columnas } = serie;
  const lienzo = useRef(null);
  const [encima, setEncima] = useState(null);
  const tope = topeDeEscala(Math.max(0, ...columnas.map((c) => c.entregadas + c.sobrantes + c.en_ruta)));
  const hayEleccion = Boolean(seleccion?.desde);
  // Por semana, un día elegido marca la semana que lo contiene.
  const esElegida = (columna) => hayEleccion && (modo === "semana" && seleccion.desde === (seleccion.hasta || seleccion.desde)
    ? columna.desde <= seleccion.desde && seleccion.desde <= columna.hasta
    : seleccion.desde === columna.desde && (seleccion.hasta || seleccion.desde) === columna.hasta);
  // Un solo punto de tabulación: las flechas, Inicio y Fin recorren las columnas con lotes.
  const conLotes = columnas.map((c, i) => (c.lotes ? i : -1)).filter((i) => i >= 0);
  const indiceElegido = columnas.findIndex(esElegida);
  const [foco, setFoco] = useState(null);
  const enfocable = foco != null && conLotes.includes(foco) ? foco : indiceElegido >= 0 ? indiceElegido : conLotes.at(-1);
  const moverFoco = (event, indice) => {
    const posicion = conLotes.indexOf(indice);
    const destino = { ArrowRight: conLotes[posicion + 1], ArrowLeft: conLotes[posicion - 1], Home: conLotes[0], End: conLotes.at(-1) }[event.key];
    if (event.key in { ArrowRight: 1, ArrowLeft: 1, Home: 1, End: 1 }) event.preventDefault();
    if (destino == null) return;
    setFoco(destino);
    lienzo.current?.querySelectorAll(".ant-col")[destino]?.focus();
  };
  const clave = columnas.length ? `${columnas[0].clave}-${columnas.at(-1).clave}-${modo}` : "vacia";

  // En el teléfono la gráfica se desliza: al cambiar el rango, lo más reciente queda a la vista.
  // Si hay un día elegido, queda centrado. Se repite al rato porque el ancho final
  // de las columnas depende del contenedor y puede no estar listo al montar.
  useEffect(() => {
    const ubicar = () => {
      const nodo = lienzo.current;
      if (!nodo || nodo.scrollWidth <= nodo.clientWidth) return;
      const elegida = nodo.querySelector(".ant-col.is-elegida");
      nodo.scrollLeft = elegida ? elegida.offsetLeft - (nodo.clientWidth - elegida.offsetWidth) / 2 : nodo.scrollWidth;
    };
    ubicar();
    const otraVez = setTimeout(ubicar, 80);
    return () => clearTimeout(otraVez);
  }, [clave]);

  if (!columnas.length) return null;
  const angosta = columnas.length > 31;
  const mostrada = encima != null ? columnas[encima] : null;

  return (
    <figure className="ant-grafica">
      <figcaption className="ant-grafica-cab">
        <h3>{modo === "semana" ? "Facturas por semana" : "Facturas por día"}</h3>
        <ul className="ant-leyenda" aria-label="Colores de la gráfica">
          <li><i className="is-entregadas" />Entregadas</li>
          <li><i className="is-sobrantes" />No entregadas</li>
          <li><i className="is-ruta" />Lote sin cerrar</li>
        </ul>
      </figcaption>
      <div className="ant-grafica-cuerpo">
        <div className="ant-escala" aria-hidden="true">
          <span>{formatNumber(tope)}</span>
          <span>{formatNumber(tope / 2)}</span>
          <span>0</span>
        </div>
        <div className="ant-lienzo" ref={lienzo}>
          <div
            key={clave}
            className={`ant-columnas${angosta ? " is-angosta" : ""}${hayEleccion ? " hay-eleccion" : ""}`}
            style={{ "--columnas": columnas.length }}
            role="group"
            aria-label={modo === "semana" ? "Semanas del rango; elige una para filtrar la lista (flechas para moverte)" : "Días del rango; elige uno para filtrar la lista (flechas para moverte)"}
            onMouseLeave={() => setEncima(null)}
          >
            {columnas.map((columna, indice) => {
              const total = columna.entregadas + columna.sobrantes + columna.en_ruta;
              const elegida = esElegida(columna);
              return (
                <button
                  key={columna.clave}
                  type="button"
                  className={`ant-col${elegida ? " is-elegida" : ""}${columna.domingo ? " is-domingo" : ""}${columna.lotes ? "" : " is-sin"}`}
                  style={{ "--i": indice }}
                  aria-pressed={elegida}
                  aria-label={resumenColumna(columna, modo, anio)}
                  disabled={!columna.lotes}
                  tabIndex={indice === enfocable ? 0 : -1}
                  onKeyDown={(event) => moverFoco(event, indice)}
                  onMouseEnter={() => setEncima(indice)}
                  onFocus={() => { setEncima(indice); setFoco(indice); }}
                  onBlur={() => setEncima(null)}
                  onClick={() => onElegir(elegida ? null : columna)}
                >
                  <span className="ant-col-area">
                    <span className="ant-col-pila" style={{ "--k": total / tope }}>
                      {columna.en_ruta ? <i className="is-ruta" style={{ flexGrow: columna.en_ruta }} /> : null}
                      {columna.sobrantes ? <i className="is-sobrantes" style={{ flexGrow: columna.sobrantes }} /> : null}
                      {columna.entregadas ? <i className="is-entregadas" style={{ flexGrow: columna.entregadas }} /> : null}
                    </span>
                  </span>
                  <span className="ant-col-dia" aria-hidden="true">
                    <b>{columna.dia}</b>
                    {angosta ? null : <small>{columna.inicial}</small>}
                  </span>
                  <span className="ant-col-mes" aria-hidden="true">{columna.mes}</span>
                </button>
              );
            })}
            {mostrada ? (
              <div
                className={`ant-globo${encima > columnas.length * 0.66 ? " a-la-izquierda" : ""}`}
                style={{ "--x": `${((encima + 0.5) / columnas.length) * 100}%` }}
                aria-hidden="true"
              >
                <strong>{seleccionEnPalabras(mostrada.desde, modo === "semana" ? mostrada.hasta : mostrada.desde, anio)}</strong>
                {mostrada.lotes ? (
                  <>
                    <span>{formatNumber(mostrada.lotes)} {mostrada.lotes === 1 ? "lote" : "lotes"} · {formatNumber(mostrada.entregadas)} entregadas</span>
                    {mostrada.sobrantes ? <span className="is-ocre">{formatNumber(mostrada.sobrantes)} no entregadas</span> : null}
                    {mostrada.en_ruta ? <span>{formatNumber(mostrada.en_ruta)} en lotes sin cerrar</span> : null}
                    {mostrada.efectividad != null ? <em>{formatPercent(mostrada.efectividad)}</em> : null}
                  </>
                ) : <span>Sin lotes</span>}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </figure>
  );
}
