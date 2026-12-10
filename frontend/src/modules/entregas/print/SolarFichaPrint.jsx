import logoAguasCholuteca from "../../../assets/logo-aguas-choluteca.png";
import { barrioDe, etiquetaSolar, serviciosTexto } from "../utils/solares";
import { filaCiclo, tomadoComoBaldio, ubicacionPartes } from "../utils/solaresFicha";
import { formatDate, formatDateTime, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import "./weeklyReportStyles.css";
import "./loteSobrantesStyles.css";
import "./solaresFicha.css";

const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
const cambio = (valor) => (valor == null ? "" : `${valor > 0 ? "+" : valor < 0 ? "−" : ""}${formatLempiras(Math.abs(valor))}`);

// Ficha de un solar baldío en una sola hoja (2026-12-10): cómo se tomó como baldío,
// los datos del padrón, la ubicación (coordenadas, sin mapa para que quepa) y, ciclo por ciclo, qué pasó con la
// factura (del reporte de entregas), quién era el responsable y cuánto debía la cuenta
// en el padrón de ese ciclo. El PDF (solarFichaPdf.js) arma lo mismo.
export default function SolarFichaPrint({ hoja }) {
  if (!hoja?.ficha) return null;
  const { ficha, motivos = [], verSaldo } = hoja;
  const { solar, ciclos, resumen, ubicacion } = ficha;
  const lugar = ubicacionPartes(ubicacion);
  const mayor = Math.max(1, ...ciclos.map((ciclo) => Number(ciclo.deuda?.total || 0)));
  const sinCopia = ciclos.some((ciclo) => !ciclo.en_curso && !ciclo.deuda);

  return (
    <div className="ent-hojas">
      <article className="ent-hoja ent-solf-hoja">
        <header className="ent-hoja-head">
          <img src={logoAguasCholuteca} alt="Aguas de Choluteca" />
          <div className="ent-hoja-head-texto">
            <span>Aguas de Choluteca · Control de entregas</span>
            <h1>Ficha de solar baldío</h1>
            <p>{etiquetaSolar(solar)} · {barrioDe(solar)}</p>
          </div>
          <span className={`ent-solf-certeza${solar.certeza === "por_revisar" ? " is-revisar" : ""}`}>{solar.certeza === "por_revisar" ? "Por revisar" : "Confirmado"}</span>
        </header>

        <section className="ent-solf-tomado" aria-label="Tomado como solar baldío">
          <h2>Tomado como solar baldío</h2>
          <ul>{tomadoComoBaldio(solar).map((renglon) => <li key={renglon}>{renglon}</li>)}</ul>
          {solar.certeza === "por_revisar" ? <p>Por revisar: solo lo dice una observación del técnico; nadie eligió el motivo «Solar baldío».</p> : null}
        </section>

        <div className="ent-solf-datos">
          <section>
            <h2>Datos en el padrón</h2>
            <dl>
              <div><dt>Nombre</dt><dd>{solar.nombre || (solar.cuentas.length ? "Sin nombre en el padrón" : "No está en el padrón")}</dd></div>
              <div><dt>Clave</dt><dd className="is-mono">{solar.clave || "—"}</dd></div>
              <div><dt>Abonado</dt><dd>{solar.cuentas.map((cuenta) => cuenta.abonado).filter(Boolean).join(", ") || solar.abonado || "—"}</dd></div>
              <div><dt>Barrio</dt><dd>{barrioDe(solar)}</dd></div>
              <div><dt>Servicios activos</dt><dd>{serviciosTexto(solar)}</dd></div>
            </dl>
          </section>
          <section>
            <h2>Ubicación</h2>
            <dl>
              <div><dt>Coordenadas</dt><dd className="is-mono">{lugar.coordenadas}</dd></div>
              <div><dt>Origen</dt><dd>{lugar.fuente}</dd></div>
            </dl>
            {verSaldo && solar.cuentas.length ? <dl className="ent-solf-saldo">
              <div><dt>Capital</dt><dd>{formatLempiras(solar.saldo?.capital)}</dd></div>
              <div><dt>Mora</dt><dd className="is-mora">{formatLempiras(solar.saldo?.mora)}</dd></div>
              <div className="is-total"><dt>Deuda hoy</dt><dd>{formatLempiras(solar.saldo?.total)}</dd></div>
            </dl> : null}
          </section>
        </div>

        <dl className="ent-solf-cifras">
          <div><dt>Ciclos sin entregar</dt><dd>{formatNumber(resumen.sin_entregar)} <small>de {plural(resumen.ciclos, "ciclo", "ciclos")}</small></dd></div>
          <div><dt>Como solar</dt><dd>{plural(resumen.como_solar, "ciclo", "ciclos")}</dd></div>
          <div className="is-ancha"><dt>Responsable</dt><dd>{resumen.tecnicos.join(", ") || "—"}</dd></div>
          {verSaldo ? <div><dt>Deuda creció</dt><dd className={resumen.crecimiento > 0 ? "is-mora" : ""}>{resumen.crecimiento == null ? "—" : cambio(resumen.crecimiento)}</dd></div> : null}
        </dl>

        <section className="ent-solf-ciclos">
          <h2>Ciclo por ciclo <small>la factura según el reporte de entregas y la deuda de la cuenta en el padrón</small></h2>
          <table className="ent-hoja-tabla">
            <thead>
              <tr>
                <th>Ciclo</th>
                <th>Factura</th>
                <th>Responsable</th>
                <th>Motivo / observación</th>
                {verSaldo ? <><th className="is-num">Capital</th><th className="is-num">Mora</th><th className="is-num">Deuda acumulada</th><th className="is-num">Cambio</th></> : null}
              </tr>
            </thead>
            <tbody>
              {ciclos.map((ciclo) => {
                const fila = filaCiclo(ciclo, motivos);
                return <tr key={ciclo.clave} className={`is-${fila.tono}`}>
                  <td className="ent-solf-ciclo">{ciclo.etiqueta}{ciclo.padron && ciclo.padron !== "vigente" ? <small>padrón del {formatDate(ciclo.padron)}</small> : ciclo.en_curso ? <small>padrón vigente</small> : null}</td>
                  <td><b className="ent-solf-factura">{fila.factura}</b>{fila.fecha ? <small>{fila.fecha}{ciclo.lote_id ? ` · lote #${ciclo.lote_id}` : ""}</small> : null}</td>
                  <td>{fila.tecnico}</td>
                  <td className="ent-solf-detalle">{fila.detalle || "—"}</td>
                  {verSaldo ? <>
                    <td className="is-num">{ciclo.deuda ? formatLempiras(ciclo.deuda.capital) : "—"}</td>
                    <td className="is-num is-mora">{ciclo.deuda ? formatLempiras(ciclo.deuda.mora) : "—"}</td>
                    <td className="is-num ent-solf-deuda">{ciclo.deuda ? <>
                      <i style={{ "--escala": Number(ciclo.deuda.total) / mayor }} aria-hidden="true" />
                      <strong>{formatLempiras(ciclo.deuda.total)}</strong>
                    </> : "—"}</td>
                    <td className="is-num">{cambio(ciclo.aumento) || "—"}</td>
                  </> : null}
                </tr>;
              })}
            </tbody>
          </table>
          <p className="ent-solf-nota">
            Una factura «Entregada» se deduce del reporte: el barrio tuvo lote cerrado y la cuenta no quedó de sobrante.
            {verSaldo ? " La deuda de cada ciclo es la del padrón importado hasta su cierre; el ciclo en curso usa el padrón vigente." : ""}
            {verSaldo && sinCopia ? " «—»: no hay copia del padrón de ese ciclo." : ""}
          </p>
        </section>

        <footer className="ent-hoja-pie">
          <span>Uso interno · Administración y Gerencia</span>
          <span>{etiquetaSolar(solar)}</span>
          <span>Generado: {formatDateTime(hoja.generadoEn)}</span>
        </footer>
      </article>
    </div>
  );
}
