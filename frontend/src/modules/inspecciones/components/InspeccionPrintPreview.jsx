import { useEffect, useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import HojaEnPantalla from "../../impresion/HojaEnPantalla";
import { useSalida } from "../../impresion/useSalida";
import { printStatusLabel } from "../utils/inspeccionesFormatters";
import { polishInspectionText } from "../utils/inspectionPrintText";
import { hojaOrden, hojaReporte } from "../utils/inspeccionHojas";
import InspeccionPrintMapCapture from "./InspeccionPrintMapCapture";

export default function InspeccionPrintPreview({ api, inspeccion, gpsPuntos = [], tipoInicial = "orden", onClose, notify }) {
  const [tipo, setTipo] = useState(tipoInicial);
  const { salir, ocupado } = useSalida(notify);
  const [mostrarAbonados, setMostrarAbonados] = useState(true);
  const [mostrarGps, setMostrarGps] = useState(true);
  const [mapImage, setMapImage] = useState("");
  const [trabajo, setTrabajo] = useState(() => polishInspectionText(inspeccion.trabajo_solicitado));
  const [informacion, setInformacion] = useState(() => polishInspectionText(inspeccion.informacion_encontrada));
  const [observaciones, setObservaciones] = useState(() => polishInspectionText(inspeccion.observaciones));
  const [seguimiento, setSeguimiento] = useState(() => polishInspectionText(inspeccion.seguimiento_detalle));

  useEffect(() => {
    setTrabajo(polishInspectionText(inspeccion.trabajo_solicitado));
    setInformacion(polishInspectionText(inspeccion.informacion_encontrada));
    setObservaciones(polishInspectionText(inspeccion.observaciones));
    setSeguimiento(polishInspectionText(inspeccion.seguimiento_detalle));
  }, [inspeccion.id, inspeccion.informacion_encontrada, inspeccion.observaciones, inspeccion.seguimiento_detalle, inspeccion.trabajo_solicitado]);

  const printStatus = tipo === "orden" ? inspeccion.print_status?.ORDEN : inspeccion.print_status?.REPORTE;
  const hoja = useMemo(() => {
    const textos = { trabajo, informacion, observaciones, seguimiento };
    return tipo === "orden" ? hojaOrden(inspeccion, { textos, conAbonados: mostrarAbonados }) : hojaReporte(inspeccion, gpsPuntos, { textos, conMapa: mostrarGps, mapa: mapImage });
  }, [tipo, inspeccion, gpsPuntos, mostrarAbonados, mostrarGps, mapImage, trabajo, informacion, observaciones, seguimiento]);
  const mapPending = tipo === "reporte" && mostrarGps && gpsPuntos.length > 0 && !mapImage;

  useEffect(() => { api.printEvent(inspeccion.id, tipo, "PDF_GENERADO").catch(() => {}); }, [api, inspeccion.id, tipo]);

  const imprimir = async () => {
    const result = await salir("imprimir", () => hoja);
    if (!result?.printed) return;
    try { await api.printEvent(inspeccion.id, tipo, "IMPRESO"); notify("Impresión registrada."); }
    catch (error) { notify(error.message); }
  };

  return (
    <div className="cl-drawer-backdrop" role="dialog" aria-modal="true" aria-label="Impresión de inspección">
      <InspeccionPrintMapCapture points={gpsPuntos} onCapture={setMapImage} />
      <div className="cl-drawer ins-print-drawer">
        <header><div><span className="cl-kicker">{inspeccion.numero_inspeccion}</span><h2>Impresión de inspección</h2></div><button type="button" className="cl-icon-button" onClick={onClose} aria-label="Cerrar"><Icon name="logout" /></button></header>
        <div className="cl-drawer-scroll">
          <div className="ins-print-controls">
            <div className="cl-module-header nav ins-print-tabs"><button type="button" className={tipo === "orden" ? "is-active" : ""} onClick={() => setTipo("orden")}>Orden de inspección</button><button type="button" className={tipo === "reporte" ? "is-active" : ""} onClick={() => setTipo("reporte")}>Reporte técnico</button></div>
            <div className="ins-print-toggles">{tipo === "orden" ? <label><input type="checkbox" checked={mostrarAbonados} onChange={(event) => setMostrarAbonados(event.target.checked)} /> Mostrar abonados</label> : <label><input type="checkbox" checked={mostrarGps} onChange={(event) => setMostrarGps(event.target.checked)} /> Mostrar mapa y GPS</label>}</div>
            {tipo === "reporte" ? <details className="ins-print-editor"><summary>Revisar texto corregido para impresión</summary><p>La corrección es solo para este documento y no modifica el registro original.</p><label><span>Hallazgos del técnico</span><textarea rows="4" value={informacion} onChange={(event) => setInformacion(event.target.value)} /></label><label><span>Observaciones</span><textarea rows="2" value={observaciones} onChange={(event) => setObservaciones(event.target.value)} /></label>{inspeccion.requiere_seguimiento ? <label><span>Detalle del seguimiento</span><textarea rows="2" value={seguimiento} onChange={(event) => setSeguimiento(event.target.value)} /></label> : null}</details> : null}
            <p className={`cl-print-state ${printStatus?.impreso ? "is-printed" : ""}`}>{tipo === "orden" ? "Orden" : "Reporte"}: {printStatusLabel(printStatus)}{mapPending ? " · Preparando mapa…" : ""}</p>
          </div>
          <div className="ins-print-preview"><HojaEnPantalla doc={hoja} /></div>
        </div>
        <footer><div className="cl-drawer-main-actions"><button type="button" className="cl-secondary" onClick={onClose}>Cerrar</button><button type="button" className="cl-primary" onClick={imprimir} disabled={mapPending || Boolean(ocupado)}><Icon name="print" />{mapPending ? "Preparando mapa…" : printStatus?.impreso ? "Volver a imprimir" : "Imprimir o guardar PDF"}</button></div></footer>
      </div>
    </div>
  );
}
