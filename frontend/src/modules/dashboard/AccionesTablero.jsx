import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";

// Acciones del encabezado: la principal a la vista y las demás en "Más acciones",
// con el mismo destino que tenían como botones sueltos.
export default function AccionesTablero({ acciones = [], navigate, prefetch }) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef(null);
  const boton = useRef(null);
  const principal = acciones.find(([view]) => view === "records");
  const otras = acciones.filter(([view]) => view !== "records");

  useEffect(() => {
    if (!abierto) return undefined;
    raiz.current?.querySelector('[role="menuitem"]')?.focus();
    const cerrarFuera = (event) => { if (!raiz.current?.contains(event.target)) setAbierto(false); };
    window.addEventListener("pointerdown", cerrarFuera);
    return () => window.removeEventListener("pointerdown", cerrarFuera);
  }, [abierto]);

  const teclado = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setAbierto(false);
      boton.current?.focus();
      return;
    }
    if (event.key === "Tab") { setAbierto(false); return; }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...raiz.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    const siguiente = { ArrowDown: (i + 1) % items.length, ArrowUp: (i - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
    items[siguiente]?.focus();
  };
  // Adelanta la descarga del módulo al señalar la acción, como antes.
  const adelantar = (view) => ({ onPointerEnter: () => prefetch?.(view), onFocus: () => prefetch?.(view) });

  if (!acciones.length) return null;
  return (
    <nav className="dws-pageactions" aria-label="Acciones del tablero">
      {otras.length > 1 ? (
        <div className="dws-mas" ref={raiz}>
          <button type="button" ref={boton} className="dws-btn" aria-haspopup="menu" aria-expanded={abierto} onClick={() => setAbierto((valor) => !valor)}>
            <span>Más acciones</span>
            <Icon name="chevronDown" />
          </button>
          {abierto ? (
            <div className="dws-mas-menu" role="menu" aria-label="Más acciones" onKeyDown={teclado}>
              {otras.map(([view, icon, label]) => (
                <button type="button" role="menuitem" tabIndex={-1} key={view} {...adelantar(view)} onClick={() => { setAbierto(false); navigate(view); }}>
                  <Icon name={icon} />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
      ) : otras.map(([view, icon, label]) => (
        <button type="button" key={view} className="dws-btn" {...adelantar(view)} onClick={() => navigate(view)}>
          <Icon name={icon} />
          <span>{label}</span>
        </button>
      ))}
      {principal ? (
        <button type="button" className="dws-btn is-primary" {...adelantar(principal[0])} onClick={() => navigate(principal[0])}>
          <Icon name="plus" />
          <span>{principal[2]}</span>
        </button>
      ) : null}
    </nav>
  );
}
