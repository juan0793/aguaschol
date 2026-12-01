import { useEffect, useRef, useState } from "react";
import { ArrowRight, CloudDownload, Layers, WifiOff } from "lucide-react";
import { PASOS_GUIA_SIN_SENAL } from "./guiaSinSenalPasos";
import "./guiaSinSenal.css";

// Cada paso enseña cómo se ve en pantalla lo que explica, para reconocerlo en campo.
function Muestra({ paso }) {
  if (paso === "zona") {
    return (
      <div className="gs-muestra" aria-hidden="true">
        <span className="gs-fab"><Layers size={20} /></span>
        <ArrowRight size={18} className="gs-flecha" />
        <span className="gs-pill is-primary"><CloudDownload size={16} />Guardar esta zona</span>
      </div>
    );
  }
  if (paso === "gps") {
    return (
      <div className="gs-muestra" aria-hidden="true">
        <span className="gs-chip"><i className="is-espera" />Esperando GPS…</span>
        <ArrowRight size={18} className="gs-flecha" />
        <span className="gs-chip"><i className="is-bien" />GPS ±6 m</span>
      </div>
    );
  }
  if (paso === "marcar") {
    return (
      <div className="gs-muestra" aria-hidden="true">
        <span className="gs-pill is-off">Esperando GPS…</span>
        <ArrowRight size={18} className="gs-flecha" />
        <span className="gs-pill is-primary">Marcar aquí</span>
      </div>
    );
  }
  return (
    <div className="gs-muestra" aria-hidden="true">
      <span className="gs-chip"><WifiOff size={14} />2 por enviar</span>
      <ArrowRight size={18} className="gs-flecha" />
      <span className="gs-chip"><i className="is-bien" />Todo enviado</span>
    </div>
  );
}

export default function GuiaSinSenal({ onClose, onGuardarZona }) {
  const [indice, setIndice] = useState(0);
  const principalRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const paso = PASOS_GUIA_SIN_SENAL[indice];
  const ultimo = indice === PASOS_GUIA_SIN_SENAL.length - 1;

  useEffect(() => {
    principalRef.current?.focus({ preventScroll: true });
  }, [indice]);

  useEffect(() => {
    const handleKey = (event) => {
      if (event.key === "Escape") onCloseRef.current?.();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  return (
    <div className="gs-capa">
      <section className="gs" role="dialog" aria-modal="true" aria-labelledby="gs-titulo" aria-describedby="gs-texto">
        <header className="gs-cabeza">
          <p className="gs-tema">Trabajar sin señal</p>
          <span className="gs-cuenta">{indice + 1} de {PASOS_GUIA_SIN_SENAL.length}</span>
        </header>

        <Muestra paso={paso.id} />

        <h3 id="gs-titulo">{paso.titulo}</h3>
        <p id="gs-texto">{paso.texto}</p>

        <ol className="gs-puntos" aria-label="Pasos de la guía">
          {PASOS_GUIA_SIN_SENAL.map((item, posicion) => (
            <li key={item.id} className={posicion === indice ? "is-actual" : posicion < indice ? "is-visto" : ""} aria-current={posicion === indice ? "step" : undefined}>
              <span className="pg-visually-hidden">{item.titulo}</span>
            </li>
          ))}
        </ol>

        <footer className="gs-acciones">
          {indice > 0 ? (
            <button type="button" className="pg-button" onClick={() => setIndice((valor) => valor - 1)}>Anterior</button>
          ) : (
            <button type="button" className="pg-button" onClick={onClose}>Saltar</button>
          )}
          {ultimo ? (
            <button ref={principalRef} type="button" className="pg-button is-primary" onClick={onClose}>Entendido</button>
          ) : (
            <button ref={principalRef} type="button" className="pg-button is-primary" onClick={() => setIndice((valor) => valor + 1)}>Siguiente</button>
          )}
        </footer>
        {ultimo && onGuardarZona ? (
          <button type="button" className="pg-link-button gs-zona" onClick={onGuardarZona}>
            <CloudDownload size={15} />Guardar la zona de este barrio ahora
          </button>
        ) : null}
      </section>
    </div>
  );
}
