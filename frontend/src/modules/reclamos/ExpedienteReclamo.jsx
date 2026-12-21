import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { diasDe, nombreDe, tecnicoDe, textoDias, tonoDe } from "./reclamosMesa";
import { ESTADOS, documentos, fechaCorta, fechaHora, guardarBorrador, leerBorrador, textoError, textoLegible } from "./reclamosFormato";

const primerNombre = (nombre = "") => String(nombre).trim().split(/\s+/)[0];

// Todo lo de un reclamo: qué dijo el abonado, su recorrido y lo que sigue. En pantallas
// anchas va al lado de la lista; en angostas se abre debajo de su renglón.
export default function ExpedienteReclamo({ reclamo, userId, permisos, elegido, sacando, onElegir, onSacar, onAccion, onSiguiente, onCerrarPanel }) {
  const [editando, setEditando] = useState(() => Boolean(leerBorrador(userId, reclamo.id)));
  const [texto, setTexto] = useState(() => leerBorrador(userId, reclamo.id) || reclamo.respuesta || "");
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const [confirmarBorrar, setConfirmarBorrar] = useState(false);
  const [copiado, setCopiado] = useState(false);
  const areaRef = useRef(null);
  const enfocar = useRef(false);

  useEffect(() => { if (editando && enfocar.current) { enfocar.current = false; areaRef.current?.focus(); } }, [editando]);
  useEffect(() => {
    if (!copiado) return undefined;
    const espera = window.setTimeout(() => setCopiado(false), 1600);
    return () => window.clearTimeout(espera);
  }, [copiado]);

  const dias = diasDe(reclamo);
  const cerrado = reclamo.estado === "CERRADO";
  const tecnico = reclamo.responsable?.nombre;

  const correr = async (tipo, ruta, opciones, mensaje) => {
    setOcupado(tipo); setError("");
    try { await onAccion(ruta, opciones, mensaje); return true; }
    catch (reason) { setError(textoError(reason, "Sin conexión: no se guardó. Inténtalo cuando vuelva la señal.")); return false; }
    finally { setOcupado(""); }
  };
  const responder = async (event) => {
    event.preventDefault();
    if (texto.trim().length < 5) { setError("Escribe qué pasó con la entrega (mínimo 5 caracteres)."); return; }
    const ok = await correr("responder", `/entregas/reclamos/${reclamo.id}/respuesta`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respuesta: texto })
    }, "No se pudo guardar la respuesta.");
    if (ok) { guardarBorrador(userId, reclamo.id, ""); setEditando(false); }
  };
  // Al archivar o eliminar se abre el siguiente de la lista: la bandeja se despacha de corrido.
  const despachar = async (tipo, ruta, metodo, mensaje) => { if (await correr(tipo, ruta, { method: metodo }, mensaje)) onSiguiente(); };
  const copiar = () => navigator.clipboard?.writeText(reclamo.clave_catastral).then(() => setCopiado(true)).catch(() => {});

  const pasos = [
    reclamo.lote ? { llave: "lote", en: reclamo.lote.fecha, titulo: `${tecnico || "El técnico"} salió con el lote #${reclamo.lote.id}`, cuando: fechaCorta(reclamo.lote.fecha), nota: reclamo.lote.estado === "ABIERTO" ? "El lote sigue abierto" : "" } : null,
    { llave: "alta", titulo: "El abonado reclamó", cuando: fechaHora(reclamo.created_at), nota: `Lo registró ${reclamo.created_by_nombre || "la oficina"}` },
    reclamo.respuesta
      ? { llave: "respuesta", tono: "azul", titulo: `${reclamo.respondido_por_nombre || "El técnico"} respondió`, cuando: fechaHora(reclamo.respondido_en), cita: textoLegible(reclamo.respuesta) }
      : cerrado ? null : { llave: "falta", tono: tonoDe(reclamo), falta: true, titulo: tecnico ? `Falta que ${primerNombre(tecnico)} responda` : "Falta la respuesta: no tiene técnico", cuando: dias ? `Lleva ${textoDias(dias)}` : "Entró hoy" },
    cerrado ? { llave: "cierre", tono: "verde", titulo: reclamo.respuesta ? "Archivado" : "Archivado sin respuesta", cuando: fechaHora(reclamo.cerrado_en), nota: `Lo archivó ${reclamo.cerrado_por_nombre || "la oficina"}` }
      : reclamo.respuesta ? { llave: "archivar", falta: true, titulo: "Falta archivarlo", cuando: "Si la respuesta resuelve el reclamo" } : null
  ].filter(Boolean);

  const archivar = permisos.cerrar && !cerrado ? <button type="button" className={`rc-boton${reclamo.respuesta ? " is-primario" : ""}`} disabled={Boolean(ocupado)}
    onClick={() => despachar("cerrar", `/entregas/reclamos/${reclamo.id}/cerrar`, "POST", "No se pudo archivar el reclamo.")}>
    <Icon name="archive" />{ocupado === "cerrar" ? "Archivando…" : "Archivar"}
  </button> : null;

  return <article className="rc-exp" aria-label={`Reclamo #${reclamo.id}`}>
    <header className="rc-exp-head">
      <p><span className={`rc-estado is-${tonoDe(reclamo)}`}>{ESTADOS[reclamo.estado]?.label}</span><span>Reclamo #{reclamo.id}</span></p>
      <button type="button" className="rc-icono-boton is-plano" onClick={onCerrarPanel} aria-label="Cerrar el expediente" title="Cerrar (Esc)"><Icon name="close" /></button>
    </header>

    <div className="rc-exp-cuerpo">
      <h2>{nombreDe(reclamo)}</h2>
      <dl className="rc-exp-datos">
        {reclamo.clave_catastral ? <div><dt>Clave</dt><dd><button type="button" className="rc-copiar" onClick={copiar} title="Copiar la clave">{reclamo.clave_catastral}<Icon name={copiado ? "checkCircle" : "copy"} /><span className="rc-sr" aria-live="polite">{copiado ? "Clave copiada" : ""}</span></button></dd></div> : null}
        {reclamo.numero_abonado ? <div><dt>Abonado</dt><dd>{reclamo.numero_abonado}</dd></div> : null}
        {reclamo.barrio_nombre ? <div className="is-ancho"><dt>Barrio</dt><dd>{reclamo.barrio_nombre}</dd></div> : null}
      </dl>

      <div className="rc-exp-queja">
        <p><strong>{reclamo.motivo_etiqueta}</strong> · {documentos(reclamo.cantidad, reclamo.tipo_documento)}</p>
        {reclamo.detalle ? <blockquote>{textoLegible(reclamo.detalle)}</blockquote> : null}
      </div>

      <h3>Recorrido</h3>
      <ol className="rc-pasos">
        {pasos.map((paso) => <li key={paso.llave} className={`${paso.falta ? "is-falta" : ""} is-${paso.tono || "gris"}`}>
          <strong>{paso.titulo}</strong>
          <span>{[paso.cuando, paso.nota].filter(Boolean).join(" · ")}</span>
          {paso.cita ? <p>{paso.cita}</p> : null}
        </li>)}
      </ol>
      {!reclamo.lote ? <p className="rc-nota">{reclamo.responsable_origen === "OFICINA" ? `La oficina se lo asignó a ${tecnicoDe(reclamo)}.` : tecnico ? `Le toca a ${tecnico} por el reparto; el barrio no tenía lote en ese ciclo.` : "Nadie tiene este barrio en el reparto."}</p> : null}

      {editando ? <form className="rc-responder" onSubmit={responder}>
        <label htmlFor={`rc-resp-${reclamo.id}`}>¿Qué pasó con {reclamo.cantidad === 1 ? "esta entrega" : "estas entregas"}?</label>
        <textarea id={`rc-resp-${reclamo.id}`} ref={areaRef} rows={4} maxLength={1000} value={texto}
          onChange={(event) => { setTexto(event.target.value); guardarBorrador(userId, reclamo.id, event.target.value); }}
          placeholder="Ej.: La dejé el 3 de octubre con la vecina de la casa 12." />
        {error ? <p className="rc-aviso is-error" role="alert">{error} Lo escrito sigue aquí.</p> : null}
        <div className="rc-form-acciones">
          <button type="button" className="rc-boton" onClick={() => { guardarBorrador(userId, reclamo.id, ""); setTexto(reclamo.respuesta || ""); setEditando(false); setError(""); }} disabled={ocupado === "responder"}>Cancelar</button>
          <button type="submit" className="rc-boton is-primario" disabled={ocupado === "responder"}>{ocupado === "responder" ? "Guardando…" : "Guardar respuesta"}</button>
        </div>
      </form> : null}
      {!editando && error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    </div>

    {!editando ? <footer className="rc-exp-pie">
      <div className="rc-exp-principal">
        {permisos.responder && !cerrado ? <button type="button" className={`rc-boton${reclamo.respuesta ? "" : " is-primario"}`} onClick={() => { enfocar.current = true; setEditando(true); setError(""); }}>
          <Icon name={reclamo.respuesta ? "edit" : "send"} />{reclamo.respuesta ? "Cambiar respuesta" : "Responder"}
        </button> : null}
        {archivar}
        {permisos.cerrar && cerrado ? <button type="button" className="rc-boton" disabled={Boolean(ocupado)} onClick={() => despachar("reabrir", `/entregas/reclamos/${reclamo.id}/reabrir`, "POST", "No se pudo sacar del archivo.")}>
          <Icon name="history" />{ocupado === "reabrir" ? "Sacando…" : "Sacar del archivo"}
        </button> : null}
      </div>
      <div className="rc-exp-otras">
        {confirmarBorrar ? <span className="rc-confirmar">¿Eliminarlo para siempre?
          <button type="button" className="rc-boton is-peligro" disabled={Boolean(ocupado)} onClick={() => despachar("borrar", `/entregas/reclamos/${reclamo.id}`, "DELETE", "No se pudo eliminar el reclamo.")}>Sí, eliminar</button>
          <button type="button" className="rc-enlace" onClick={() => setConfirmarBorrar(false)}>No</button>
        </span> : <>
          <button type="button" disabled={Boolean(sacando)} onClick={() => onSacar("imprimir")}><Icon name="print" />Imprimir ficha</button>
          <button type="button" disabled={Boolean(sacando)} onClick={() => onSacar("pdf")}><Icon name="download" />PDF</button>
          <button type="button" aria-pressed={elegido} onClick={onElegir}><Icon name={elegido ? "checkCircle" : "plus"} />{elegido ? "En el reporte" : "Al reporte"}</button>
          {permisos.cerrar ? <button type="button" className="is-borrar" onClick={() => setConfirmarBorrar(true)} aria-label={`Eliminar el reclamo #${reclamo.id}`} title="Eliminar"><Icon name="trash" /></button> : null}
        </>}
      </div>
    </footer> : null}
  </article>;
}
