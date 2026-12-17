import { useEffect, useState } from "react";
import { Trash2, Undo2 } from "lucide-react";
import { createPortal } from "react-dom";
import AvisoTecnico from "./AvisoTecnico";
import EntregasDrawer from "./EntregasDrawer";
import LoteSobrantesPrint from "../print/LoteSobrantesPrint";
import { estadoDocumentoLabel, estadoLoteLabel, formatCount, formatDate, formatLempiras, formatNumber, tipoDocumentoLabel } from "../utils/entregasFormatters";

const ACCIONES = {
  reabrir: {
    titulo: "Reabrir lote",
    aviso: "El lote vuelve a estado abierto y admite edición, altas de no entregadas y un cierre corregido. El informe semanal ya emitido no cambia.",
    etiqueta: "Motivo de la reapertura",
    confirmar: "Confirmar reapertura",
    ok: "Lote reabierto. Corrige los datos y vuelve a cerrarlo."
  },
  eliminar: {
    titulo: "Eliminar lote",
    aviso: "Se borra el lote junto con sus documentos no entregados, intentos y avisos. Esta acción es irreversible y queda registrada en la auditoría.",
    etiqueta: "Motivo del borrado",
    confirmar: "Eliminar definitivamente",
    ok: "Lote eliminado."
  }
};

export default function LoteDetalle({ lote, permissions, motivos = [], plantillas = [], api, notify, onClose, onEdit, onCerrar, onChanged, onDeleted }) {
  const [nota, setNota] = useState(lote.observacion_responsable || "");
  const [saving, setSaving] = useState(false);
  const [accion, setAccion] = useState("");
  const [motivo, setMotivo] = useState("");
  // Documento con el formulario de aviso abierto y los que ya recibieron uno aqui.
  const [avisando, setAvisando] = useState(null);
  const [avisados, setAvisados] = useState(() => new Set());
  // El acta se monta fuera de pantalla en cuanto el lote tiene sobrantes, para
  // que el logo ya este cargado cuando se dispare la impresion. `intento` solo
  // existe para volver a imprimir sin cambiar nada mas.
  const [impresion, setImpresion] = useState({ en: "", intento: 0 });
  const abierto = lote.estado === "ABIERTO";
  const sobrantes = lote.no_entregadas || [];
  const saldo = lote.saldo_sobrantes;
  const puedeAvisar = permissions.can_send_aviso && plantillas.length > 0;

  useEffect(() => {
    if (!impresion.intento) return undefined;
    const temporizador = setTimeout(() => window.print(), 60);
    return () => clearTimeout(temporizador);
  }, [impresion]);

  // La marca en <body> es la que saca la aplicacion del flujo al imprimir. Va
  // por eventos para que Ctrl+P con el cajon abierto se comporte igual que el
  // boton, y se limpia siempre al desmontar.
  useEffect(() => {
    if (!sobrantes.length) return undefined;
    const marcar = () => document.body.classList.add("ent-imprimiendo-acta");
    const limpiar = () => document.body.classList.remove("ent-imprimiendo-acta");
    window.addEventListener("beforeprint", marcar);
    window.addEventListener("afterprint", limpiar);
    return () => {
      window.removeEventListener("beforeprint", marcar);
      window.removeEventListener("afterprint", limpiar);
      limpiar();
    };
  }, [sobrantes.length]);

  const imprimirSobrantes = () => {
    // beforeprint no es universal; marcar aqui tambien es idempotente.
    document.body.classList.add("ent-imprimiendo-acta");
    setImpresion((actual) => ({ en: new Date().toISOString(), intento: actual.intento + 1 }));
  };
  const dialogo = ACCIONES[accion];
  const guardarNota = async () => {
    if (!nota.trim()) return;
    setSaving(true);
    try { await api.actualizarLote(lote.id, { observacion_responsable: nota }); onChanged(); notify("Justificación registrada. El lote continúa pendiente de cierre."); }
    catch (error) { notify(error.message); }
    finally { setSaving(false); }
  };
  const confirmarAccion = async () => {
    if (motivo.trim().length < 5) { notify("Escribe un motivo de al menos 5 caracteres."); return; }
    setSaving(true);
    try {
      if (accion === "eliminar") { await api.eliminarLote(lote.id, { motivo: motivo.trim(), estado_esperado: lote.estado }); notify(dialogo.ok); onDeleted(); return; }
      await api.reabrirLote(lote.id, { motivo: motivo.trim() });
      setAccion(""); setMotivo(""); onChanged(); notify(dialogo.ok);
    }
    catch (error) { notify(error.message); }
    finally { setSaving(false); }
  };
  const pedir = (siguiente) => { setAccion(siguiente); setMotivo(""); };
  return <><EntregasDrawer title={`Detalle del lote ${lote.id}`} onClose={onClose} busy={saving}>
    <header><div><span className="cl-kicker">Lote #{lote.id} · {estadoLoteLabel(lote.estado)}</span><h2>{lote.responsable_nombre}</h2><p>{formatDate(lote.fecha)} · {lote.barrio_nombre} · {tipoDocumentoLabel(lote.tipo_documento)}</p></div><button type="button" className="cl-icon-button" aria-label="Cerrar detalle" onClick={onClose} disabled={saving}>✕</button></header>
    <div className="cl-drawer-scroll">
      <dl className="ent-metrics"><div><dt>Asignadas</dt><dd>{formatNumber(lote.total_asignadas)}</dd></div><div><dt>Entregadas</dt><dd>{abierto ? "—" : formatNumber(lote.total_entregadas)}</dd></div><div><dt>No entregadas</dt><dd>{abierto ? "—" : formatNumber(lote.total_sobrantes)}</dd></div></dl>
      {dialogo ? (
        <section className={`ent-card ent-danger-zone${accion === "eliminar" ? " is-critical" : ""}`}>
          <h3>{dialogo.titulo} #{lote.id} · {lote.barrio_nombre}</h3>
          <p>{dialogo.aviso} {accion === "eliminar" && !abierto ? "El informe semanal ya emitido no cambia." : ""}</p>
          <label className="cl-field">{dialogo.etiqueta} (mínimo 5 caracteres)
            <textarea rows={2} autoFocus value={motivo} disabled={saving} onChange={(event) => setMotivo(event.target.value)}
              maxLength={255} placeholder={accion === "eliminar" ? "Ej. Lote duplicado con el #341" : "Explica la corrección"} />
          </label>
          <div className="ent-danger-actions">
            <button type="button" className="cl-quiet" disabled={saving} onClick={() => pedir("")}>Cancelar</button>
            <button type="button" className={accion === "eliminar" ? "cl-danger" : "cl-primary"} disabled={saving || motivo.trim().length < 5} onClick={confirmarAccion}>
              {saving ? "Procesando…" : dialogo.confirmar}
            </button>
          </div>
        </section>
      ) : permissions.can_delete_lote || (!abierto && permissions.can_reopen_lote) ? (
        <div className="ent-lote-admin">
          {!abierto && permissions.can_reopen_lote ? <button type="button" className="cl-secondary" disabled={saving} onClick={() => pedir("reabrir")}><Undo2 size={16} /> Reabrir lote</button> : null}
          {permissions.can_delete_lote ? <button type="button" className="cl-secondary ent-lote-borrar" disabled={saving} onClick={() => pedir("eliminar")}><Trash2 size={16} /> Eliminar lote</button> : null}
        </div>
      ) : null}
      {!abierto ? <p className="ent-close-receipt">Cerrado por <strong>{lote.closed_by_nombre || `Usuario #${lote.closed_by || "—"}`}</strong><br />{lote.closed_at ? new Date(lote.closed_at).toLocaleString("es-HN") : "Sin fecha de cierre registrada"}</p> : <p className="cl-alert">Este lote debe cerrarse al finalizar el recorrido. Una justificación no sustituye el cierre.</p>}
      <section className="ent-card"><h3>Observaciones</h3><p>{lote.observacion_inicial || "Sin observaciones iniciales."}</p><p>{lote.observacion_responsable || "Sin observaciones del responsable."}</p></section>
      {abierto && permissions.can_edit_lote ? <section className="ent-card"><label className="cl-field">Justificar cierre pendiente<textarea rows={3} value={nota} onChange={(event) => setNota(event.target.value)} placeholder="Explica por qué el recorrido sigue abierto" /></label><button type="button" className="cl-secondary" disabled={saving || !nota.trim()} onClick={guardarNota}>Guardar justificación</button></section> : null}
      {saldo && sobrantes.length ? <section className="ent-card ent-saldo-lote" aria-labelledby={`ent-saldo-${lote.id}`}>
        <div className="ent-card-head"><h3 id={`ent-saldo-${lote.id}`}>Saldo de lo no entregado</h3><small>Según el padrón vigente</small></div>
        <dl className="ent-saldo-cifras">
          <div><dt>Saldo total</dt><dd>{formatLempiras(saldo.total)}</dd></div>
          <div><dt>Capital</dt><dd>{formatLempiras(saldo.capital)}</dd></div>
          <div className="is-mora"><dt>Mora</dt><dd>{formatLempiras(saldo.mora)}</dd></div>
        </dl>
        <p>{formatNumber(saldo.con_saldo)} de {formatCount(saldo.cuentas, "cuenta")} con saldo · Pendiente de entregar: <strong>{formatLempiras(saldo.total_pendiente)}</strong>{saldo.sin_padron ? ` · ${formatCount(saldo.sin_padron, "documento", "documentos")} sin registro en el padrón` : ""}</p>
      </section> : null}
      <section className="ent-card"><div className="ent-card-head"><h3>Documentos no entregados ({sobrantes.length})</h3>{sobrantes.length ? <button type="button" className="cl-secondary" onClick={imprimirSobrantes}>Imprimir acta</button> : null}</div>{sobrantes.length ? <ul className="ent-detail-documents">{sobrantes.map((item) => <li key={item.id} className={item.saldo ? "has-saldo" : undefined}>
        <div className="ent-sobrante-datos"><strong>{item.numero_abonado || item.clave_catastral}</strong><span>{item.abonado_nombre || item.clave_catastral}</span><small>{motivos.find((opcion) => opcion.codigo === item.motivo)?.etiqueta || String(item.motivo || "").replaceAll("_", " ")} · {estadoDocumentoLabel(item.estado)}</small>{item.observacion ? <p>{item.observacion}</p> : null}</div>
        {item.saldo ? <div className="ent-sobrante-saldo">{item.saldo.encontrado ? <><strong>{formatLempiras(item.saldo.total)}</strong><small>Capital {formatLempiras(item.saldo.capital)}</small><small className={item.saldo.mora > 0 ? "is-mora" : undefined}>Mora {formatLempiras(item.saldo.mora)}</small></> : <small>Sin registro en el padrón</small>}</div> : null}
        {puedeAvisar && item.estado !== "CANCELADA" && avisando !== item.id ? <div className="ent-sobrante-acciones">{avisados.has(item.id) ? <small className="ent-aviso-hecho">Aviso enviado</small> : null}<button type="button" className="cl-quiet" onClick={() => setAvisando(item.id)}>Avisar al técnico</button></div> : null}
        {avisando === item.id ? <AvisoTecnico api={api} documento={{ id: item.id, responsable_nombre: lote.responsable_nombre }} plantillas={plantillas} notify={notify} onCancel={() => setAvisando(null)} onEnviado={() => { setAvisados((actual) => new Set(actual).add(item.id)); setAvisando(null); }} /> : null}
      </li>)}</ul> : <p>No se han registrado documentos sobrantes.</p>}</section>
    </div>
    <footer className="ent-drawer-footer">{sobrantes.length ? <button type="button" className="cl-secondary" onClick={imprimirSobrantes}>Imprimir sobrantes</button> : null}{permissions.can_edit_lote && (abierto || permissions.can_force_close) ? <button type="button" className="cl-secondary" onClick={() => onEdit(lote)}>Editar lote</button> : null}{abierto && permissions.can_close_own_lote ? <button type="button" className="cl-primary" onClick={() => onCerrar(lote)}>Cerrar lote</button> : null}</footer>
  </EntregasDrawer>
  {/* Hija directa de <body> a proposito. Al imprimir se oculta #root con
      display:none y el acta queda como unico contenido en el flujo: si se
      dejara dentro del arbol de la app, el alto de la pagina completa se
      seguiria paginando como hojas en blanco. */}
  {sobrantes.length
    ? createPortal(
        <div className="ent-acta-portal">
          <LoteSobrantesPrint lote={lote} motivos={motivos} generadoEn={impresion.en} />
        </div>,
        document.body
      )
    : null}
  </>;
}
