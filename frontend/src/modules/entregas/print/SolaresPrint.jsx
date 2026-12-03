import logoAguasCholuteca from "../../../assets/logo-aguas-choluteca.png";
import { Seccion } from "./WeeklyReportBlocks";
import { FUENTES, cuentaLinea, etiquetaSolar, sabemosDe, serviciosTexto } from "../utils/solares";
import { formatDateTime, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import "./loteSobrantesStyles.css";
import "./descartesPrint.css";

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;

// Lista impresa de Solares baldíos con lo que se ve en pantalla: cifras, tres
// estadísticas (barrio, saldo y cómo se identificó) y cada solar con su saldo, sus
// servicios y lo que se sabe de él. El PDF (solaresPdf.js) arma lo mismo.
export default function SolaresPrint({ hoja }) {
  if (!hoja) return null;
  const { filtros, totales, lista, verSaldo, orden } = hoja;
  const barrios = totales.por_barrio.slice(0, 10);

  return (
    <div className="ent-hojas">
      <article className="ent-hoja ent-desc-hoja ent-sol-hoja">
        <header className="ent-hoja-head">
          <img src={logoAguasCholuteca} alt="Aguas de Choluteca" />
          <div className="ent-hoja-head-texto">
            <span>Aguas de Choluteca · Control de entregas</span>
            <h1>Solares baldíos</h1>
            <p>Predios sin construcción identificados al repartir facturas, en campo y por administración · orden: {orden}</p>
          </div>
        </header>

        {filtros.length ? <section className="ent-hoja-ficha ent-desc-hoja-filtros" aria-label="Filtros aplicados">
          {filtros.map((filtro) => <div key={filtro.rotulo}><span>{filtro.rotulo}</span><strong>{filtro.valor}</strong></div>)}
        </section> : null}

        <dl className="ent-hoja-kpis ent-desc-hoja-kpis">
          <div className="is-destacado"><dt>Solares</dt><dd>{formatNumber(totales.total)}</dd></div>
          <div><dt>Confirmados</dt><dd>{formatNumber(totales.confirmados)}</dd></div>
          <div><dt>Con saldo</dt><dd>{formatNumber(totales.con_saldo)}</dd></div>
          <div><dt>Con agua activa</dt><dd>{formatNumber(totales.con_agua)}</dd></div>
          {verSaldo ? <div><dt>Saldo</dt><dd>{formatLempiras(totales.saldo)}</dd></div> : <div><dt>Fuera del padrón</dt><dd>{formatNumber(totales.sin_padron)}</dd></div>}
        </dl>

        <div className="ent-sol-hoja-stats">
          <table className="ent-hoja-tabla">
            <thead><tr><th>Barrio</th><th className="is-num">Solares</th>{verSaldo ? <th className="is-num">Saldo</th> : null}</tr></thead>
            <tbody>{barrios.map((fila) => <tr key={fila.barrio}><td>{fila.barrio}</td><td className="is-num">{formatNumber(fila.n)}</td>{verSaldo ? <td className="is-num">{formatLempiras(fila.saldo)}</td> : null}</tr>)}</tbody>
          </table>
          {verSaldo ? <table className="ent-hoja-tabla">
            <thead><tr><th>Saldo</th><th className="is-num">Solares</th><th className="is-num">Suma</th></tr></thead>
            <tbody>{totales.por_rango.map((rango) => <tr key={rango.codigo}><td>{rango.etiqueta}</td><td className="is-num">{formatNumber(rango.n)}</td><td className="is-num">{formatLempiras(rango.saldo)}</td></tr>)}</tbody>
          </table> : null}
          <table className="ent-hoja-tabla">
            <thead><tr><th>Identificado por</th><th className="is-num">Solares</th></tr></thead>
            <tbody>{FUENTES.map((fuente) => <tr key={fuente.codigo}><td>{fuente.etiqueta}</td><td className="is-num">{formatNumber(totales.por_fuente[fuente.codigo])}</td></tr>)}</tbody>
          </table>
        </div>

        <Seccion
          ancha
          titulo="Lista de solares"
          descripcion="Un solar puede tener varias fuentes; «por revisar» quiere decir que solo lo dice una observación del técnico. El saldo es el del padrón vigente."
          aside={plural(totales.total, "solar", "solares")}
        >
          <table className="ent-hoja-tabla ent-desc-hoja-tabla">
            <thead>
              <tr>
                <th className="is-num">N.º</th>
                <th>Clave / abonado</th>
                <th>Nombre</th>
                {verSaldo ? <th className="is-num">Capital</th> : null}
                {verSaldo ? <th className="is-num">Mora</th> : null}
                {verSaldo ? <th className="is-num">Saldo</th> : null}
                <th>Servicios</th>
                <th>Lo que sabemos</th>
              </tr>
            </thead>
            <tbody>
              {lista.map((solar, indice) => (
                <tr key={solar.llave}>
                  <td className="is-num">{indice + 1}</td>
                  <td className="is-clave">{etiquetaSolar(solar)}{solar.certeza === "por_revisar" ? <small>Por revisar</small> : null}</td>
                  <td>{solar.nombre || (solar.cuentas.length ? "Sin nombre" : "No está en el padrón")}<small>{cuentaLinea(solar)}</small></td>
                  {verSaldo ? <td className="is-num">{solar.cuentas.length ? formatLempiras(solar.saldo?.capital) : "—"}</td> : null}
                  {verSaldo ? <td className="is-num">{solar.cuentas.length ? formatLempiras(solar.saldo?.mora) : "—"}</td> : null}
                  {verSaldo ? <td className="is-num">{solar.cuentas.length ? formatLempiras(solar.saldo?.total) : "—"}</td> : null}
                  <td>{serviciosTexto(solar)}</td>
                  <td>{sabemosDe(solar).slice(0, 3).map((renglon) => <small key={renglon}>{renglon}</small>)}</td>
                </tr>
              ))}
              <tr className="is-total">
                <td colSpan={3}>Total · {plural(totales.total, "solar", "solares")}</td>
                {verSaldo ? <td className="is-num">{formatLempiras(totales.capital)}</td> : null}
                {verSaldo ? <td className="is-num">{formatLempiras(totales.mora)}</td> : null}
                {verSaldo ? <td className="is-num">{formatLempiras(totales.saldo)}</td> : null}
                <td colSpan={2}>{plural(totales.con_agua, "con agua activa", "con agua activa")} · {plural(totales.sin_padron, "fuera del padrón", "fuera del padrón")}</td>
              </tr>
            </tbody>
          </table>
        </Seccion>

        <footer className="ent-hoja-pie">
          <span>Uso interno · Administración y Gerencia</span>
          <span>{plural(totales.total, "solar", "solares")}</span>
          <span>Generado: {formatDateTime(hoja.generadoEn)}</span>
        </footer>
      </article>
    </div>
  );
}
