import { useEffect, useRef, useState } from "react";
import { iniciales } from "./jornadas";

export const Avatar = ({ nombre }) => <i className="ta-avatar" aria-hidden="true">{iniciales(nombre)}</i>;

/**
 * Quién y cuándo: una fila por persona y una columna por día (u hora), con barras apiladas en
 * una sola escala. Lo usan el registro (partes = áreas) y el consumo (partes = departamentos).
 * `filas`: [{ llave, nombre, detalle, reparto, cifras, activa, apagada }], ver `repartir`.
 */
export default function TableroPersonas({ titulo, nota, clase: extra = "", columnas, filas, partes, cifras, maximo, texto, pie, tituloColumna, onColumna, onFila, onCelda, notaCelda }) {
  const marco = useRef(null);
  const rollo = useRef(null);
  const [globo, setGlobo] = useState(null);
  // Si no caben todos los días, se empieza por los más recientes.
  useEffect(() => { if (rollo.current) rollo.current.scrollLeft = rollo.current.scrollWidth; }, [columnas.length]);

  const mostrar = (event, fila, columna, celda) => {
    const caja = marco.current.getBoundingClientRect();
    const sitio = event.currentTarget.getBoundingClientRect();
    const x = sitio.left + sitio.width / 2 - caja.left;
    setGlobo({ fila, columna, celda, x: Math.max(104, Math.min(x, caja.width - 104)), y: sitio.top - caja.top });
  };
  // Una sola parada de tabulador; adentro se camina con las flechas, saltando los huecos.
  const mover = (event) => {
    const paso = { ArrowLeft: [0, -1], ArrowRight: [0, 1], ArrowUp: [-1, 0], ArrowDown: [1, 0] }[event.key];
    const actual = event.target.dataset?.celda;
    if (!paso || !actual) return;
    event.preventDefault();
    const sitio = (boton) => boton.dataset.celda.split(",").map(Number);
    const [f, c] = actual.split(",").map(Number);
    const lejos = ([bf, bc]) => Math.abs(bf - f) * 1000 + Math.abs(bc - c);
    const vecinos = [...marco.current.querySelectorAll("[data-celda]")]
      .filter((boton) => { const [bf, bc] = sitio(boton); return paso[0] ? Math.sign(bf - f) === paso[0] : bf === f && Math.sign(bc - c) === paso[1]; })
      .sort((a, b) => lejos(sitio(a)) - lejos(sitio(b)));
    vecinos[0]?.focus();
  };
  const clase = (columna) => [columna.hoy ? "is-hoy" : "", columna.descanso ? "is-descanso" : ""].join(" ").trim() || undefined;
  const totales = new Map();
  for (const { reparto } of filas) for (const [clave, { total }] of reparto.columnas) totales.set(clave, (totales.get(clave) || 0) + total);
  let primera = true;

  return <section className={`ta-tablero ${extra}`.trim()} aria-label={titulo}>
    <header><h2>{titulo}</h2><p>{nota}</p></header>
    <div className="ta-marco" ref={marco} onKeyDown={mover}>
      <div className="ta-rollo" ref={rollo} onScroll={() => globo && setGlobo(null)}>
        <table style={{ "--n": columnas.length, "--cifras": cifras.length }}>
          <colgroup><col className="ta-col-nombre" />{columnas.map(({ clave }) => <col key={clave} />)}{cifras.map(({ titulo: t, clase: c }) => <col key={t} className={`ta-col-cifra ${c || ""}`} />)}</colgroup>
          <thead><tr>
            <th scope="col">Persona</th>
            {columnas.map((columna) => {
              const total = totales.get(columna.clave) || 0;
              const rotulo = <><small>{columna.arriba[0]}<span>{columna.arriba.slice(1)}</span></small>{columna.abajo}</>;
              return <th scope="col" key={columna.clave} className={clase(columna)}>{onColumna && total ? <button type="button" onClick={() => onColumna(columna)} title={tituloColumna(columna, total)}>{rotulo}</button> : <span title={columna.titulo}>{rotulo}</span>}</th>;
            })}
            {cifras.map(({ titulo: t, clase: c }) => <th scope="col" key={t} className={`is-num ${c || ""}`}>{t}</th>)}
          </tr></thead>
          <tbody>{filas.map((fila, f) => <tr key={fila.llave} className={`${fila.activa ? "is-active" : ""} ${fila.apagada ? "is-off" : ""}`.trim() || undefined}>
            <th scope="row"><button type="button" aria-pressed={Boolean(fila.activa)} onClick={() => onFila(fila)} title={fila.activa ? "Ver a todos" : `Ver solo lo de ${fila.nombre}`}><Avatar nombre={fila.nombre} /><span><b>{fila.nombre}</b><small>{fila.detalle}</small></span></button></th>
            {columnas.map((columna, c) => {
              const celda = fila.reparto.columnas.get(columna.clave);
              if (!celda) return <td key={columna.clave} className={clase(columna)} />;
              const entra = primera;
              primera = false;
              return <td key={columna.clave} className={clase(columna)}>
                <button type="button" className="ta-celda" data-celda={`${f},${c}`} tabIndex={entra ? 0 : -1} aria-label={`${fila.nombre}, ${columna.titulo}: ${texto(celda.total)}`} onClick={() => onCelda(fila, columna)}
                  onPointerEnter={(event) => mostrar(event, fila, columna, celda)} onFocus={(event) => mostrar(event, fila, columna, celda)} onPointerLeave={() => setGlobo(null)} onBlur={() => setGlobo(null)}>
                  {partes.filter(({ clave }) => celda.partes.has(clave)).map(({ clave, color }) => <i key={clave} style={{ height: `max(2px, calc(${(celda.partes.get(clave) / maximo) * 100}% - 2px))`, background: color }} />)}
                </button>
              </td>;
            })}
            {fila.cifras.map((cifra, i) => <td key={cifras[i].titulo} className={`is-num ${cifras[i].clase || ""}`}>{cifra}</td>)}
          </tr>)}</tbody>
          {pie ? <tfoot><tr><th scope="row">Total</th>{columnas.map((columna) => <td key={columna.clave} className={clase(columna)}>{totales.get(columna.clave) ? pie.texto(totales.get(columna.clave)) : ""}</td>)}{pie.cifras.map((cifra, i) => <td key={cifras[i].titulo} className={`is-num ${cifras[i].clase || ""}`}>{cifra}</td>)}</tr></tfoot> : null}
        </table>
      </div>
      {globo ? <div className="ta-globo" aria-hidden="true" style={{ left: globo.x, top: globo.y }}>
        <b>{globo.fila.nombre}</b><span>{globo.columna.titulo}</span>
        <ul>{partes.filter(({ clave }) => globo.celda.partes.has(clave)).map(({ clave, nombre, color }) => <li key={clave}><i style={{ background: color }} />{nombre}<strong>{texto(globo.celda.partes.get(clave))}</strong></li>)}</ul>
        {notaCelda?.(globo.fila, globo.columna)}
      </div> : null}
    </div>
  </section>;
}
