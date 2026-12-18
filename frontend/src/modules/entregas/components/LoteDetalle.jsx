import { useEffect, useState } from "react";
import { Trash2, Undo2, X, Printer, Search, CircleCheck, Clock3 } from "lucide-react";
import { createPortal } from "react-dom";
import "../styles/loteDetalle.css";
import AvisoTecnico from "./AvisoTecnico";
import LoteComentarios from "./LoteComentarios";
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

export default function LoteDetalle({ lote, usuarioId, permissions, motivos = [], plantillas = [], api, notify, onClose, onEdit, onCerrar, onChanged, onDeleted }) {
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
  const [buscar, setBuscar] = useState("");
  const [estado, setEstado] = useState("");
  const pendientes = sobrantes.filter((item) => item.estado === "PENDIENTE").length;
  const estados = [...new Set(sobrantes.map((item) => item.estado))];
  const normalizar = (valor) => valor.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const termino = normalizar(buscar.trim());
  const visibles = sobrantes.filter((item) => (!estado || item.estado === estado)
    && normalizar([item.numero_abonado, item.clave_catastral, item.abonado_nombre].join(" ")).includes(termino));
  const efectividad = !abierto && lote.total_asignadas > 0 ? 100 * lote.total_entregadas / lote.total_asignadas : null;
  const fechaCierre = lote.closed_at && new Date(lote.closed_at).toLocaleString("es-HN", {
    timeZone: "America/Tegucigalpa", day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit"
  });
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
    <header className="ent-lote-header">
      <div>
        <div className="ent-lote-identidad">Lote #{lote.id}
          <span className={abierto ? "en-ruta" : ""}>{abierto ? <Clock3 size={14} /> : <CircleCheck size={14} />}{estadoLoteLabel(lote.estado)}</span>
        </div>
        <h2>{lote.barrio_nombre || "Sin barrio"}</h2>
        <p><strong>{lote.responsable_nombre}</strong> · {tipoDocumentoLabel(lote.tipo_documento)} · {formatDate(lote.fecha)}</p>
      </div>
      <button type="button" className="cl-icon-button" aria-label="Cerrar detalle" onClick={onClose} disabled={saving}><X size={19} /></button>
    </header>
    <div className="cl-drawer-scroll ent-lote-cuerpo">
      <section className="ent-lote-resultado" aria-label="Resultado del reparto">
        <div className="ent-lote-total">
          <div><h3>{abierto ? "Documentos asignados" : "Documentos entregados"}</h3>
            <strong>{formatNumber(abierto ? lote.total_asignadas : lote.total_entregadas)}</strong>
            {!abierto && <span> de {formatNumber(lote.total_asignadas)}</span>}
          </div>
          {efectividad != null && <div><h3>Efectividad</h3><strong>{efectividad.toFixed(1)}%</strong></div>}
        </div>
        {efectividad != null && <progress value={efectividad} max="100" aria-label="Efectividad del lote" />}
        {abierto ? <p>Al terminar el recorrido, registra los documentos no entregados y cierra el lote.</p> :
          <div className="ent-lote-cierre">
            <strong>{formatNumber(lote.total_sobrantes)} sin entregar al cierre</strong>
            <span>Cerrado por <b>{lote.closed_by_nombre || `Usuario #${lote.closed_by || "—"}`}</b>{fechaCierre && ` · ${fechaCierre}`}</span>
          </div>}
      </section>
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
      {(lote.observacion_inicial || lote.observacion_responsable) && (
        <section className="ent-card ent-lote-notas"><h3>Observaciones</h3>
          {lote.observacion_inicial && <p><strong>Al asignar</strong> · {lote.observacion_inicial}</p>}
          {lote.observacion_responsable && <p><strong>Del responsable</strong> · {lote.observacion_responsable}</p>}
        </section>
      )}
      <LoteComentarios lote={lote} api={api} notify={notify} usuarioId={usuarioId} />
      {abierto && permissions.can_edit_lote ? <section className="ent-card"><label className="cl-field">Justificar cierre pendiente<textarea rows={3} value={nota} onChange={(event) => setNota(event.target.value)} placeholder="Explica por qué el recorrido sigue abierto" /></label><button type="button" className="cl-secondary" disabled={saving || !nota.trim()} onClick={guardarNota}>Guardar justificación</button></section> : null}
      {saldo && sobrantes.length ? <section className="ent-card ent-saldo-lote" aria-labelledby={`ent-saldo-${lote.id}`}>
        <div className="ent-card-head"><h3 id={`ent-saldo-${lote.id}`}>Saldo de las cuentas del listado</h3><small>Padrón vigente</small></div>
        <dl className="ent-saldo-cifras">
          <div><dt>Saldo total</dt><dd>{formatLempiras(saldo.total)}</dd></div>
          <div><dt>Capital</dt><dd>{formatLempiras(saldo.capital)}</dd></div>
          <div className="is-mora"><dt>Mora</dt><dd>{formatLempiras(saldo.mora)}</dd></div>
        </dl>
        <p>{formatNumber(saldo.con_saldo)} de {formatCount(saldo.cuentas, "cuenta")} con saldo{saldo.total_pendiente !== saldo.total && <> · Saldo de los pendientes <strong>{formatLempiras(saldo.total_pendiente)}</strong></>}{saldo.sin_padron ? ` · ${formatCount(saldo.sin_padron, "documento", "documentos")} sin registro en el padrón` : ""}</p>
      </section> : null}
      <section className="ent-card ent-lote-documentos">
        <div className="ent-card-head">
          <h3>Seguimiento de documentos</h3>
          <span aria-live="polite">{visibles.length === sobrantes.length ? sobrantes.length : `${visibles.length} de ${sobrantes.length}`}</span>
        </div>
        {sobrantes.length > 0 && <p>{formatCount(pendientes, "documento pendiente", "documentos pendientes")} de entrega</p>}
        {sobrantes.length > 0 && <div className="ent-lote-filtros">
          <label><Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Buscar por nombre, abonado o clave" placeholder="Nombre, abonado o clave" value={buscar} onChange={(e) => setBuscar(e.target.value)} />
          </label>
          {estados.length > 1 && <select aria-label="Estado del documento" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {estados.map((valor) => <option key={valor} value={valor}>{estadoDocumentoLabel(valor)}</option>)}
          </select>}
        </div>}
        {visibles.length ? <ul className="ent-detail-documents">{visibles.map((item) => <li key={item.id} className={item.saldo ? "has-saldo" : undefined}>
        <div className="ent-sobrante-datos"><strong>{item.abonado_nombre || "Sin nombre registrado"}</strong><span>{item.numero_abonado ? `Abonado ${item.numero_abonado}` : `Clave ${item.clave_catastral}`}</span><small>{motivos.find((opcion) => opcion.codigo === item.motivo)?.etiqueta || String(item.motivo || "").replaceAll("_", " ")} · {estadoDocumentoLabel(item.estado)}</small>{item.observacion ? <p>{item.observacion}</p> : null}</div>
        {item.saldo ? <div className="ent-sobrante-saldo">{item.saldo.encontrado ? <><strong>{formatLempiras(item.saldo.total)}</strong><small>Capital {formatLempiras(item.saldo.capital)}</small><small className={item.saldo.mora > 0 ? "is-mora" : undefined}>Mora {formatLempiras(item.saldo.mora)}</small></> : <small>Sin registro en el padrón</small>}</div> : null}
        {puedeAvisar && item.estado !== "CANCELADA" && avisando !== item.id ? <div className="ent-sobrante-acciones">{avisados.has(item.id) ? <small className="ent-aviso-hecho">Aviso enviado</small> : null}<button type="button" className="cl-quiet" onClick={() => setAvisando(item.id)}>Avisar al técnico</button></div> : null}
        {avisando === item.id ? <AvisoTecnico api={api} documento={{ id: item.id, responsable_nombre: lote.responsable_nombre }} plantillas={plantillas} notify={notify} onCancel={() => setAvisando(null)} onEnviado={() => { setAvisados((actual) => new Set(actual).add(item.id)); setAvisando(null); }} /> : null}
      </li>)}</ul> : <p>{sobrantes.length ? "Sin coincidencias. Revisa la búsqueda o el estado." : "No hay documentos para seguimiento."}</p>}</section>
    </div>
    <footer className="ent-drawer-footer ent-lote-pie">{sobrantes.length ? <button type="button" className="cl-secondary" onClick={imprimirSobrantes}><Printer size={16} /> Imprimir acta completa</button> : null}{permissions.can_edit_lote && (abierto || permissions.can_force_close) ? <button type="button" className="cl-secondary" onClick={() => onEdit(lote)}>Editar lote</button> : null}{abierto && permissions.can_close_own_lote ? <button type="button" className="cl-primary" onClick={() => onCerrar(lote)}>Cerrar lote</button> : null}</footer>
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
