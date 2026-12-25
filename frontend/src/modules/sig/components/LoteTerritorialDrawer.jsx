import { Icon } from "../../../components/Icon";
import { useSalida } from "../../impresion/useSalida";
import { activeServices, claveProbableTexto, fuentePuntoTexto, loteTitle, money, text, vinculoLabel } from "../utils/loteTerritorial";

const Row = ({ label, value }) => <div><dt>{label}</dt><dd>{value}</dd></div>;
const Count = ({ label, value }) => <span><strong>{value ?? 0}</strong>{label}</span>;

export default function LoteTerritorialDrawer({ data, loading, error, session, onClose, onCreateInspection, onOpenFicha, onOpenFieldValidation }) {
  const { salir } = useSalida();
  const padron = data?.abonado_actual;
  const services = activeServices(padron?.servicios);
  const fichas = data?.fichas_relacionadas || [];
  const puntos = data?.puntos_control || [];
  const inspecciones = data?.inspecciones || [];
  const canCreateInspection = session?.user?.role === "admin";
  // Con el cruce calculado la clave sale de ahí (puede ser probable); si no, la importada.
  const claveCruce = claveProbableTexto(data?.clave_probable);
  const claveLote = claveCruce?.valor || data?.clave_catastral || data?.catastro_clave || "";
  const puntosCatastro = data?.catastro_relacionados || [];
  const verPuntos = puntosCatastro.length > 1 || puntosCatastro.some((p) => p.fuente && p.fuente !== "dentro");
  const canOpenFicha = fichas.length === 1;
  const fichaAction = fichas.length > 1 ? "Fichas múltiples" : canOpenFicha ? "Ver ficha" : "Sin ficha relacionada";
  const print = () => salir("imprimir", async () => (await import("../loteHoja")).hojaLote(data));

  return (
    <aside className="sig-drawer sig-lote-drawer" aria-label="Expediente territorial del lote">
      <header>
        <div>
          <span>Expediente territorial</span>
          <h2>{loading ? "Cargando lote..." : loteTitle(data)}</h2>
          <p>{text(claveLote, "Sin clave catastral")}{claveCruce && data?.clave_probable?.fuente !== "dentro" ? <small className="sig-clave-nota"> · {claveCruce.nota}</small> : null}</p>
        </div>
        <button type="button" onClick={onClose} aria-label="Cerrar expediente"><Icon name="logout" /></button>
      </header>

      {error ? <p className="sig-drawer-error">{error}</p> : null}
      {loading ? <p className="sig-empty-note">Consultando detalle territorial...</p> : (
        <>
          <div className={`sig-vinculo is-${data?.vinculo?.estado || "unlinked"}`}>
            <strong>{vinculoLabel(data?.vinculo?.estado)}</strong>
            <span>{data?.vinculo?.motivo || "Sin cruce confirmado."}</span>
          </div>

          <div className="sig-lote-counts">
            <Count label="Abonados" value={puntosCatastro.length || (padron ? 1 : 0)} />
            <Count label="Levantamientos" value={puntos.length} />
            <Count label="Inspecciones" value={inspecciones.length} />
            <Count label="Fichas" value={fichas.length} />
          </div>

          <section>
            <h3>Identificación territorial</h3>
            <dl>
              <Row label="Barrio" value={text(data?.barrio)} />
              <Row label="Clave barrio" value={text(data?.barrio_clave, "Sin clave")} />
              <Row label="Manzana" value={text(data?.manzana)} />
              <Row label="Número de lote" value={text(data?.numero_lote)} />
              <Row label="Fuente" value={text(data?.source_dataset || data?.source_fid)} />
            </dl>
          </section>

          <section>
            <h3>Padrón / FoxPro</h3>
            <dl>
              <Row label="Abonado" value={text(padron?.nombre || data?.inquilino || data?.abonado, "Sin cruce con padrón")} />
              <Row label="Cuenta" value={text(padron?.abonado || data?.abonado, "Sin cuenta")} />
              <Row label="Servicios" value={services.length ? services.join(", ") : padron ? "Sin activos" : "Sin dato"} />
              <Row label="Mora" value={money(padron?.mora?.total ?? padron?.total ?? 0)} />
            </dl>
          </section>

          <section>
            <h3>Actividad territorial</h3>
            <dl>
              <Row label="Levantamientos" value={puntos.length ? `${puntos.length} relacionado(s)` : "Sin levantamientos"} />
              <Row label="Inspecciones" value={inspecciones.length ? `${inspecciones.length} relacionada(s)` : "Sin inspecciones"} />
              <Row label="Fichas clandestinas" value={fichas.length ? `${fichas.length} relacionada(s)` : "Sin ficha relacionada"} />
            </dl>
          </section>

          {verPuntos ? (
            <section>
              <h3>Puntos de catastro del lote</h3>
              <ul className="sig-puntos-lote">
                {puntosCatastro.map((punto) => (
                  <li key={punto.id} className={punto.fuente === "dudoso" ? "is-dudoso" : ""}>
                    <strong>{text(punto.clave_catastral, "Sin clave")}</strong>
                    <span>{text(punto.inquilino || punto.abonado, "Sin nombre")}</span>
                    {punto.fuente ? <small>{fuentePuntoTexto(punto)}</small> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {data?.vinculo?.estado === "ambiguous" ? <p className="sig-drawer-warning">El lote tiene puntos de catastro de varias claves. Revisa cuál corresponde antes de usarla como vínculo confirmado.</p> : null}

          <div className="sig-drawer-actions">
            <button type="button" disabled={!canOpenFicha} onClick={() => canOpenFicha && onOpenFicha?.(fichas[0])}><Icon name="records" />{fichaAction}</button>
            <button type="button" disabled={!canCreateInspection} onClick={() => onCreateInspection?.(data)}><Icon name="plus" />{canCreateInspection ? "Crear inspección" : "Sin permiso para crear"}</button>
            <button type="button" disabled={!puntos.length} onClick={() => onOpenFieldValidation?.(puntos.length === 1 ? { pointId: puntos[0].id } : { clave: claveLote })}><Icon name="map" />Ver levantamientos</button>
            <button type="button" onClick={print}><Icon name="print" />Imprimir ficha</button>
          </div>
        </>
      )}
    </aside>
  );
}
