import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { tituloFiltro, plural } from "../reclamos/reclamosFormato";
import { diasEntre, textoDias } from "./serviciosDatos";
import "./resumenBarrios.css";

const INTERVALO = 8000;

export default function ResumenBarrios({ inicio, filas, tipos, filtros, onCerrar }) {
  const dialogo = useRef(null);
  const [codigo, setCodigo] = useState(inicio.codigo);
  const [automatico, setAutomatico] = useState(() => !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const [visible, setVisible] = useState(!document.hidden);
  const indice = Math.max(0, filas.findIndex(fila => fila.codigo === codigo));
  const fila = filas[indice];
  const varios = filas.length > 1;
  const reproducir = automatico && varios && visible;
  const siguiente = filas[(indice + 1) % filas.length].codigo;
  const resueltos = filtros.estado === "RESUELTO";
  const servicios = Object.values(fila.celdas)
    .filter(c => !filtros.tipo || c.tipo === filtros.tipo)
    .sort((a, b) => b.total - a.total);
  const total = servicios.reduce((n, c) => n + c.total, 0);
  const atendidos = servicios.reduce((n, c) => n + c.en_atencion, 0);
  const dias = diasEntre(fila.mas_antiguo);

  useLayoutEffect(() => {
    const nodo = dialogo.current;
    nodo.showModal();
    const origen = inicio.origen;
    const destino = nodo.getBoundingClientRect();
    const x = origen.left + origen.width / 2 - destino.left - destino.width / 2;
    const y = origen.top + origen.height / 2 - destino.top - destino.height / 2;
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      nodo.animate([{ opacity: 0, transform: "translate(" + x + "px," + y + "px) scale(.35)" },
        { opacity: 1, transform: "none" }], { duration: 320, easing: "cubic-bezier(.2,.8,.2,1)" });
    }
    const cambiar = () => setVisible(!document.hidden);
    document.addEventListener("visibilitychange", cambiar);
    return () => {
      document.removeEventListener("visibilitychange", cambiar);
      nodo.close();
    };
  }, [inicio]);

  useEffect(() => {
    if (!reproducir) return;
    const reloj = setTimeout(() => setCodigo(siguiente), INTERVALO);
    return () => clearTimeout(reloj);
  }, [reproducir, siguiente, fila.codigo]);

  function mover(paso) {
    setAutomatico(false);
    setCodigo(filas[(indice + paso + filas.length) % filas.length].codigo);
  }

  return createPortal(<dialog className="sv-resumen" ref={dialogo} aria-labelledby="sv-resumen-nombre"
    onCancel={onCerrar} onKeyDown={e => {
      if (e.key === "ArrowLeft") mover(-1);
      if (e.key === "ArrowRight") mover(1);
    }}>
    <header><span>Barrio {indice + 1} de {filas.length}</span>
      <button type="button" onClick={onCerrar}>Cerrar ×</button></header>
    <div aria-live={reproducir ? "off" : "polite"}>
      <section key={fila.codigo}>
        <h2 id="sv-resumen-nombre">{fila.nombre}</h2>
        <p>{plural(total, "reclamo", "reclamos")} {resueltos ? (total === 1 ? "resuelto" : "resueltos") : (total === 1 ? "abierto" : "abiertos")}
          {filtros.fecha && " · Ingreso " + tituloFiltro(filtros.fecha)}</p>
        {!resueltos && <p>{plural(total - atendidos, "pendiente", "pendientes")} · {atendidos} en atención</p>}
        <ul>{servicios.map(c => <li key={c.tipo}>
          <span>{tipos.find(t => t.codigo === c.tipo)?.corto || c.tipo}</span><strong>{c.total}</strong>
        </li>)}</ul>
        {!resueltos && fila.mas_antiguo && <p>Ingreso más antiguo · {dias ? textoDias(dias) : "Hoy"}</p>}
      </section>
    </div>
    {varios && <>
      <div className="sv-tiempo">{reproducir && <i key={fila.codigo} style={{ animationDuration: INTERVALO + "ms" }} />}</div>
      <footer>
        <button type="button" onClick={() => mover(-1)}>‹ Anterior</button>
        <button type="button" onClick={() => setAutomatico(!automatico)}>{automatico ? "Pausar" : "Reproducir"}</button>
        <button type="button" onClick={() => mover(1)}>Siguiente ›</button>
      </footer>
    </>}
  </dialog>, document.body);
}
