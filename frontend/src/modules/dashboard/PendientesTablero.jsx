import { Icon } from "../../components/Icon";

const GRAVEDAD = { 1: "Crítico", 2: "Atención" };

// Todo lo que pide una acción, en una sola lista: lo más grave primero y lo ya visto al
// final. «Visto» dura el día y se apaga si cambia la cifra (la clave lleva el texto).
export default function PendientesTablero({ items, vistos, alternarVisto, onAbrir, consultando, fallas = [] }) {
  const clave = (item) => (item.aviso ? item.aviso.clave : `${item.key}:${item.texto}`);
  const filas = [...items].sort((a, b) => vistos.has(clave(a)) - vistos.has(clave(b)));
  const sinVer = filas.filter((item) => !vistos.has(clave(item))).length;
  return (
    <section className="dp-pend" aria-labelledby="dp-pend-titulo">
      <h2 id="dp-pend-titulo">Lo que espera por ti</h2>
      {filas.length ? <p className="dp-ref">{sinVer ? `${sinVer} ${sinVer === 1 ? "asunto" : "asuntos"} por atender, lo más urgente primero` : "Ya viste todo; lo resuelto sale solo de la lista"}</p> : null}
      {filas.length ? (
        <ol>
          {filas.map((item) => {
            const visto = vistos.has(clave(item));
            return (
              <li key={item.key} className={visto ? "is-visto" : ""}>
                <i className={`dws-shape is-${item.severidad}`} role="img" aria-label={GRAVEDAD[item.severidad]} title={GRAVEDAD[item.severidad]} />
                <p>{item.texto}{item.cifra != null ? `: ${item.cifra.toLocaleString("es-HN")}` : ""}{item.detalle ? <small>{item.detalle}</small> : null}</p>
                <button type="button" className="dws-btn" onClick={() => onAbrir(item)}>{item.accion}<Icon name="arrowRight" /></button>
                <button type="button" className="dp-visto" aria-pressed={visto} aria-label={`Marcar visto: ${item.texto}`} title={visto ? "Visto hoy" : "Marcar visto"} onClick={() => alternarVisto(clave(item))}><Icon name="success" /></button>
              </li>
            );
          })}
        </ol>
      ) : consultando ? <p className="dp-ref">Consultando…</p> : fallas.length ? null : <p className="dp-calma"><Icon name="checkCircle" />Nada atrasado. Todo va al día.</p>}
      {fallas.length ? <p className="dp-falla" role="status">No respondió {fallas.join(", ")}; se vuelve a intentar en un minuto.</p> : null}
    </section>
  );
}
