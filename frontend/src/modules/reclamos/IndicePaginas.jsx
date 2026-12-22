import { Icon } from "../../components/Icon";
import { indicePaginas } from "../entregas/utils/descartes";
import { plural } from "./reclamosFormato";

// Pie pequeño de una lista: cuántos hay y, si no caben en una página, el índice.
export default function IndicePaginas({ pagina, porPagina, total, uno = "reclamo", varios = "reclamos", onPagina }) {
  if (!total) return null;
  const paginas = Math.ceil(total / porPagina);
  const actual = Math.min(pagina, paginas);
  return <div className="rc-paginas">
    <span>{paginas > 1 ? `${(actual - 1) * porPagina + 1}–${Math.min(actual * porPagina, total)} de ${plural(total, uno, varios)}` : plural(total, uno, varios)}</span>
    {paginas > 1 ? <nav aria-label={`Páginas de ${varios}`}>
      <button type="button" disabled={actual === 1} onClick={() => onPagina(actual - 1)} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
      {indicePaginas(actual, paginas, 1).map((numero, indice) => (numero === "…" ? <i key={`salto-${indice}`} aria-hidden="true">…</i>
        : <button type="button" key={numero} aria-current={numero === actual ? "page" : undefined} aria-label={`Página ${numero}`} onClick={() => onPagina(numero)}>{numero}</button>))}
      <button type="button" disabled={actual === paginas} onClick={() => onPagina(actual + 1)} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
    </nav> : null}
  </div>;
}
