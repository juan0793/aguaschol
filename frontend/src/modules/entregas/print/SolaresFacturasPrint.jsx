import logoAguasCholuteca from "../../../assets/logo-aguas-choluteca.png";
import { barrioDe, etiquetaSolar } from "../utils/solares";
import { ESTADOS_DOCUMENTO, motivoTexto, resumenFacturas } from "../utils/solaresFicha";
import { formatDate, formatDateTime, formatNumber } from "../utils/entregasFormatters";
import "./weeklyReportStyles.css";
import "./loteSobrantesStyles.css";
import "./solaresFicha.css";

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;

// Facturas no entregadas de los solares que se ven (2026-12-10), por ejemplo los de un
// barrio: una fila por documento con fecha, técnico, motivo y observación, y el
// resumen por técnico. El PDF (descargarFacturasPdf en solarFichaPdf.js) arma lo mismo.
export default function SolaresFacturasPrint({ hoja }) {
  if (!hoja?.filas) return null;
  const { filas, barrio, motivos = [] } = hoja;
  const resumen = resumenFacturas(filas);
  const unBarrio = Boolean(barrio);

  return (
    <div className="ent-hojas">
      <article className="ent-hoja ent-solf-hoja ent-sole-hoja">
        <header className="ent-hoja-head">
          <img src={logoAguasCholuteca} alt="Aguas de Choluteca" />
          <div className="ent-hoja-head-texto">
            <span>Aguas de Choluteca · Control de entregas · Solares baldíos</span>
            <h1>Facturas no entregadas</h1>
            <p>{barrio || "Todos los barrios"} · {plural(resumen.n, "factura", "facturas")} de {plural(resumen.solares, "solar", "solares")}{resumen.desde ? ` · ${formatDate(resumen.desde)} al ${formatDate(resumen.hasta)}` : ""}</p>
          </div>
        </header>

        <dl className="ent-solf-cifras ent-solx-cifras">
          <div><dt>Facturas</dt><dd>{formatNumber(resumen.n)}</dd></div>
          <div><dt>Como solar</dt><dd>{formatNumber(resumen.como_solar)}</dd></div>
          <div><dt>Solares</dt><dd>{formatNumber(resumen.solares)}</dd></div>
          <div className="is-ancha"><dt>Por técnico</dt><dd>{resumen.por_tecnico.map((fila) => `${fila.tecnico} ${formatNumber(fila.n)}`).join(" · ")}</dd></div>
        </dl>

        <table className="ent-hoja-tabla ent-sole-tabla">
          <thead>
            <tr>
              <th className="is-num">N.º</th>
              <th>Fecha</th>
              <th>Clave</th>
              <th>Abonado y nombre</th>
              {unBarrio ? null : <th>Barrio</th>}
              <th>Técnico</th>
              <th>Motivo / observación</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {filas.map((fila, indice) => <tr key={fila.id}>
              <td className="is-num">{indice + 1}</td>
              <td className="is-num">{formatDate(fila.fecha)}</td>
              <td className="is-clave">{etiquetaSolar(fila.solar)}</td>
              <td>{fila.solar.nombre || "—"}{fila.solar.abonado ? <small>Abonado {fila.solar.abonado}</small> : null}</td>
              {unBarrio ? null : <td>{barrioDe(fila.solar)}</td>}
              <td>{fila.tecnico || "—"}</td>
              <td>
                <span className={fila.detecta ? "ent-solx-solar" : ""}>{motivoTexto(fila.motivo, motivos)}</span>
                {fila.observacion ? <small>«{fila.observacion}»</small> : null}
              </td>
              <td>{ESTADOS_DOCUMENTO[fila.estado] || fila.estado || "—"}</td>
            </tr>)}
          </tbody>
        </table>

        <footer className="ent-hoja-pie">
          <span>Uso interno · Administración y Gerencia</span>
          <span>{plural(resumen.n, "factura", "facturas")}</span>
          <span>Generado: {formatDateTime(hoja.generadoEn)}</span>
        </footer>
      </article>
    </div>
  );
}
