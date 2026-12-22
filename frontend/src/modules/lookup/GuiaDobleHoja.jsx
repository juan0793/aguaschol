import { useState } from "react";
import { CircleHelp } from "lucide-react";

const LLAVE = "controlaguas.buscar.guiaDoble";
const leida = () => { try { return localStorage.getItem(LLAVE) === "1"; } catch { return false; } };

// La hoja carta partida en dos: se llena igual que al ir añadiendo cuentas.
function Hoja({ llenas, imprime = false }) {
  const mitad = (y, llena) => llena
    ? <g className="is-llena"><rect x="13" y={y} width="38" height="27" rx="2" /><path d={`M18 ${y + 8}H36M18 ${y + 14}H46M18 ${y + 20}H41`} /></g>
    : <rect className="is-vacia" x="13" y={y} width="38" height="27" rx="2" />;
  return (
    <svg className={imprime ? "bc-guia-hoja is-imprime" : "bc-guia-hoja"} viewBox="0 0 64 80" fill="none" aria-hidden="true">
      <rect className="is-papel" x="7" y="4" width="50" height="72" rx="4" />
      {mitad(10, llenas > 0)}
      {mitad(43, llenas > 1)}
      {imprime ? <g className="is-lista"><circle cx="54" cy="70" r="9" /><path d="M50 70l3 3 5-6" /></g> : null}
    </svg>
  );
}

// Minitutorial de Buscar clave: dos abonados en la misma hoja. Sale abierto hasta
// que se toca "Entendido"; después queda como un enlace para volver a verlo.
export default function GuiaDobleHoja() {
  const [abierta, abrir] = useState(() => !leida());
  const cerrar = () => {
    try { localStorage.setItem(LLAVE, "1"); } catch { /* sin almacenamiento: vuelve a salir la próxima vez */ }
    abrir(false);
  };
  if (!abierta) {
    return <button type="button" className="bc-guia-abrir" onClick={() => abrir(true)}><CircleHelp aria-hidden="true" />Cómo imprimir dos abonados en una hoja</button>;
  }
  return (
    <section className="bc-guia" aria-labelledby="bc-guia-titulo">
      <div className="bc-guia-cabeza">
        <h2 id="bc-guia-titulo">Imprime dos abonados en una hoja</h2>
        <button type="button" className="bc-enlace" onClick={cerrar}>Entendido</button>
      </div>
      <ol>
        <li><Hoja llenas={1} /><p><b>1. Busca el primero</b>En su cuenta, toca <q>Dos por hoja</q>.</p></li>
        <li><Hoja llenas={2} /><p><b>2. Busca el segundo</b>Toca <q>Añadir segunda</q>.</p></li>
        <li><Hoja llenas={2} imprime /><p><b>3. Imprime</b>Toca <q>Imprimir ambas</q> o <q>PDF doble</q>.</p></li>
      </ol>
      <p className="bc-guia-nota">Para imprimir otros dos, quita los anteriores con la ✕ y repite.</p>
    </section>
  );
}
