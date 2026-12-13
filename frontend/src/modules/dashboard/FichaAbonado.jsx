import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { servicios } from "./cortes";
import "./fichaAbonado.css";

const importe = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const monto = n => n == null ? "Sin dato" : "L " + importe.format(n / 100);
const fecha = corte => corte?.fecha ? new Date(corte.fecha).toLocaleDateString("es-HN", {
  day: "numeric", month: "short", year: "numeric", timeZone: "America/Tegucigalpa"
}) : corte?.codigo || "Actual";

export default function FichaAbonado({ fila, cortes, anterior, cerrar }) {
  const ref = useRef(null);
  useEffect(() => {
    const dialogo = ref.current;
    dialogo.showModal();
    dialogo.querySelector("h2").focus({ preventScroll: true });
    return () => dialogo.close();
  }, []);

  const cambio = fila.antes == null ? null : fila.total - fila.antes;
  const maximo = Math.max(1, ...fila.serie);
  const activos = fila.servicios?.map(id => servicios[id]).filter(Boolean);
  const estado = fila.reincidente ? "Reincidente" : fila.total > 0 ? "En mora" : "Al día";

  return createPortal(
    <dialog ref={ref} className="ct-ficha" aria-labelledby="ct-ficha-titulo" onCancel={cerrar}
      onClick={e => { if (e.target === e.currentTarget) cerrar(); }}>
      <article>
        <header>
          <div>
            <p>Abonado <b>{fila.nombre}</b></p>
            <h2 id="ct-ficha-titulo" tabIndex={-1}>{fila.titular === null ? "Varios nombres registrados" : fila.titular || "Nombre sin registrar"}</h2>
          </div>
          <button type="button" aria-label="Cerrar ficha" onClick={cerrar}><X size={19}/></button>
        </header>
        <dl>
          <div><dt>Clave catastral</dt><dd>{fila.clave === null ? "Varias claves" : fila.clave || "Sin registrar"}</dd></div>
          <div><dt>Barrio o colonia</dt><dd>{fila.barrio || "Varios barrios"}</dd></div>
          <div><dt>Servicios activos</dt><dd>{activos?.join(" · ") || "Sin servicios activos registrados"}</dd></div>
        </dl>
        <section className="ct-saldo">
          <p>Saldo al {fecha(cortes[0])} <b className={fila.total > 0 ? "debe" : "dia"}>{estado}</b></p>
          <strong>{monto(fila.total)}</strong>
          <div><span>Capital <b>{monto(fila.capital)}</b></span><span>Intereses <b>{monto(fila.intereses)}</b></span></div>
          {cambio != null && anterior && <p>{cambio === 0 ? "Sin cambios" : (cambio > 0 ? "Aumentó " : "Disminuyó ") + monto(Math.abs(cambio))} desde el {fecha(anterior)}</p>}
        </section>
        <h3>Historial de saldos <span>{cortes.length} {cortes.length === 1 ? "corte" : "cortes"}</span></h3>
        <ol>{cortes.map((corte,i) => {
          const valor = fila.serie[i];
          return <li key={corte.codigo}>
            <span>{fecha(corte)}</span>
            <span aria-hidden="true"><i style={{width:100 * Math.max(0,valor || 0) / maximo + "%"}}/></span>
            <b>{monto(valor)}</b>
          </li>;
        })}</ol>
      </article>
    </dialog>, document.body
  );
}
