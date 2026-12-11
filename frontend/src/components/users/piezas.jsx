import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import HoldButton from "../micro/HoldButton";
import { iniciales } from "./usuariosDatos";

/** Lista con grupos. La marca azul se desliza hasta la fila elegida; ↑ y ↓ recorren las filas. */
export function Lista({ grupos, elegido, etiqueta, onElegir, aviso, children }) {
  const marco = useRef(null);
  const [marca, setMarca] = useState(null);

  // Se mide en cada dibujo, pero solo se guarda si la fila elegida cambió de lugar.
  useLayoutEffect(() => {
    const fila = marco.current?.querySelector('[aria-current="true"]');
    const arriba = fila?.offsetTop ?? null;
    const alto = fila?.offsetHeight ?? 0;
    setMarca((actual) => {
      if (arriba === null) return null;
      return actual?.arriba === arriba && actual?.alto === alto ? actual : { arriba, alto };
    });
  });

  const recorrer = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const filas = [...marco.current.querySelectorAll(".us-fila")];
    const siguiente = filas[filas.indexOf(document.activeElement) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!siguiente) return;
    event.preventDefault();
    siguiente.focus();
  };

  return (
    <nav className="us-lista" aria-label={etiqueta}>
      {aviso}
      <div className="us-lista-filas" ref={marco} onKeyDown={recorrer}>
        {marca ? <span className="us-marca" aria-hidden="true" style={{ transform: `translateY(${marca.arriba}px)`, height: marca.alto }} /> : null}
        {grupos.map((grupo) => (
          <section key={grupo.clave} aria-label={grupo.titulo}>
            <h3>{grupo.titulo}<span>{grupo.filas.length}</span></h3>
            <ul>
              {grupo.filas.map((fila) => (
                <li key={fila.id}>
                  <button type="button" className="us-fila" aria-current={fila.id === elegido ? "true" : undefined} onClick={() => onElegir(fila.id)}>
                    <Avatar nombre={fila.titulo} enLinea={fila.enLinea} />
                    <span className="us-fila-texto">
                      <strong title={fila.titulo}>{fila.titulo}</strong>
                      <small>{fila.detalle}</small>
                    </span>
                    {fila.etiqueta ? <span className="us-fila-etiqueta">{fila.etiqueta}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
        {children}
      </div>
    </nav>
  );
}

export function Avatar({ nombre, enLinea, grande = false, icono = "users" }) {
  const letras = iniciales(nombre);
  return (
    <span className={`us-avatar${grande ? " is-grande" : ""}`} aria-hidden="true">
      {letras || <Icon name={icono} />}
      {enLinea === undefined ? null : <i className={enLinea ? "is-en-linea" : ""} />}
    </span>
  );
}

/** Eliminar se confirma manteniendo presionado, igual para una cuenta que para un chat. */
export function MantenerParaEliminar({ ocupado = false, onEliminar, onToque }) {
  return (
    <HoldButton icon={<Icon name="trash" />} size="md" backgroundColor="#fff" fillColor="#a8303b" textColor="#a8303b" doneLabel="Eliminando…" disabled={ocupado} onHold={onEliminar} onTap={onToque}>
      Mantener para eliminar
    </HoldButton>
  );
}

/** La carga falló: se dice y se ofrece reintentar, en vez de parecer una lista vacía. */
export function FalloDeCarga({ titulo, detalle, conDatos = false, onReintentar }) {
  // Con datos de antes en pantalla, una franja fija sobre las filas: siempre a la vista.
  if (conDatos) {
    return (
      <div className="us-fallo" role="alert" title={detalle}>
        <p><strong>No se pudo actualizar.</strong> Ves los datos anteriores.</p>
        <button type="button" className="us-btn" onClick={onReintentar}>Reintentar</button>
      </div>
    );
  }
  return (
    <div className="us-vacio" role="alert">
      <strong>{titulo}</strong>
      {detalle}
      <button type="button" className="us-btn" onClick={onReintentar}><Icon name="refresh" />Reintentar</button>
    </div>
  );
}

/** La hoja levantada: banda azul con la identidad, cuerpo con desplazamiento propio y pie. */
export function Hoja({ clave, etiqueta, volver, onVolver, avatar, identidad, lado, pie, children }) {
  return (
    <section className="us-hoja" aria-label={etiqueta}>
      <header className="us-banda">
        <button type="button" className="us-volver" onClick={onVolver}><Icon name="arrowLeft" />{volver}</button>
        <div className="us-banda-fila" key={clave}>
          {avatar}
          <div className="us-identidad">{identidad}</div>
          {lado ? <div className="us-banda-lado">{lado}</div> : null}
        </div>
      </header>
      <div className="us-cuerpo" key={`cuerpo-${clave}`}>{children}</div>
      {pie ? <footer className="us-pie">{pie}</footer> : null}
    </section>
  );
}
