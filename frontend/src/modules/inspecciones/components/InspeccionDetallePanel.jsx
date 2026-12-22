import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import HoldButton from "../../../components/micro/HoldButton";
import InspeccionGpsPanel from "./InspeccionGpsPanel";
import InspeccionPrintPreview from "./InspeccionPrintPreview";
import CorregirOrtografia, { SPELLCHECK_PROPS } from "./CorregirOrtografia";
import PrintBadge from "./PrintBadge";
import SugerenciasTecnico from "./SugerenciasTecnico";
import { formatDate, formatDateTime } from "../utils/inspeccionesFormatters";
import { createInspectionAutosave } from "../utils/inspectionAutosave";
import LatticeLoader from "../../../components/micro/LatticeLoader";
import { nombrePropio, textoLegible } from "../../reclamos/reclamosFormato";
import "../styles/inspeccionDetalle.css";

const ESTADO_SIGUIENTE = { ASIGNADA: "EN_PROCESO", EN_PROCESO: "SEGUIMIENTO" };
const ESTADO_SIGUIENTE_LABEL = { ASIGNADA: "Iniciar inspección", EN_PROCESO: "Marcar seguimiento" };

function Recorrido({ estado }) {
  const lugar = estado === "FINALIZADA" ? 2 : estado === "ASIGNADA" ? 0 : 1;
  return (
    <ol className="insd-recorrido" aria-label="Estado de la inspección">
      {["Asignada", estado === "SEGUIMIENTO" ? "En seguimiento" : "En proceso", "Finalizada"].map((nombre, indice) => (
        <li key={nombre} aria-current={indice === lugar ? "step" : undefined}
          className={indice < lugar ? "is-hecho" : indice > lugar ? "" : `is-actual${lugar === 2 ? " is-final" : ""}`}>{nombre}</li>
      ))}
    </ol>
  );
}

// Un paso de la visita. El círculo se llena de verde al completarlo: de un vistazo se ve qué falta.
function Paso({ icon, titulo, nota, listo = false, volver = false, children }) {
  return (
    <section className={`insd-paso${listo ? " is-listo" : volver ? " is-volver" : ""}`}>
      <div className="insd-paso-titulo">
        <span className="insd-marca" aria-hidden="true"><Icon name={listo ? "check" : icon} /></span>
        <h3>{titulo}</h3>
        {nota ? <small>{nota}</small> : null}
      </div>
      {children}
    </section>
  );
}

// El texto y su pie (ortografía y guardado) en una sola caja.
function Escrito({ api, campo, caja, value, onChange, onApply, bloqueado, estado, ...resto }) {
  return (
    <div className={`insd-escrito${bloqueado ? " is-fijo" : ""}`}>
      <textarea ref={caja} className="insd-texto" {...SPELLCHECK_PROPS} {...resto} {...campo} disabled={bloqueado} onChange={(event) => onChange(event.target.value)} />
      {!bloqueado && String(value || "").trim() ? (
        <div className="insd-escrito-pie">
          <CorregirOrtografia api={api} value={value} onApply={onApply} />
          {estado ? <span role="status" className={estado === "Guardado" ? "is-listo" : ""}>{estado}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

// Lo que no hace falta para trabajar la visita queda en un renglón que se abre.
function Plegable({ icon, titulo, nota, children }) {
  return (
    <details className="insd-plegable">
      <summary><Icon name={icon} />{titulo}{nota ? <small>{nota}</small> : null}<Icon name="chevronDown" /></summary>
      <div>{children}</div>
    </details>
  );
}

export default function InspeccionDetallePanel({ api, session, id, tecnicosElegibles = [], notify, onClose, onChanged }) {
  const [inspeccion, setInspeccion] = useState(null);
  const [gpsPuntos, setGpsPuntos] = useState([]);
  const [historial, setHistorial] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [guardado, setGuardado] = useState(false);
  const [verObservaciones, setVerObservaciones] = useState(false);
  const [preguntar, setPreguntar] = useState(false); // al salir: ¿ya terminaste la visita?
  const [finalizing, setFinalizing] = useState(false);
  const [reabrirMotivo, setReabrirMotivo] = useState("");
  const [reabriendo, setReabriendo] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [printTipo, setPrintTipo] = useState(null);
  const [nuevoApoyoId, setNuevoApoyoId] = useState("");
  const [nuevoResponsableId, setNuevoResponsableId] = useState("");
  const [sugerencia, setSugerencia] = useState(null);
  const [seguimientoDetalle, setSeguimientoDetalle] = useState("");
  const [seguimientoFecha, setSeguimientoFecha] = useState("");
  const debounceRef = useRef(null);
  const inspeccionRef = useRef(null);
  const autosaveRef = useRef(null);
  const informacionRef = useRef(null);
  const observacionesRef = useRef(null);
  const cambioRef = useRef(false);

  if (!autosaveRef.current) {
    autosaveRef.current = createInspectionAutosave(async (patch, getPending) => {
      const current = inspeccionRef.current;
      const updated = await api.update(id, { ...patch, expected_updated_at: current?.updated_at });
      const visible = { ...updated, ...getPending() };
      inspeccionRef.current = visible;
      setInspeccion(visible);
      setGuardado(!Object.keys(getPending()).length);
      cambioRef.current = true; // la lista de atrás se recarga una vez, al cerrar
    });
  }

  const userId = session?.user?.id;
  const isAdmin = session?.user?.role === "admin";
  const readOnly = session?.user?.role === "gerente" || Boolean(session?.user?.preview);
  const participantes = inspeccion?.participantes || [];
  const responsable = participantes.find((item) => item.rol === "RESPONSABLE");
  const apoyos = participantes.filter((item) => item.rol === "APOYO");
  const isResponsable = responsable?.tecnico_id === userId;
  const isApoyo = apoyos.some((item) => item.tecnico_id === userId);
  const puedeGestionar = !readOnly && (isAdmin || isResponsable);
  const puedeFinalizar = !readOnly && (puedeGestionar || isApoyo);
  const finalizada = inspeccion?.estado === "FINALIZADA";
  const bloqueadaParaTecnico = readOnly || (finalizada && !isAdmin);
  const textoLibreBloqueado = bloqueadaParaTecnico || (!isAdmin && !isResponsable && !isApoyo);

  const seguimientoBloqueado = bloqueadaParaTecnico || !puedeGestionar;
  const hayHallazgo = Boolean(inspeccion?.informacion_encontrada?.trim());
  const estadoGuardado = saving ? "Guardando…" : guardado ? "Guardado" : "";

  const cargar = async () => {
    if (!inspeccionRef.current) setLoading(true);
    try {
      const [detail, puntos, bitacora] = await Promise.all([api.detail(id), api.gps(id), api.historial(id)]);
      const visible = { ...detail, ...autosaveRef.current.getPending() };
      inspeccionRef.current = visible;
      setInspeccion(visible);
      setGpsPuntos(puntos);
      setHistorial(bitacora);
      setSeguimientoDetalle(visible.seguimiento_detalle || "");
      setSeguimientoFecha(visible.seguimiento_fecha_sugerida || "");
    } catch (error) {
      notify(error.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    cargar();
    return () => clearTimeout(debounceRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const guardarCampo = (patch) => {
    if (!inspeccion) return;
    autosaveRef.current.enqueue(patch);
    const visible = { ...inspeccionRef.current, ...patch };
    inspeccionRef.current = visible;
    setInspeccion(visible);
    setGuardado(false);
    programarGuardado();
  };

  const programarGuardado = () => {
    clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      setSaving(true);
      autosaveRef.current.guardar()
        .then(() => { if (Object.keys(autosaveRef.current.getPending()).length) programarGuardado(); })
        .catch((error) => notify(`${error.message} El texto se conserva para reintentar.`))
        .finally(() => setSaving(false));
    }, 800);
  };

  const guardarPendiente = async () => {
    clearTimeout(debounceRef.current);
    setSaving(true);
    try {
      await autosaveRef.current.flush();
      return true;
    } catch (error) {
      notify(`${error.message} El texto se conserva para reintentar.`);
      return false;
    } finally {
      setSaving(false);
    }
  };

  const cambiarEstado = async (estado) => {
    try {
      const updated = await api.changeEstado(id, estado);
      setInspeccion(updated);
      cargar();
      onChanged();
    } catch (error) {
      notify(error.message);
    }
  };

  // Si el guardado automático falla (señal débil, otro técnico editó la misma
  // inspección), lo escrito viaja en la misma petición de finalizar: así el
  // técnico no queda atrapado en "En proceso".
  const finalizar = async () => {
    if (finalizing) return;
    setFinalizing(true);
    clearTimeout(debounceRef.current);
    try {
      await autosaveRef.current.flush();
    } catch {
      // Se reintenta abajo, dentro de finalizar.
    }
    try {
      const current = inspeccionRef.current;
      const pendiente = autosaveRef.current.getPending();
      const textos = {};
      if ("informacion_encontrada" in pendiente) textos.informacion_encontrada = pendiente.informacion_encontrada;
      if ("observaciones" in pendiente) textos.observaciones = pendiente.observaciones;
      const updated = await api.finalizar(id, {
        ...textos,
        requiere_seguimiento: current.requiere_seguimiento,
        seguimiento_detalle: seguimientoDetalle,
        seguimiento_fecha_sugerida: seguimientoFecha
      });
      autosaveRef.current.clear();
      inspeccionRef.current = updated;
      setInspeccion(updated);
      setPreguntar(false);
      cambioRef.current = false;
      cargar();
      onChanged();
      notify("Inspección finalizada.");
    } catch (error) {
      notify(error.message);
    } finally {
      setFinalizing(false);
    }
  };

  // Una inspección cerrada a medias vuelve a "En proceso" para que el técnico la complete.
  const reabrir = async () => {
    const motivo = reabrirMotivo.trim();
    if (!motivo || reabriendo) return;
    setReabriendo(true);
    try {
      const updated = await api.reabrir(id, motivo);
      inspeccionRef.current = updated;
      setInspeccion(updated);
      setReabrirMotivo("");
      cargar();
      onChanged();
      notify("Inspección reabierta. El técnico responsable ya puede completarla.");
    } catch (error) {
      notify(error.message);
    } finally {
      setReabriendo(false);
    }
  };

  const cerrar = async () => {
    // Escribir lo encontrado no la finaliza: varios salían creyendo que sí.
    if (puedeFinalizar && !isAdmin && !preguntar && ["ASIGNADA", "EN_PROCESO"].includes(inspeccion.estado) && inspeccion.informacion_encontrada?.trim()) {
      setPreguntar(true);
      return;
    }
    if (!(await guardarPendiente())) return;
    if (cambioRef.current) onChanged();
    onClose();
  };

  // La confirmación es el gesto sostenido del HoldButton, no un window.confirm.
  const eliminar = async () => {
    if (deleting || !(await guardarPendiente())) return;
    setDeleting(true);
    try {
      await api.remove(id);
      notify("Inspección eliminada.");
      onClose();
    } catch (error) {
      notify(error.message);
      setDeleting(false);
    }
  };

  const agregarApoyo = async () => {
    if (!nuevoApoyoId) return;
    try {
      await api.addTecnico(id, Number(nuevoApoyoId));
      setNuevoApoyoId("");
      cargar();
      notify("Técnico de apoyo agregado.");
    } catch (error) {
      notify(error.message);
    }
  };

  const quitarApoyo = async (tecnicoId) => {
    try {
      await api.removeTecnico(id, tecnicoId);
      cargar();
    } catch (error) {
      notify(error.message);
    }
  };

  const reasignar = async () => {
    if (!nuevoResponsableId) return;
    try {
      await api.reasignar(id, Number(nuevoResponsableId));
      setNuevoResponsableId("");
      cargar();
      onChanged();
      notify("Inspección reasignada.");
    } catch (error) {
      notify(error.message);
    }
  };

  // Para reasignar: tecnicos cercanos segun el reparto, sin el responsable actual.
  const claveInspeccion = inspeccion?.clave_catastral || "";
  const responsableActualId = responsable?.tecnico_id || null;
  useEffect(() => {
    setSugerencia(null);
    if (!isAdmin || finalizada || !claveInspeccion) return undefined;
    let vigente = true;
    api.sugerenciaTecnico(claveInspeccion, responsableActualId)
      .then((resultado) => { if (vigente) setSugerencia(resultado); })
      .catch(() => {});
    return () => { vigente = false; };
  }, [api, isAdmin, finalizada, claveInspeccion, responsableActualId]);

  const opcionesApoyo = useMemo(
    () => tecnicosElegibles.filter((tecnico) => !participantes.some((item) => item.tecnico_id === tecnico.id)),
    [tecnicosElegibles, participantes]
  );

  if (loading || !inspeccion) {
    return (
      <div className="cl-drawer-backdrop">
        <div className="insd"><div className="cl-module-loading"><LatticeLoader label="Cargando inspección…" showTimer /></div></div>
      </div>
    );
  }

  return (
    <div className="cl-drawer-backdrop" role="dialog" aria-modal="true" aria-label={`Inspección ${inspeccion.numero_inspeccion}`}>
      <div className="insd">
        <header className="insd-cabeza">
          <div className="insd-titulo">
            <span>{inspeccion.numero_inspeccion} · {formatDate(inspeccion.fecha_asignacion)}</span>
            <h2>{inspeccion.abonado_nombre_snapshot ? nombrePropio(inspeccion.abonado_nombre_snapshot) : "Inspección general"}</h2>
            <p>Clave <b>{inspeccion.clave_catastral || "sin asignar"}</b>{inspeccion.barrio_snapshot ? ` · ${inspeccion.barrio_snapshot}` : ""}</p>
            <button type="button" className="insd-cerrar" onClick={cerrar} disabled={finalizing || deleting} aria-label="Cerrar inspección"><Icon name="close" /></button>
          </div>
          <Recorrido estado={inspeccion.estado} />
        </header>

        <div className="insd-cuerpo">
          <section className="insd-encargo" aria-label="Qué hay que revisar">
            {isAdmin ? (
              <>
                <label className="insd-campo">Motivo
                  <input value={inspeccion.motivo || ""} onChange={(event) => guardarCampo({ motivo: event.target.value })} />
                </label>
                <div className="insd-campo"><span>Trabajo solicitado</span>
                  <Escrito api={api} aria-label="Trabajo solicitado" rows={2} campo={{ value: inspeccion.trabajo_solicitado || "" }} value={inspeccion.trabajo_solicitado}
                    onChange={(texto) => guardarCampo({ trabajo_solicitado: texto })} onApply={(texto) => guardarCampo({ trabajo_solicitado: texto })} />
                </div>
              </>
            ) : (
              <>
                <h3>{inspeccion.motivo || "Qué hay que revisar"}</h3>
                <p>{textoLegible(inspeccion.trabajo_solicitado)}</p>
              </>
            )}
          </section>

          <div className="insd-trabajo">
            {isAdmin && finalizada && !readOnly ? (
              <Paso icon="refresh" titulo="Reabrir inspección">
                <p>Vuelve a <strong>En proceso</strong> y el técnico recibe un aviso. Lo escrito se conserva.</p>
                <div className="ins-reabrir-motivos" role="group" aria-label="Motivos frecuentes">
                  {["Faltan hallazgos", "Falta punto GPS", "Se cerró por error"].map((texto) => (
                    <button key={texto} type="button" className={reabrirMotivo === texto ? "is-active" : ""} aria-pressed={reabrirMotivo === texto} onClick={() => setReabrirMotivo(texto)}>{texto}</button>
                  ))}
                </div>
                <div className="insd-fila">
                  <input value={reabrirMotivo} maxLength={300} placeholder="Motivo para reabrir" aria-label="Motivo para reabrir" onChange={(event) => setReabrirMotivo(event.target.value)} />
                  <button type="button" className="cl-secondary" onClick={reabrir} disabled={!reabrirMotivo.trim() || reabriendo}>{reabriendo ? "Reabriendo…" : "Reabrir"}</button>
                </div>
              </Paso>
            ) : null}

            <Paso icon="edit" titulo="Qué encontraste" listo={hayHallazgo}>
              <Escrito api={api} caja={informacionRef} aria-label="Qué encontraste" rows={4} campo={{ defaultValue: inspeccion.informacion_encontrada || "" }} value={inspeccion.informacion_encontrada}
                bloqueado={textoLibreBloqueado} estado={estadoGuardado}
                placeholder={textoLibreBloqueado ? "Sin hallazgos escritos." : "Escribe lo que viste en la visita"}
                onChange={(texto) => guardarCampo({ informacion_encontrada: texto })}
                onApply={(texto) => { informacionRef.current.value = texto; guardarCampo({ informacion_encontrada: texto }); }} />
              {verObservaciones || inspeccion.observaciones ? (
                <div className="insd-campo"><span>Observaciones</span>
                  <Escrito api={api} caja={observacionesRef} aria-label="Observaciones" rows={2} autoFocus={verObservaciones} campo={{ defaultValue: inspeccion.observaciones || "" }} value={inspeccion.observaciones}
                    bloqueado={textoLibreBloqueado}
                    onChange={(texto) => { setVerObservaciones(true); guardarCampo({ observaciones: texto }); }}
                    onApply={(texto) => { observacionesRef.current.value = texto; guardarCampo({ observaciones: texto }); }} />
                </div>
              ) : !textoLibreBloqueado ? (
                <button type="button" className="insd-agregar" onClick={() => setVerObservaciones(true)}><Icon name="plus" />Agregar observaciones</button>
              ) : null}
            </Paso>

            <Paso icon="map" titulo="Ubicación" nota={gpsPuntos.length ? "" : "Opcional"} listo={gpsPuntos.length > 0}>
              <InspeccionGpsPanel
                api={api}
                inspeccionId={id}
                puntos={gpsPuntos}
                readOnly={readOnly || finalizada || (!isAdmin && !isResponsable && !isApoyo)}
                onRegistered={cargar}
                notify={notify}
              />
            </Paso>

            <Paso icon="flag" titulo="¿Hay que volver?" volver={Boolean(inspeccion.requiere_seguimiento)}>
              <div className="insd-sino" role="group" aria-label="¿Hay que volver?">
                {[[false, "No"], [true, "Sí, dar seguimiento"]].map(([valor, texto]) => (
                  <button key={texto} type="button" disabled={seguimientoBloqueado} aria-pressed={Boolean(inspeccion.requiere_seguimiento) === valor}
                    onClick={() => Boolean(inspeccion.requiere_seguimiento) !== valor && guardarCampo({ requiere_seguimiento: valor })}>{texto}</button>
                ))}
              </div>
              {inspeccion.requiere_seguimiento ? (
                <div className="insd-volver">
                  <div className="insd-campo"><span>Qué falta por hacer</span>
                    <Escrito api={api} aria-label="Qué falta por hacer" rows={2} campo={{ value: seguimientoDetalle }} value={seguimientoDetalle} bloqueado={seguimientoBloqueado}
                      onChange={(texto) => { setSeguimientoDetalle(texto); guardarCampo({ seguimiento_detalle: texto }); }}
                      onApply={(texto) => { setSeguimientoDetalle(texto); guardarCampo({ seguimiento_detalle: texto }); }} />
                  </div>
                  <label className="insd-campo">Fecha para volver
                    <input type="date" disabled={seguimientoBloqueado} value={seguimientoFecha || ""} onChange={(event) => { setSeguimientoFecha(event.target.value); guardarCampo({ seguimiento_fecha_sugerida: event.target.value }); }} />
                  </label>
                </div>
              ) : null}
            </Paso>
          </div>

          <aside className="insd-lado" aria-label="Datos de la inspección">
            <dl>
              <div className="insd-dato"><dt>Responsable</dt><dd>{responsable?.tecnico_nombre ? nombrePropio(responsable.tecnico_nombre) : "Sin asignar"}</dd></div>
              {!puedeGestionar || finalizada ? <div className="insd-dato"><dt>Apoyo</dt><dd>{apoyos.map((item) => nombrePropio(item.tecnico_nombre)).join(", ") || "Sin apoyo"}</dd></div> : null}
            </dl>

            {isAdmin && !finalizada ? (
              <Plegable icon="userCreated" titulo="Reasignar">
                <SugerenciasTecnico sugerencia={sugerencia} selectedId={nuevoResponsableId} onSelect={(tecnicoId) => setNuevoResponsableId(String(tecnicoId))} />
                <select aria-label="Nuevo responsable" value={nuevoResponsableId} onChange={(event) => setNuevoResponsableId(event.target.value)}>
                  <option value="">Elige al nuevo responsable</option>
                  {tecnicosElegibles.filter((tecnico) => tecnico.id !== responsable?.tecnico_id).map((tecnico) => (
                    <option key={tecnico.id} value={tecnico.id}>{tecnico.full_name}</option>
                  ))}
                </select>
                <button type="button" className="cl-secondary" onClick={reasignar} disabled={!nuevoResponsableId}>Reasignar</button>
              </Plegable>
            ) : null}

            {puedeGestionar && !finalizada ? (
              <Plegable icon="users" titulo="Técnicos de apoyo" nota={apoyos.length || "Ninguno"}>
                {apoyos.length ? (
                  <ul className="insd-apoyos">
                    {apoyos.map((item) => (
                      <li key={item.id}>{nombrePropio(item.tecnico_nombre)}
                        <button type="button" className="insd-quitar" onClick={() => quitarApoyo(item.tecnico_id)} aria-label={`Quitar a ${item.tecnico_nombre} del apoyo`}>Quitar</button>
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="insd-fila">
                  <select aria-label="Técnico de apoyo" value={nuevoApoyoId} onChange={(event) => setNuevoApoyoId(event.target.value)}>
                    <option value="">Elige a quién agregar</option>
                    {opcionesApoyo.map((tecnico) => (
                      <option key={tecnico.id} value={tecnico.id}>{tecnico.full_name}</option>
                    ))}
                  </select>
                  <button type="button" className="cl-secondary" onClick={agregarApoyo} disabled={!nuevoApoyoId}>Agregar</button>
                </div>
              </Plegable>
            ) : null}

            {puedeGestionar && !finalizada ? (
              <Plegable icon="activity" titulo="Cambiar estado">
                {ESTADO_SIGUIENTE[inspeccion.estado] ? (
                  <button type="button" className="cl-secondary" onClick={() => cambiarEstado(ESTADO_SIGUIENTE[inspeccion.estado])}>{ESTADO_SIGUIENTE_LABEL[inspeccion.estado]}</button>
                ) : (
                  <button type="button" className="cl-secondary" onClick={() => cambiarEstado("EN_PROCESO")}>Retomar (en proceso)</button>
                )}
              </Plegable>
            ) : null}

            <Plegable icon="print" titulo="Imprimir">
              <div className="ins-print-badges">
                <PrintBadge etiqueta="Orden" estado={inspeccion.print_status?.ORDEN} />
                <PrintBadge etiqueta="Reporte" estado={inspeccion.print_status?.REPORTE} />
              </div>
              <button type="button" className="cl-secondary" disabled={readOnly} onClick={() => setPrintTipo("orden")}>Orden de inspección</button>
              <button type="button" className="cl-secondary" disabled={readOnly} onClick={() => setPrintTipo("reporte")}>Reporte de inspección</button>
            </Plegable>

            <Plegable icon="history" titulo="Historial" nota={historial.length || "Vacío"}>
              <ul className="cl-history">
                {!historial.length ? <li className="is-empty">Sin actividad registrada.</li> : historial.map((item, index) => (
                  <li key={index}><i /><div><strong>{item.resumen}</strong><span>{item.actor_name || "Sistema"} · {formatDateTime(item.created_at)}</span></div></li>
                ))}
              </ul>
            </Plegable>
          </aside>
        </div>

        {preguntar && !finalizada ? (
          <footer className="insd-pie is-pregunta" role="alertdialog" aria-label="¿Ya terminaste la visita?">
            <p><b>¿Ya terminaste la visita?</b>Lo que escribiste está a salvo, pero la inspección sigue En proceso.</p>
            <button type="button" className="cl-secondary" onClick={cerrar} disabled={finalizing}>Todavía no</button>
            <button type="button" className="cl-primary" autoFocus onClick={finalizar} disabled={finalizing}><Icon name="checkCircle" />{finalizing ? "Finalizando…" : "Sí, finalizar"}</button>
          </footer>
        ) : (
          <footer className={`insd-pie${puedeFinalizar && !isAdmin && !finalizada ? " is-tecnico" : ""}`}>
            {puedeFinalizar && !isAdmin && !finalizada ? <p>{hayHallazgo ? <>Cuando termines la visita, toca <strong>Finalizar</strong>.</> : "Falta escribir qué encontraste."}</p> : <p>{finalizada ? "Inspección finalizada." : ""}</p>}
            {isAdmin ? (
              <HoldButton
                icon={<Icon name="trash" />}
                size="md"
                doneLabel="Eliminando…"
                disabled={saving || finalizing || deleting}
                onHold={eliminar}
                onTap={() => notify(`Mantén presionado para eliminar la inspección ${inspeccion.numero_inspeccion}.`)}
              >
                {deleting ? "Eliminando…" : "Mantener para eliminar"}
              </HoldButton>
            ) : null}
            <button type="button" className="cl-secondary" onClick={cerrar} disabled={finalizing || deleting}>Cerrar</button>
            {puedeFinalizar && !finalizada ? (
              <button type="button" className="cl-primary" onClick={finalizar} disabled={finalizing || deleting}>
                <Icon name="checkCircle" />{finalizing ? "Finalizando…" : "Finalizar inspección"}
              </button>
            ) : null}
          </footer>
        )}
      </div>

      {printTipo ? (
        <InspeccionPrintPreview
          api={api}
          inspeccion={inspeccion}
          gpsPuntos={gpsPuntos}
          tipoInicial={printTipo}
          notify={notify}
          onClose={() => { setPrintTipo(null); cargar(); }}
        />
      ) : null}
    </div>
  );
}
