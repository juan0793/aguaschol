import { useRef } from "react";
import { Toaster } from "sonner";
import AguaIngreso from "./AguaIngreso";
import GotaMarca from "./GotaMarca";
import PuenteIngreso from "./PuenteIngreso";
import "./ingreso.css";
import "../transicionSesion.css";

// Al abrir se lee el nombre completo; las letras se borran y quedan las siglas.
const NOMBRE = ["Control", "Aguas", "System"];

/** El paisaje, el agua y la marca. Lo usan el ingreso y el cambio de contraseña temporal. */
export default function EscenaIngreso({ nivel, agitada, saludo, quieta = false, children }) {
  const panelRef = useRef(null);
  const abriendo = Boolean(saludo);
  return (
    <div className={`ingreso${abriendo ? " is-abriendo" : ""}${quieta ? " is-quieta" : ""}`}>
      <Toaster position="top-right" richColors closeButton duration={5000} visibleToasts={3} />
      <AguaIngreso nivel={nivel} agitada={agitada} abriendo={abriendo} panelRef={panelRef} />
      <main className="ing-escena" aria-labelledby="login-title">
        <div className="ing-paisaje"><PuenteIngreso /></div>
        <header className="ing-marca">
          <GotaMarca className="ing-gota" />
          <h1 id="login-title" aria-label="CAS, Control Aguas System, versión beta">
            <span className="ing-siglas" aria-hidden="true">
              <span className="ing-letras">{NOMBRE.map((palabra, i) => (
                <span key={palabra}>
                  <b>{palabra[0]}</b>
                  {[...palabra.slice(1)].map((letra, j) => <i key={j} style={{ "--n": i * 2 + j }}>{letra}</i>)}
                </span>
              ))}</span>
            </span>
            <small aria-hidden="true">Beta</small>
          </h1>
          <p><b>{NOMBRE.join(" ")}</b><span>Aguas de Choluteca</span></p>
          {abriendo ? <strong className="ing-saludo" role="status">{saludo}</strong> : null}
        </header>
        <div className="ing-panel" ref={panelRef}>{children}</div>
      </main>
    </div>
  );
}
