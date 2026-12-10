import logoAguasCholuteca from "../../../assets/logo-aguas-choluteca.png";
import { barrioDe, etiquetaSolar, serviciosTexto } from "../utils/solares";
import { descripcionSolar, tomadoCorto, totalesElegidos } from "../utils/solaresFicha";
import { formatDateTime, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import "./weeklyReportStyles.css";
import "./loteSobrantesStyles.css";
import "./solaresFicha.css";

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;

// Solares que eligió administración (2026-12-10): solo su descripción, el barrio y la
// deuda, y en cada uno cómo quedó registrado como solar baldío. El PDF
// (solaresElegidosPdf en solarFichaPdf.js) arma lo mismo.
export default function SolaresElegidosPrint({ hoja }) {
  if (!hoja?.lista?.length) return null;
  const { lista, verSaldo } = hoja;
  const totales = totalesElegidos(lista);

  return (
    <div className="ent-hojas">
      <article className="ent-hoja ent-solf-hoja ent-sole-hoja">
        <header className="ent-hoja-head">
          <img src={logoAguasCholuteca} alt="Aguas de Choluteca" />
          <div className="ent-hoja-head-texto">
            <span>Aguas de Choluteca · Control de entregas</span>
            <h1>Solares baldíos</h1>
            <p>{plural(totales.n, "predio registrado", "predios registrados")} como solar baldío{verSaldo ? ` · deuda ${formatLempiras(totales.total)}` : ""}</p>
          </div>
        </header>

        <p className="ent-sole-aviso">
          Estos predios están tomados como <strong>solar baldío</strong> (sin construcción) en Control de entregas: el técnico no entregó la factura por ese motivo, se marcaron en campo o los agregó administración.
          {totales.n - totales.confirmados ? ` ${plural(totales.n - totales.confirmados, "está", "están")} por revisar: solo lo dice una observación del técnico.` : ""}
        </p>

        <table className="ent-hoja-tabla ent-sole-tabla">
          <thead>
            <tr>
              <th className="is-num">N.º</th>
              <th>Clave</th>
              <th>Descripción</th>
              <th>Barrio</th>
              <th>Tomado como baldío</th>
              {verSaldo ? <th className="is-num">Deuda</th> : null}
            </tr>
          </thead>
          <tbody>
            {lista.map((solar, indice) => {
              const descripcion = descripcionSolar(solar);
              return <tr key={solar.llave}>
                <td className="is-num">{indice + 1}</td>
                <td className="is-clave">{etiquetaSolar(solar)}</td>
                <td>
                  <strong>{descripcion.nombre}</strong>
                  {descripcion.cuenta ? <small>{descripcion.cuenta}</small> : null}
                  {solar.cuentas.length ? <small>Servicios: {serviciosTexto(solar)}</small> : null}
                  {descripcion.observacion ? <small>{descripcion.observacion}</small> : null}
                </td>
                <td>{barrioDe(solar)}</td>
                <td className="ent-sole-tomado">{tomadoCorto(solar) || "—"}{solar.certeza === "por_revisar" ? <small>Por revisar</small> : null}</td>
                {verSaldo ? <td className="is-num is-saldo">{solar.cuentas.length ? <>{formatLempiras(solar.saldo?.total)}<small>mora {formatLempiras(solar.saldo?.mora)}</small></> : "—"}</td> : null}
              </tr>;
            })}
          </tbody>
          <tbody className="ent-sole-total">
            <tr>
              <td colSpan={5}>Total · {plural(totales.n, "solar", "solares")}</td>
              {verSaldo ? <td className="is-num">{formatLempiras(totales.total)}<small>mora {formatLempiras(totales.mora)}</small></td> : null}
            </tr>
          </tbody>
        </table>

        <footer className="ent-hoja-pie">
          <span>Uso interno · Administración y Gerencia</span>
          <span>{plural(totales.n, "solar", "solares")}</span>
          <span>Generado: {formatDateTime(hoja.generadoEn)}</span>
        </footer>
      </article>
    </div>
  );
}
