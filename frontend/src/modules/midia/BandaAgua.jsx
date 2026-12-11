import { useEffect, useRef, useState } from "react";
import { nivelAgua } from "./miDiaDatos";
import "./bandaAgua.css";

// La banda del técnico: un depósito que se llena con los reclamos que ya respondió en el
// ciclo. A la derecha, la regla con que se mide el nivel de un tanque, una raya por reclamo.
// El último nivel visto se recuerda en la pestaña y el agua se mueve solo con la banda a la
// vista: al responder un reclamo, siempre se ve subir.
const LLAVE = "controlaguas.agua.nivel";
const leerNivel = () => {
  try {
    const valor = Number(window.sessionStorage.getItem(LLAVE));
    return valor >= 0 && valor <= 1 ? valor : 0;
  } catch { return 0; }
};

// Onda que se repite cada 600 unidades: correrla medio ancho la deja igual.
const SUPERFICIE = "M0 20 C75 2 225 2 300 20 S525 38 600 20 S825 2 900 20 S1125 38 1200 20";
// Sin reclamos en el ciclo no hay nada que medir: un poco de agua quieta, sin regla.
const NIVEL_SIN_RECLAMOS = 0.1;
const MAX_RAYAS = 12;
// Con pocos reclamos, cada uno se divide en varias rayas para que siga leyéndose como regla.
const rayasDe = (total) => (total > MAX_RAYAS ? 10 : total * Math.ceil(6 / total));

export default function BandaAgua({ pendientes = 0, respondidos = 0, listo = true, children }) {
  const total = pendientes + respondidos;
  const objetivo = nivelAgua({ pendientes, respondidos }) ?? NIVEL_SIN_RECLAMOS;
  const [mostrado, setMostrado] = useState(leerNivel);
  const bandaRef = useRef(null);

  useEffect(() => {
    if (!listo) return undefined;
    let espera = 0;
    const mover = () => {
      espera = window.setTimeout(() => {
        setMostrado(objetivo);
        try { window.sessionStorage.setItem(LLAVE, String(objetivo)); } catch { /* sin almacenamiento, sube desde el fondo */ }
      }, 250);
    };
    if (typeof IntersectionObserver !== "function") { mover(); return () => window.clearTimeout(espera); }
    const vigia = new IntersectionObserver((entradas) => {
      if (entradas.some((entrada) => entrada.isIntersecting)) { vigia.disconnect(); mover(); }
    }, { threshold: 0.6 });
    vigia.observe(bandaRef.current);
    return () => { vigia.disconnect(); window.clearTimeout(espera); };
  }, [listo, objetivo]);

  const rayas = total ? rayasDe(total) : 0;
  const ola = (trazo) => <svg key={objetivo} viewBox="0 0 1200 42" preserveAspectRatio="none"><path d={trazo} /></svg>;
  return <header ref={bandaRef} className="ba" style={{ "--nivel": mostrado }}>
    <div className="ba-agua" aria-hidden="true">
      <div className="ba-cuerpo is-fondo">{ola(`${SUPERFICIE} V42 H0 Z`)}</div>
      <div className="ba-cuerpo">{ola(`${SUPERFICIE} V42 H0 Z`)}</div>
    </div>
    <div className="ba-agua is-brillo" aria-hidden="true"><div className="ba-cuerpo">{ola(SUPERFICIE)}</div></div>
    {listo && total ? <div className="ba-regla" role="img" aria-label={`${respondidos} de ${total} reclamos de este ciclo ya tienen respuesta`}>
      {Array.from({ length: rayas + 1 }, (_, indice) => <i key={indice} className={indice === 0 || indice === rayas ? "is-larga" : ""} style={{ bottom: `${8 + (70 * indice) / rayas}%` }} />)}
      <span className="ba-marca"><strong>{respondidos}<small> de {total}</small><em>{respondidos === 1 ? "reclamo respondido" : "reclamos respondidos"} en el ciclo</em></strong></span>
    </div> : null}
    <div className="ba-contenido">{children}</div>
  </header>;
}

export const textoNivel = ({ pendientes = 0, respondidos = 0 } = {}) => {
  const total = pendientes + respondidos;
  if (!total) return "Sin reclamos a tu nombre en este ciclo";
  if (!pendientes) return total === 1 ? "Ya respondiste tu reclamo de este ciclo" : `Ya respondiste los ${total} reclamos de este ciclo`;
  return `Has respondido ${respondidos} de ${total} ${total === 1 ? "reclamo" : "reclamos"} este ciclo`;
};
