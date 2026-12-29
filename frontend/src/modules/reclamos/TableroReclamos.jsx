import { Icon } from "../../components/Icon";
import { atrasado, columnasTablero, diasDe, nombreDe } from "./reclamosMesa";
import { textoLegible } from "./reclamosFormato";

const TARJETAS = 15;

// Cada reclamo en la columna de lo que le falta. Un clic en la tarjeta lo abre.
export default function TableroReclamos({ data, filtros, onAbrir, onSolucionar, onVerLista }) {
  return <div className="rcm-tablero" aria-busy={!data}>
    {columnasTablero(data?.abiertos, data?.cerrados_hoy, filtros).map((columna) => <section key={columna.llave} className={`rcm-columna is-${columna.tono}`} aria-label={`${columna.titulo}: ${columna.items.length}`}>
      <h2><Icon name={columna.icono} />{columna.titulo}<span>{data ? columna.items.length : "–"}</span></h2>
      <div className="rcm-tarjetas" tabIndex={columna.items.length > 4 ? 0 : undefined}>
        {columna.items.slice(0, TARJETAS).map((reclamo) => <Tarjeta key={reclamo.id} reclamo={reclamo} onAbrir={onAbrir} onSolucionar={onSolucionar} />)}
        {data && !columna.items.length ? <p>Nada por aquí.</p> : null}
        {columna.items.length > TARJETAS ? <button type="button" className="rc-boton" onClick={() => onVerLista(columna.ver)}>Ver los {columna.items.length} en lista</button> : null}
      </div>
    </section>)}
  </div>;
}

function Tarjeta({ reclamo, onAbrir, onSolucionar }) {
  const cerrado = reclamo.estado === "CERRADO";
  const dias = diasDe(reclamo);
  const texto = cerrado ? reclamo.solucion?.etiqueta || "Archivado" : reclamo.respuesta ? `“${textoLegible(reclamo.respuesta)}”` : reclamo.devuelto ? `Devuelto: ${textoLegible(reclamo.devuelto.nota)}` : textoLegible(reclamo.detalle);
  const ficha = <button type="button" className="rcm-tarjeta" data-reclamo={reclamo.id} aria-haspopup="dialog" onClick={() => onAbrir(reclamo)}>
    <span className="rcm-tarjeta-motivo">{reclamo.motivo_etiqueta}<b className={cerrado ? "is-verde" : atrasado(reclamo) ? "is-rojo" : ""}>{cerrado ? "Resuelto" : dias ? `${dias} ${dias === 1 ? "día" : "días"}` : "Hoy"}</b></span>
    <strong>{nombreDe(reclamo)}</strong>
    {texto ? <span className="rcm-tarjeta-texto">{texto}</span> : null}
    <span className="rcm-tarjeta-pie"><span>{reclamo.barrio_nombre || "Sin barrio"}</span>{reclamo.responsable ? <span>{reclamo.responsable.nombre}</span> : null}</span>
  </button>;
  if (cerrado || !onSolucionar) return ficha;
  return <div className="rcm-con-solucion">
    {ficha}
    <button type="button" className="rc-enlace" aria-haspopup="dialog" onClick={() => onSolucionar(reclamo)}>
      Dar solución<span className="rc-sr"> a {nombreDe(reclamo)}, reclamo #{reclamo.id}</span>
    </button>
  </div>;
}
