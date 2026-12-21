import { useMemo } from "react";
import { TOPE_ESPERA, columnasEspera, nombreDe, tecnicoDe, textoDias, tonoDe } from "./reclamosMesa";
import { DIAS_ATRASO } from "./reclamosFormato";

const MAX_PUNTOS = 5;

// Cada punto es un reclamo abierto, puesto en los días que lleva esperando. Tocarlo abre
// su expediente. Lo lleno espera respuesta; lo hueco ya la tiene y falta archivarlo.
export default function LineaEspera({ abiertos, abiertoId, responsable, onAbrir }) {
  const columnas = useMemo(() => columnasEspera(abiertos), [abiertos]);
  const cada = columnas.length > 20 ? 5 : columnas.length > 11 ? 3 : 1;
  const ultimo = columnas.length - 1;
  if (!abiertos.length) return null;
  return <section className="rc-linea" aria-labelledby="rc-linea-titulo">
    <div className="rc-linea-head">
      <h2 id="rc-linea-titulo">Días de espera</h2>
      <p aria-hidden="true"><span className="is-rojo">Más de {DIAS_ATRASO} días</span><span className="is-ocre">Sin respuesta</span><span className="is-azul">Respondido, por archivar</span></p>
    </div>
    <div className="rc-linea-eje" style={{ "--dias": columnas.length }}>
      <i className="rc-linea-atraso" aria-hidden="true" />
      {columnas.map(({ dia, items }) => <div key={dia} className="rc-linea-dia">
        {items.length > MAX_PUNTOS ? <small>+{items.length - MAX_PUNTOS + 1}</small> : null}
        {items.slice(0, items.length > MAX_PUNTOS ? MAX_PUNTOS - 1 : MAX_PUNTOS).reverse().map((reclamo) => {
          const ajeno = responsable && String(reclamo.responsable?.id ?? "sin") !== responsable;
          const texto = `${nombreDe(reclamo)}, ${reclamo.estado === "RESPONDIDO" ? "respondido" : "sin respuesta"}, ${dia ? textoDias(dia) : "de hoy"}, ${tecnicoDe(reclamo)}`;
          return <button type="button" key={reclamo.id} style={{ "--n": dia }} title={texto} aria-label={`Abrir reclamo #${reclamo.id}: ${texto}`} aria-pressed={abiertoId === reclamo.id}
            className={`is-${tonoDe(reclamo)}${abiertoId === reclamo.id ? " is-activo" : ""}${ajeno ? " is-ajeno" : ""}`} onClick={() => onAbrir(reclamo)} />;
        })}
        <span aria-hidden="true">{dia === 0 ? "Hoy" : dia === ultimo ? (dia === TOPE_ESPERA ? "30+" : dia) : dia % cada === 0 && ultimo - dia >= cada / 2 ? dia : ""}</span>
      </div>)}
    </div>
  </section>;
}
