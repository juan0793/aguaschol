import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { diasDe, nombreDe, textoDias, tonoDe } from "./reclamosMesa";
import { DIAS_ATRASO, ESTADOS, documentos, fechaBreve, fechaCorta, fechaHora, guardarBorrador, leerBorrador, leerJson, textoError, textoLegible } from "./reclamosFormato";
import useDialogo from "./useDialogo";
import usePersonal from "./usePersonal";

const OPCIONES = { ENTREGADA: "mail", DIRECCION: "pin", NO_PROCEDIA: "close" };
const DEVOLVER = "DEVOLVER";
const json = (cuerpo) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });

// Un reclamo en tres pasos: qué reclamó, qué respondió el técnico y cómo se solucionó. Lo que
// falta se hace en su propio paso.
export default function ReclamoPasos({ desdeOficina, directo = false, reclamo, apiFetch, userId, permisos, soluciones, sacando, aviso, onAccion, onAvisar, onSacar, onCerrar }) {
  const [avisoAjeno] = useState(aviso?.key); // el aviso de otro reclamo no sale en esta ventana
  const [elegida, setElegida] = useState("");
  const [nota, setNota] = useState("");
  const [avisado, setAvisado] = useState(false);
  const [resolver, setResolver] = useState(directo);
  const [cambiando, setCambiando] = useState(false); // de técnico
  const [borrador, setBorrador] = useState(() => leerBorrador(userId, reclamo.id));
  const [escribiendo, setEscribiendo] = useState(() => !directo && Boolean(borrador));
  const [borrar, setBorrar] = useState(false);
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const [copiado, setCopiado] = useState(false);
  const [recordado, setRecordado] = useState(false);
  const dialogo = useDialogo(onCerrar, Boolean(ocupado));

  const cerrado = reclamo.estado === "CERRADO";
  const tecnico = reclamo.responsable;
  const dias = diasDe(reclamo);
  const ruta = `/entregas/reclamos/${reclamo.id}`;
  const quien = nombreDe(reclamo);
  const asignando = !directo && permisos.cerrar && !cerrado && !reclamo.respuesta && (!tecnico || cambiando);
  const decide = permisos.cerrar && !cerrado && (Boolean(reclamo.respuesta) || resolver);
  const personal = usePersonal(apiFetch, asignando);
  const historial = useHistorial(apiFetch, reclamo, recordado);

  const correr = async (tipo, trabajo) => {
    setOcupado(tipo); setError("");
    try { return (await trabajo()) || true; }
    catch (reason) { setError(textoError(reason, "Sin conexión: no se guardó. Inténtalo cuando vuelva la señal.")); return null; }
    finally { setOcupado(""); }
  };
  const asignar = (persona) => correr("asignar", async () => {
    await onAccion(`${ruta}/asignar`, json({ responsable_id: persona.id }), "No se pudo asignar.");
    setCambiando(false); setRecordado(false);
    onAvisar(`Asignado a ${persona.nombre_completo}.`, tecnico ? null : () => onAccion(`${ruta}/asignar`, json({ responsable_id: null }), "No se pudo deshacer."));
  });
  const recordar = () => correr("recordar", async () => {
    await onAccion("/entregas/reclamos/recordar", json({ ids: [reclamo.id] }), "No se pudo enviar el recordatorio.");
    setRecordado(true); onAvisar(`Recordatorio enviado a ${tecnico.nombre}.`);
  });
  const responder = (event) => {
    event.preventDefault();
    if (borrador.trim().length < 5) { setError("Escribe qué pasó con la entrega (mínimo 5 letras)."); return; }
    correr("responder", async () => {
      await onAccion(`${ruta}/respuesta`, json({ respuesta: borrador }), "No se pudo guardar la respuesta.");
      guardarBorrador(userId, reclamo.id, ""); setBorrador(""); setEscribiendo(false);
    });
  };
  const archivar = () => correr("archivar", async () => {
    await onAccion(`${ruta}/cerrar`, json({ solucion: elegida, nota, avisado }), "No se pudo archivar.");
    onCerrar(); onAvisar(`Reclamo de ${quien} archivado.`, () => onAccion(`${ruta}/reabrir`, json({ deshacer: true }), "No se pudo deshacer."));
  });
  const devolver = () => correr("devolver", async () => {
    await onAccion(`${ruta}/devolver`, json({ nota }), "No se pudo devolver.");
    onCerrar(); onAvisar(`Devuelto a ${tecnico.nombre}.`);
  });
  const reabrir = () => correr("reabrir", async () => {
    await onAccion(`${ruta}/reabrir`, json({}), "No se pudo reabrir.");
    setElegida(""); setNota(""); setAvisado(false); onAvisar(`Reclamo de ${quien} reabierto.`);
  });
  const avisar = () => correr("avisado", () => onAccion(`${ruta}/avisado`, json({}), "No se pudo guardar."));
  const eliminar = () => correr("borrar", async () => { await onAccion(ruta, { method: "DELETE" }, "No se pudo eliminar."); onCerrar(); onAvisar(`Reclamo #${reclamo.id} eliminado.`); });
  const escribir = (texto) => { setBorrador(texto); guardarBorrador(userId, reclamo.id, texto); };
  const copiar = () => navigator.clipboard?.writeText(reclamo.clave_catastral).then(() => { setCopiado(true); window.setTimeout(() => setCopiado(false), 1600); }).catch(() => {});

  const pideNota = elegida === DEVOLVER || soluciones.find((opcion) => opcion.codigo === elegida)?.pide_nota;
  const faltaNota = pideNota && nota.trim().length < 5;
  const opciones = [...soluciones, ...(!directo && reclamo.respuesta && tecnico ? [{ codigo: DEVOLVER, etiqueta: "Devolver al técnico" }] : [])];
  const tarde = !reclamo.respuesta && !cerrado && dias > DIAS_ATRASO;

  return createPortal(<dialog {...dialogo} className={`rc rcm-ventana rcm-pasos-ventana${desdeOficina ? " rcm-ficha-oficina" : ""}`} aria-labelledby="rcm-pasos-t">
    <header className="rcm-pasos-cabeza">
      {desdeOficina && <small>Reclamo #{reclamo.id} · Entrega</small>}
      <div><h2 id="rcm-pasos-t">{quien}</h2><span className={`rcm-estado is-${tonoDe(reclamo)}`}>{ESTADOS[reclamo.estado]?.label}</span>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} aria-label="Cerrar"><Icon name="close" /></button></div>
      <p>
        <span><Icon name="mail" />{reclamo.clave_catastral ? <button type="button" className="rcm-copiar" onClick={copiar} title="Copiar la clave">{reclamo.clave_catastral}<Icon name={copiado ? "check" : "copy"} /><span className="rc-sr" aria-live="polite">{copiado ? "Clave copiada" : ""}</span></button> : null}{reclamo.numero_abonado ? `${desdeOficina ? "Abonado" : "ab."} ${reclamo.numero_abonado}` : ""}</span>
        {reclamo.barrio_nombre ? <span><Icon name="pin" />{reclamo.barrio_nombre}</span> : null}
        {reclamo.veces > 1 ? <span className="is-rojo"><Icon name="history" />Ha reclamado {reclamo.veces} veces</span> : null}
      </p>
    </header>

    <ol className="rcm-pasos">
      <Paso icono="reclamos" tono="hecho" titulo={desdeOficina && reclamo.motivo_etiqueta === "Otro" ? "Detalle del reclamo" : reclamo.motivo_etiqueta} cuando={fechaBreve(reclamo.created_at)} largo={fechaHora(reclamo.created_at)}>
        {reclamo.detalle ? <p>{textoLegible(reclamo.detalle)}</p> : null}
        <small>{documentos(reclamo.cantidad, reclamo.tipo_documento)}. Lo registró {reclamo.created_by_nombre || "la oficina"}{!desdeOficina && `, reclamo #${reclamo.id}`}.</small>
      </Paso>

      {directo && !cerrado && !reclamo.respuesta ? null : <Paso icono="users" tono={reclamo.respuesta ? "hecho" : tarde ? "urge" : "falta"} largo={fechaHora(reclamo.respondido_en)}
        titulo={reclamo.respuesta ? `${reclamo.respondido_por_nombre || "El técnico"} respondió` : cerrado ? "Se archivó sin respuesta" : tecnico ? (desdeOficina ? `Asignado a ${tecnico.nombre}` : `${tecnico.nombre} no ha respondido`) : permisos.cerrar ? "¿A quién se lo asignas?" : "No tiene técnico"}
        cuando={reclamo.respuesta ? fechaBreve(reclamo.respondido_en) : cerrado ? "" : dias ? textoDias(dias) : "Hoy"}>
        {reclamo.respuesta && !escribiendo ? <p>{textoLegible(reclamo.respuesta)}</p> : null}
        {reclamo.devuelto ? <p className="rcm-devuelto">{reclamo.devuelto.por || "La oficina"} se lo devolvió el {fechaCorta(reclamo.devuelto.en)}: <strong>{textoLegible(reclamo.devuelto.nota)}</strong>{reclamo.devuelto.respuesta ? <> Antes había respondido: “{textoLegible(reclamo.devuelto.respuesta)}”</> : null}</p> : null}
        {tecnico && !cerrado ? <small>{reclamo.lote ? `Salió con el lote #${reclamo.lote.id} del ${fechaCorta(reclamo.lote.fecha)}${reclamo.lote.estado === "ABIERTO" ? ", todavía abierto" : ""}.` : reclamo.responsable_origen === "REPARTO" ? "Le toca por el reparto; el barrio no tenía lote en ese ciclo." : reclamo.responsable_origen === "OFICINA" ? "Se lo asignó la oficina." : ""}{reclamo.respuesta && reclamo.respondido_por_nombre !== tecnico.nombre ? ` Le tocaba a ${tecnico.nombre}.` : ""}</small> : null}
        {asignando ? <div className="rcm-acciones rcm-asignar">
          {personal.filter((persona) => persona.id !== tecnico?.id).map((persona) => <button type="button" key={persona.id} className="rc-boton" disabled={Boolean(ocupado)} onClick={() => asignar(persona)}>{persona.nombre_completo}</button>)}
          {!personal.length ? <small>Cargando técnicos…</small> : null}
        </div> : null}
        {!cerrado && !reclamo.respuesta && !escribiendo ? <div className="rcm-acciones">
          {permisos.cerrar && tecnico && !cambiando && tecnico.con_usuario !== false ? <button type="button" className={`rc-boton${desdeOficina || resolver ? "" : " is-primario"}`} disabled={Boolean(ocupado) || recordado} onClick={recordar}><Icon name={recordado ? "check" : "send"} />{recordado ? "Recordatorio enviado" : ocupado === "recordar" ? "Enviando…" : desdeOficina ? "Enviar recordatorio" : "Recordarle"}</button> : null}
          {!desdeOficina && permisos.cerrar && !resolver ? <button type="button" className="rc-boton" onClick={() => setResolver(true)}><Icon name="check" />Ya se solucionó</button> : null}
          {permisos.cerrar && tecnico ? <button type="button" className="rc-enlace" onClick={() => setCambiando(!cambiando)}>{cambiando ? "Dejar a quien lo tiene" : "Cambiar de técnico"}</button> : null}
          {permisos.responder ? <button type="button" className="rc-enlace" onClick={() => setEscribiendo(true)}>{desdeOficina ? "Responder" : "Escribir la respuesta"}</button> : null}
        </div> : null}
        {!cerrado && !reclamo.respuesta && tecnico?.con_usuario === false ? <small>No tiene usuario en la app: hay que avisarle de otra forma.</small> : null}
        {!directo && reclamo.respuesta && permisos.responder && !cerrado && !escribiendo ? <button type="button" className="rc-enlace" onClick={() => { setBorrador(reclamo.respuesta); setEscribiendo(true); }}>Corregir la respuesta</button> : null}
        {escribiendo && !cerrado ? <form className="rcm-escribir" onSubmit={responder}>
          <label htmlFor="rcm-respuesta">¿Qué pasó con la entrega?</label>
          <textarea id="rcm-respuesta" rows={3} maxLength={1000} autoFocus value={borrador} onChange={(event) => escribir(event.target.value)} />
          <div><button type="button" className="rc-boton" disabled={Boolean(ocupado)} onClick={() => { escribir(""); setEscribiendo(false); setError(""); }}>Cancelar</button><button type="submit" className="rc-boton is-primario" disabled={Boolean(ocupado)}>{ocupado === "responder" ? "Guardando…" : "Guardar respuesta"}</button></div>
        </form> : null}
      </Paso>}

      <Paso icono="check" tono={cerrado ? "listo" : "falta"} largo={fechaHora(reclamo.cerrado_en)} cuando={cerrado ? fechaBreve(reclamo.cerrado_en) : ""}
        titulo={cerrado ? reclamo.solucion?.etiqueta || "Archivado" : decide ? "¿Cómo se solucionó?" : "Solución pendiente"}>
        {cerrado ? <>
          {reclamo.nota_cierre ? <p>{textoLegible(reclamo.nota_cierre)}</p> : null}
          <small>Lo archivó {reclamo.cerrado_por_nombre || "la oficina"}{reclamo.avisado ? " y ya se le avisó al abonado" : reclamo.solucion ? ". Falta avisarle al abonado" : ""}.</small>
          {reclamo.solucion && !reclamo.avisado && permisos.cerrar ? <div className="rcm-acciones"><button type="button" className="rc-boton" disabled={Boolean(ocupado)} onClick={avisar}><Icon name="check" />Ya le avisé</button></div> : null}
        </> : null}
        {desdeOficina && permisos.cerrar && !cerrado && !decide && !escribiendo && (
          <button type="button" className="rc-boton is-primario rcm-dar-solucion" disabled={Boolean(ocupado)} onClick={() => setResolver(true)}>
            Dar solución
          </button>
        )}
        {decide ? <>
          <div className="rcm-opciones" role="group" aria-label="Solución">{opciones.map((opcion) => <button type="button" key={opcion.codigo} aria-pressed={elegida === opcion.codigo} onClick={() => { setElegida(opcion.codigo); setError(""); }}>
            <Icon name={OPCIONES[opcion.codigo] || "arrowLeft"} />{opcion.etiqueta}</button>)}</div>
          {elegida ? <>
            <label className="rcm-campo"><span>{elegida === DEVOLVER ? "¿Qué le falta hacer al técnico?" : pideNota ? "¿Por qué no procedía?" : "Nota (opcional)"}</span>
              <textarea rows={2} maxLength={500} value={nota} onChange={(event) => setNota(event.target.value)} /></label>
            <div className="rcm-decidir">
              {elegida === DEVOLVER ? <span /> : <label><input type="checkbox" checked={avisado} onChange={(event) => setAvisado(event.target.checked)} />Ya le avisé al abonado</label>}
              <button type="button" className="rc-boton is-primario" disabled={Boolean(ocupado) || faltaNota} onClick={elegida === DEVOLVER ? devolver : archivar}>{ocupado ? "Guardando…" : elegida === DEVOLVER ? "Devolver" : desdeOficina ? "Guardar solución y archivar" : "Archivar"}</button>
            </div>
          </> : null}
        </> : null}
      </Paso>
    </ol>

    {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    {historial.abierto ? <ol className="rcm-historial" aria-label="Historial">{historial.eventos.map((evento, n) => <li key={n}><time dateTime={evento.en}>{fechaHora(evento.en)}</time><span><strong>{evento.quien}</strong> {textoLegible(evento.texto)}</span></li>)}</ol> : null}
    {aviso && aviso.key !== avisoAjeno ? aviso : null}
    <footer className="rcm-pasos-pie">
      {borrar ? <span className="rcm-confirmar">¿Eliminarlo para siempre? <button type="button" className="rc-boton is-peligro" disabled={Boolean(ocupado)} onClick={eliminar}>Sí, eliminar</button><button type="button" className="rc-boton" onClick={() => setBorrar(false)}>No</button></span> : <>
        <button type="button" className="rc-boton" disabled={Boolean(sacando)} onClick={() => onSacar("imprimir")}><Icon name="print" />{sacando || "Imprimir ficha"}</button>
        <button type="button" className={desdeOficina ? "rc-boton" : "rc-icono-boton"} disabled={Boolean(sacando)} onClick={() => onSacar("pdf")} aria-label="Guardar la ficha en PDF" title="Guardar PDF"><Icon name="download" />{desdeOficina && "PDF"}</button>
        {cerrado && permisos.cerrar ? <button type="button" className="rc-boton" disabled={Boolean(ocupado)} onClick={reabrir}><Icon name="history" />Reabrir</button> : null}
        {permisos.cerrar ? <button type="button" className="rc-icono-boton is-plano" onClick={() => setBorrar(true)} aria-label={`Eliminar el reclamo #${reclamo.id}`} title="Eliminar"><Icon name="trash" /></button> : null}
        {historial.hayMas ? <button type="button" className="rc-enlace" aria-expanded={historial.abierto} onClick={historial.alternar}>{historial.abierto ? "Ocultar historial" : "Ver historial"}</button> : null}
      </>}
    </footer>
  </dialog>, document.body);
}

function Paso({ icono, tono, titulo, cuando, largo, children }) {
  return <li className={`is-${tono}`}>
    <span className="rcm-paso-icono" aria-hidden="true"><Icon name={icono} /></span>
    <div><h3>{titulo}{cuando ? <time title={largo || undefined}>{cuando}</time> : null}</h3>{children}</div>
  </li>;
}

// El historial solo se ofrece si pasó algo que no se ve en los tres pasos: un recordatorio,
// una devolución o una reapertura.
function useHistorial(apiFetch, reclamo, recordado) {
  const [eventos, setEventos] = useState([]);
  const [abierto, setAbierto] = useState(false);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  const { id, estado, avisado } = reclamo;
  const tecnico = reclamo.responsable?.id;
  useEffect(() => {
    let vigente = true;
    api.current(`/entregas/reclamos/${id}/historial`).then((respuesta) => leerJson(respuesta, "")).then((cuerpo) => { if (vigente) setEventos(cuerpo.eventos || []); }).catch(() => {});
    return () => { vigente = false; };
  }, [id, estado, avisado, tecnico, recordado]);
  return { eventos, abierto, hayMas: eventos.some((evento) => evento.extra), alternar: () => setAbierto(!abierto) };
}
