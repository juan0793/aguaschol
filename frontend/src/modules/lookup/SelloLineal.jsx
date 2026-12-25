import { useEffect, useState } from "react";

// El sello de Aguas de Choluteca en una sola línea: puente, gota y río, sin letras.
// Solo para Buscar clave; los documentos y la barra siguen con el logo oficial.
// Con `busquedas`, un tramo naranja aparece en cada una, da la vuelta al aro y se va;
// si la respuesta tarda (`esperando`), sigue girando hasta que llega. Quieto, todo es azul.
const VUELTA = 1000; // igual que la transición de .is-veloz

export default function SelloLineal({ className = "bc-sello", busquedas = null, esperando = false }) {
  const [vueltas, girar] = useState(0);
  const [corriendo, correr] = useState(false);
  useEffect(() => {
    if (!busquedas) return undefined;
    girar((n) => n + 1);
    correr(true);
    const seguir = esperando ? setInterval(() => girar((n) => n + 1), VUELTA * 0.6) : null;
    const parar = esperando ? null : setTimeout(() => correr(false), VUELTA);
    return () => { clearInterval(seguir); clearTimeout(parar); };
  }, [busquedas, esperando]);
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle className="is-trazo" pathLength="1" cx="100" cy="100" r="96" />
      <path className="is-trazo" pathLength="1" d="M68 36H132M74 54H126M74 36V143M126 36V143" />
      <path className="is-trazo" pathLength="1" d="M74 54C70 96 54 128 30 145M126 54C130 96 146 128 170 145" />
      <path className="is-gota" d="M100 86C100 86 84 108 84 120A16 16 0 0 0 116 120C116 108 100 86 100 86Z" />
      <path className="is-ola" d="M24 153C48 143 72 145 100 152S152 161 176 152" />
      <path className="is-ola is-segunda" d="M50 174C70 166 88 168 104 173S136 179 150 174" />
      {busquedas == null ? null : <circle className={`is-veloz${corriendo ? " is-corriendo" : ""}`} pathLength="100" cx="100" cy="100" r="96" style={{ transform: `rotate(${vueltas * 360 - 90}deg)` }} />}
    </svg>
  );
}
