import { useEffect, useState } from "react";
import { Icon } from "../../../components/Icon";
import { cifrasCruce } from "../utils/loteTerritorial";

// Cruce lote–clave (Análisis): cuántos lotes tienen cuenta y de dónde sale la clave, y la
// muestra para revisar en QGIS. Se calcula con `npm run gis:cruce:lote-clave` en el backend.
export default function CruceLoteClave({ api, puedeExportar, notify }) {
  const [resumen, setResumen] = useState(null);
  const [error, setError] = useState("");
  const [bajando, setBajando] = useState(false);

  useEffect(() => {
    let cancelado = false;
    api.cruceResumen().then((data) => !cancelado && setResumen(data)).catch((reason) => !cancelado && setError(reason.message));
    return () => { cancelado = true; };
  }, [api]);

  const bajarMuestra = async () => {
    setBajando(true);
    try {
      const blob = await api.cruceMuestra(100);
      const url = URL.createObjectURL(blob);
      const enlace = Object.assign(document.createElement("a"), { href: url, download: "muestra_cruce_lote_clave.geojson" });
      document.body.append(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (reason) {
      notify?.(reason.message);
    } finally {
      setBajando(false);
    }
  };

  const cifras = cifrasCruce(resumen);
  return (
    <section className="sig-cruce" aria-labelledby="sig-cruce-titulo">
      <header>
        <div>
          <h3 id="sig-cruce-titulo">Cruce lote–clave</h3>
          <p>Cada punto de catastro (cuenta de Aguas) se une a su lote: dentro del dibujo o, si quedó en la acera, al lote más cercano a {resumen?.tolerancia_m ?? 10} m o menos.</p>
        </div>
        {puedeExportar && resumen?.calculado ? (
          <button type="button" className="sig-cruce-bajar" onClick={bajarMuestra} disabled={bajando}>
            <Icon name="download" />{bajando ? "Preparando…" : "Muestra para QGIS"}
          </button>
        ) : null}
      </header>
      {error ? <p className="sig-drawer-error">{error}</p> : !resumen ? <p className="sig-empty-note">Cargando el cruce…</p> : !resumen.calculado ? (
        <p className="sig-empty-note">Todavía no se ha calculado. En el backend: <code>npm run gis:cruce:lote-clave</code>.</p>
      ) : (
        <>
          <dl className="sig-cruce-cifras">
            {cifras.map((cifra) => (
              <div key={cifra.key} className={cifra.tono ? `is-${cifra.tono}` : ""}>
                <dt>{cifra.label}</dt>
                <dd>{cifra.valor}</dd>
                {cifra.detalle ? <small>{cifra.detalle}</small> : null}
              </div>
            ))}
          </dl>
          <p className="sig-cruce-nota">La clave importada de QGIS no se modifica. En la ficha del lote, lo que no cae dentro del dibujo se muestra como clave probable. La muestra trae 100 líneas del punto al lote asignado (cercanos, dudosos y unos dentro como control); anota en la columna <code>revision</code> si quedó bien.</p>
        </>
      )}
    </section>
  );
}
