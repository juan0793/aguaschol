import { useEffect, useState } from "react";
import { Icon } from "../../components/Icon";
import LiveNumber from "../../components/micro/LiveNumber";
import "./depositos.css";

// Las áreas de trabajo como una fila de depósitos: el agua es la parte terminada y la
// cifra, lo que falta. Las rayas del borde marcan 0, 25, 50, 75 y 100 %.
// Onda que se repite cada 600 unidades: correrla medio ancho la deja igual.
const SUPERFICIE = "M0 12 C75 0 225 0 300 12 S525 24 600 12 S825 0 900 12 S1125 24 1200 12";
const Ola = () => <svg viewBox="0 0 1200 24" preserveAspectRatio="none"><path d={`${SUPERFICIE} V26 H0 Z`} /></svg>;
const RAYAS = [0, 25, 50, 75, 100];

function Deposito({ area, orden, consultando, onAbrir, onAdelantar }) {
  // El agua sube desde el fondo cuando llega el dato, y se mueve cuando cambia.
  const [nivel, setNivel] = useState(0);
  useEffect(() => {
    const espera = window.setTimeout(() => setNivel(area.nivel ?? 0), 60 + orden * 70);
    return () => window.clearTimeout(espera);
  }, [area.nivel, orden]);

  return (
    <li>
      <button type="button" className="dp-tanque" style={{ "--nivel": nivel }} onClick={() => onAbrir(area.destino)} onPointerEnter={onAdelantar} onFocus={onAdelantar}>
        <span className="dp-agua" aria-hidden="true">
          <span className="dp-cuerpo is-fondo"><Ola /></span>
          <span className="dp-cuerpo"><Ola /></span>
        </span>
        <span className="dp-regla" aria-hidden="true">{RAYAS.map((raya) => <i key={raya} style={{ "--en": raya / 100 }} />)}</span>
        <span className="dp-nombre"><Icon name={area.icono} />{area.nombre}<Icon name="arrowRight" className="dp-flecha" /></span>
        {area.listo ? <>
          <LiveNumber as="strong" className="dp-cifra" value={area.cifra} duration={700} />
          <span className="dp-que">{area.que}</span>
          {area.alerta ? <span className="dp-alerta">{area.alerta}</span> : area.nota ? <span className="dp-nota">{area.nota}</span> : null}
          <span className="dp-avance">{area.avance}</span>
        </> : <>
          <strong className="dp-cifra" aria-hidden="true">–</strong>
          <span className="dp-que">{consultando ? "Consultando…" : "Sin respuesta por ahora"}</span>
        </>}
      </button>
    </li>
  );
}

export default function Depositos({ titulo, children, acciones, areas, consultando, onAbrir, adelantar }) {
  return (
    <header className="dp">
      <div className="dp-cabeza">
        <div className="dp-saludo"><h1>{titulo}</h1>{children}</div>
        {acciones}
      </div>
      <ul className="dp-fila" aria-label="Áreas de trabajo">
        {areas.map((area, orden) => (
          <Deposito key={area.key} area={area} orden={orden} consultando={consultando} onAbrir={onAbrir} onAdelantar={() => adelantar?.(area.destino.view || "requests")} />
        ))}
      </ul>
    </header>
  );
}

// Los demás menús a un toque, con una línea que dice para qué sirven o qué tienen hoy.
export function MenusTablero({ menus = [], onAbrir, adelantar }) {
  if (!menus.length) return null;
  return (
    <nav className="dp-menus" aria-label="Otros menús">
      {menus.map((menu) => (
        <button type="button" key={menu.key} onClick={() => onAbrir(menu.key)} onPointerEnter={() => adelantar?.(menu.key)} onFocus={() => adelantar?.(menu.key)}>
          <Icon name={menu.icon} />
          <span><strong>{menu.label}</strong><small>{menu.pista}</small></span>
        </button>
      ))}
    </nav>
  );
}
