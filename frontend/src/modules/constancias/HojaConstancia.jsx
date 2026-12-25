import logoAguas from "../../assets/logo-aguas-choluteca.png";
import { FIRMA, MEMBRETE, parrafosDe } from "./constanciaTexto";
import "./constancias.css";

// La constancia en pantalla, con la misma forma del PDF. Va dentro de un `.cst`.
export default function HojaConstancia({ datos, firma = FIRMA }) {
  return (
    <article className="cst-hoja" aria-label="Así saldrá la constancia">
      <header>
        <img src={logoAguas} alt="" />
        <div><strong>{MEMBRETE.empresa}</strong>{MEMBRETE.lineas.map((linea) => <span key={linea}>{linea}</span>)}</div>
      </header>
      <h2>CONSTANCIA</h2>
      {parrafosDe(datos).map((parrafo, i) => <p key={i}>{parrafo.map(({ t, b }, n) => b ? <b key={n}>{t} </b> : <span key={n}>{t} </span>)}</p>)}
      <footer><span>{firma.nombre}</span><b>{firma.cargo}</b></footer>
    </article>
  );
}
