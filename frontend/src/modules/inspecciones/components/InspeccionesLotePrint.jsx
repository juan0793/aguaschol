import { useCallback, useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import { printDocument } from "../../../utils/printDocument";
import { PRINT_STYLES, buildOrdenBody, buildReporteBody, opcionesIniciales } from "../utils/inspeccionPrintDocs";
import { estadoClass, estadoLabel } from "../utils/inspeccionesFormatters";
import InspeccionPrintMapCapture from "./InspeccionPrintMapCapture";

// Mapa oculto de una inspección del lote. El callback tiene que ser estable: si cambia,
// InspeccionPrintMapCapture vuelve a montar el mapa.
function MapaDelLote({ id, puntos, onCapture }) {
  const capturar = useCallback((imagen) => onCapture(id, imagen), [id, onCapture]);
  return <InspeccionPrintMapCapture points={puntos} onCapture={capturar} />;
}

const TITULOS = { orden: "Órdenes de inspección", reporte: "Reportes técnicos de inspección" };

// Imprime varias inspecciones seguidas, una por hoja, con los mismos documentos de la vista
// previa individual. Los textos salen corregidos para imprimir; para retocar uno a mano se usa
// la impresión individual desde el detalle.
export default function InspeccionesLotePrint({ api, seleccion, tipoInicial = "orden", onClose, onPrinted, notify }) {
  const [tipo, setTipo] = useState(tipoInicial);
  const [pageSize, setPageSize] = useState("Letter portrait");
  const [conMapa, setConMapa] = useState(true);
  const [docs, setDocs] = useState(null);
  const [fallidas, setFallidas] = useState([]);
  const [mapas, setMapas] = useState({});
  const [imprimiendo, setImprimiendo] = useState(false);

  useEffect(() => {
    let cancelled = false;
    Promise.allSettled(seleccion.map(async (item) => {
      const [inspeccion, gps] = await Promise.all([api.detail(item.id), api.gps(item.id).catch(() => [])]);
      return { inspeccion, gps: Array.isArray(gps) ? gps : gps?.items || [] };
    })).then((results) => {
      if (cancelled) return;
      setDocs(results.filter((r) => r.status === "fulfilled").map((r) => r.value));
      setFallidas(seleccion.filter((_, index) => results[index].status === "rejected"));
    });
    return () => { cancelled = true; };
  }, [api, seleccion]);

  const guardarMapa = useCallback((id, imagen) => setMapas((current) => ({ ...current, [id]: imagen })), []);
  const usaMapas = tipo === "reporte" && conMapa;
  const conPuntos = useMemo(() => (docs || []).filter((doc) => doc.gps.length), [docs]);
  const mapasPendientes = usaMapas ? conPuntos.filter((doc) => mapas[doc.inspeccion.id] === undefined).length : 0;
  const sinFinalizar = tipo === "reporte" ? (docs || []).filter((doc) => doc.inspeccion.estado !== "FINALIZADA").length : 0;

  const bodyHtml = useMemo(() => (docs || []).map(({ inspeccion, gps }) => (
    tipo === "orden"
      ? buildOrdenBody(inspeccion, opcionesIniciales(inspeccion))
      : buildReporteBody(inspeccion, gps, opcionesIniciales(inspeccion, { mostrarGps: conMapa, mapImage: mapas[inspeccion.id] || "" }))
  )).join(""), [docs, tipo, conMapa, mapas]);

  const imprimir = async () => {
    if (!docs?.length || imprimiendo) return;
    setImprimiendo(true);
    try {
      const result = await printDocument(TITULOS[tipo], `${PRINT_STYLES}${bodyHtml}`, { pageSize, pageMargin: "8mm" });
      if (!result?.printed) return;
      const registros = await Promise.allSettled(docs.map(({ inspeccion }) => api.printEvent(inspeccion.id, tipo, "IMPRESO")));
      const sinRegistro = registros.filter((r) => r.status === "rejected").length;
      notify(sinRegistro ? `Se imprimieron ${docs.length}, pero ${sinRegistro} no quedaron registradas como impresas.` : `Impresión registrada en ${docs.length} ${docs.length === 1 ? "inspección" : "inspecciones"}.`);
      onPrinted?.();
    } finally {
      setImprimiendo(false);
    }
  };

  const listo = docs && docs.length > 0 && !mapasPendientes;
  const total = seleccion.length;

  return (
    <div className="cl-drawer-backdrop" role="dialog" aria-modal="true" aria-label="Imprimir inspecciones seleccionadas">
      {usaMapas ? conPuntos.map((doc) => <MapaDelLote key={doc.inspeccion.id} id={doc.inspeccion.id} puntos={doc.gps} onCapture={guardarMapa} />) : null}
      <div className="cl-drawer ins-print-drawer ins-lote-drawer">
        <header>
          <div><span className="cl-kicker">{total} {total === 1 ? "seleccionada" : "seleccionadas"}</span><h2>Imprimir en lote</h2></div>
          <button type="button" className="cl-icon-button" onClick={onClose} aria-label="Cerrar"><Icon name="close" /></button>
        </header>
        <div className="cl-drawer-scroll">
          <div className="ins-print-controls">
            <div className="ins-seg" role="group" aria-label="Documento">
              <button type="button" aria-pressed={tipo === "orden"} className={tipo === "orden" ? "is-active" : ""} onClick={() => setTipo("orden")}>Órdenes</button>
              <button type="button" aria-pressed={tipo === "reporte"} className={tipo === "reporte" ? "is-active" : ""} onClick={() => setTipo("reporte")}>Reportes técnicos</button>
            </div>
            <div className="ins-print-toggles">
              <label><input type="radio" name="lotePageSize" checked={pageSize === "Letter portrait"} onChange={() => setPageSize("Letter portrait")} /> Carta</label>
              <label><input type="radio" name="lotePageSize" checked={pageSize === "A4 portrait"} onChange={() => setPageSize("A4 portrait")} /> A4</label>
              {tipo === "reporte" ? <label><input type="checkbox" checked={conMapa} onChange={(event) => setConMapa(event.target.checked)} /> Mapa y GPS</label> : null}
            </div>
            <ul className="ins-lote-list" aria-label="Inspecciones del lote">
              {seleccion.map((item) => {
                const fallo = fallidas.some((f) => f.id === item.id);
                return (
                  <li key={item.id} className={fallo ? "is-error" : ""}>
                    <strong>{item.numero_inspeccion}</strong>
                    <span className="ins-mono">{item.clave_catastral}</span>
                    {fallo ? <em>No se pudo cargar</em> : <span className={`ins-badge is-sm ${estadoClass(item.estado)}`}>{estadoLabel(item.estado)}</span>}
                  </li>
                );
              })}
            </ul>
            {sinFinalizar ? <p className="ins-lote-aviso"><Icon name="warning" />{sinFinalizar === 1 ? "1 inspección aún no está finalizada" : `${sinFinalizar} inspecciones aún no están finalizadas`}: su reporte saldrá sin cierre.</p> : null}
            {!docs ? <p className="ins-muted">Cargando inspecciones…</p> : mapasPendientes ? <p className="ins-muted">Preparando mapas ({conPuntos.length - mapasPendientes} de {conPuntos.length})…</p> : null}
          </div>
          {docs?.length ? <div className="cl-print-pages ins-print-preview" dangerouslySetInnerHTML={{ __html: `${PRINT_STYLES}${bodyHtml}` }} /> : null}
        </div>
        <footer>
          <div className="cl-drawer-main-actions">
            <button type="button" className="cl-secondary" onClick={onClose}>Cerrar</button>
            <button type="button" className="cl-primary" onClick={imprimir} disabled={!listo || imprimiendo}>
              <Icon name="print" />
              {!docs ? "Cargando…" : mapasPendientes ? "Preparando mapas…" : `Imprimir ${docs.length} ${tipo === "orden" ? (docs.length === 1 ? "orden" : "órdenes") : (docs.length === 1 ? "reporte" : "reportes")}`}
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
}
