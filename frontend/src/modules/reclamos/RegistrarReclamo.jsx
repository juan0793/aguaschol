import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { documentos, fechaCorta, leerJson, nombrePropio, origenTexto, plural, textoError } from "./reclamosFormato";
import useDialogo from "./useDialogo";
import usePersonal from "./usePersonal";

const MAX_CANTIDAD = 24;
const ESPERA_MS = 300;

// Un solo campo: se escribe la clave, el abonado o el nombre y debajo sale quién es, qué técnico
// le entrega y si ya reclamó. Desde ahí se registra el reclamo.
export default function RegistrarReclamo({ apiFetch, puedeRegistrar, motivos, onRegistrado, onVerReclamo }) {
  const [texto, setTexto] = useState("");
  const [resultado, setResultado] = useState(null);
  const [error, setError] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [elegido, setElegido] = useState(null); // { item, consulta, lugar }
  const caja = useRef(null);
  const campo = useRef(null);
  const turno = useRef(0);

  const pedir = async (consulta, tipo = "") => {
    const params = new URLSearchParams({ q: consulta });
    if (tipo) params.set("tipo", tipo);
    return leerJson(await apiFetch(`/entregas/reclamos/buscar?${params}`), "No se pudo buscar.");
  };
  const buscar = async (consulta) => {
    const mio = ++turno.current;
    setBuscando(true); setError("");
    try {
      const cuerpo = await pedir(consulta);
      if (mio === turno.current) { setResultado({ ...cuerpo, consulta }); setAbierto(true); }
    } catch (reason) {
      if (mio === turno.current) { setResultado(null); setError(textoError(reason, "Sin conexión: la consulta necesita señal.")); setAbierto(true); }
    } finally { if (mio === turno.current) setBuscando(false); }
  };
  const buscarYa = useRef(buscar);
  buscarYa.current = buscar;
  useEffect(() => {
    const consulta = texto.trim();
    if (consulta.length < 3) { turno.current += 1; setResultado(null); setError(""); setBuscando(false); return undefined; }
    const espera = window.setTimeout(() => buscarYa.current(consulta), ESPERA_MS);
    return () => window.clearTimeout(espera);
  }, [texto]);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (event) => { if (!caja.current?.contains(event.target)) setAbierto(false); };
    document.addEventListener("pointerdown", fuera, true);
    return () => document.removeEventListener("pointerdown", fuera, true);
  }, [abierto]);

  const limpiar = () => { setTexto(""); setAbierto(false); campo.current?.focus(); };
  const hallados = resultado?.coincidencias || [];
  return <div className="rcm-registrar" ref={caja} onKeyDown={(event) => { if (event.key === "Escape" && abierto) { event.stopPropagation(); setAbierto(false); campo.current?.focus(); } }}>
    <form role="search" onSubmit={(event) => { event.preventDefault(); if (texto.trim()) buscar(texto.trim()); }}>
      <label className="rc-sr" htmlFor="rcm-registrar">{puedeRegistrar ? "Registrar un reclamo: clave, abonado o nombre" : "Quién entrega: clave, abonado o nombre"}</label>
      <Icon name={puedeRegistrar ? "plus" : "search"} />
      <input id="rcm-registrar" ref={campo} value={texto} onChange={(event) => setTexto(event.target.value)} onFocus={() => { if (resultado || error) setAbierto(true); }}
        placeholder={puedeRegistrar ? "Registrar: clave, abonado o nombre" : "¿Quién entrega? Clave, abonado o nombre"} autoComplete="off" spellCheck="false" enterKeyHint="search" />
      {texto ? <button type="button" className="rcm-quitar" onClick={limpiar} aria-label="Borrar lo escrito"><Icon name="close" /></button> : null}
    </form>
    {abierto && (resultado || error) ? <div className={`rcm-hallados${buscando ? " is-vieja" : ""}`} role="region" aria-label="Resultados" aria-live="polite">
      {error ? <p className="rcm-hallados-nota is-rojo">{error}</p> : null}
      {resultado && !hallados.length ? <p className="rcm-hallados-nota"><strong>No aparece en el padrón.</strong> Revisa cómo está escrito; la clave lleva guiones, como 05-12-003-01.</p> : null}
      {hallados.length ? <ul>{hallados.map((item, lugar) => <Hallado key={`${item.clave_catastral}-${item.numero_abonado}`} item={item} puedeRegistrar={puedeRegistrar}
        onVer={() => { setAbierto(false); onVerReclamo(item.numero_abonado || item.clave_catastral); }} onRegistrar={() => { setAbierto(false); setElegido({ item, lugar, consulta: resultado.consulta }); }} />)}</ul> : null}
      {resultado?.total > hallados.length ? <p className="rcm-hallados-nota">Se ven {hallados.length} de {resultado.total}. Escribe algo más del nombre o el número.</p> : null}
    </div> : null}
    {elegido ? <Formulario {...elegido} apiFetch={apiFetch} pedir={pedir} motivos={motivos} onCerrar={() => setElegido(null)}
      onGuardado={(reclamo) => { setElegido(null); setTexto(""); onRegistrado(reclamo); }} /> : null}
  </div>;
}

function Hallado({ item, puedeRegistrar, onVer, onRegistrar }) {
  const { entrega } = item;
  const abiertos = item.reclamos_abiertos?.length || 0;
  const nombre = item.abonado_nombre ? nombrePropio(item.abonado_nombre) : item.sin_padron ? "Clave fuera del padrón" : "Sin nombre en el padrón";
  return <li>
    <div>
      <strong>{nombre}</strong>
      <span>{[item.clave_catastral, item.numero_abonado && `ab. ${item.numero_abonado}`, entrega.barrio_nombre || nombrePropio(item.barrio_colonia)].filter(Boolean).join(", ")}</span>
      <span title={origenTexto(entrega)}>{entrega.responsable ? <>{entrega.origen === "LOTE" ? "Entregó" : "Le toca a"} <b>{entrega.responsable.nombre}</b>{entrega.lote ? `, lote #${entrega.lote.id} del ${fechaCorta(entrega.lote.fecha)}` : ""}</> : "Nadie tiene este barrio en el reparto"}</span>
      {item.sobrante ? <span className="is-ocre">Quedó sin entregar en el lote #{item.sobrante.lote_id} del {fechaCorta(item.sobrante.fecha)}: {String(item.sobrante.motivo).toLowerCase()}.</span> : null}
      {entrega.origen === "LOTE" && entrega.reparto && entrega.reparto.id !== entrega.responsable?.id ? <span>En el reparto, el barrio es de {entrega.reparto.nombre}.</span> : null}
      {abiertos ? <span className="is-rojo">{abiertos === 1 ? "Ya tiene un reclamo abierto" : `Ya tiene ${abiertos} reclamos abiertos`} <button type="button" className="rc-enlace" onClick={onVer}>Ver</button></span> : null}
    </div>
    {puedeRegistrar ? <button type="button" className={`rc-boton${abiertos ? "" : " is-primario"}`} aria-label={`Registrar un reclamo de ${nombre}`} onClick={onRegistrar}>Registrar</button> : null}
  </li>;
}

function Formulario({ item: inicial, lugar, consulta, apiFetch, pedir, motivos, onCerrar, onGuardado }) {
  const id = useId();
  const [item, setItem] = useState(inicial);
  const [tipo, setTipo] = useState("FACTURA");
  const [cantidad, setCantidad] = useState(1);
  const [motivo, setMotivo] = useState("");
  const [detalle, setDetalle] = useState("");
  const [responsable, setResponsable] = useState(null); // null = el que sale del lote o del reparto
  const [cambiando, setCambiando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const primero = useRef(null);
  const dialogo = useDialogo(onCerrar, enviando);
  const personal = usePersonal(apiFetch, cambiando || !item.entrega.responsable);
  const sugerido = item.entrega.responsable;
  const elegido = responsable ?? (sugerido?.id ? String(sugerido.id) : "");
  useEffect(() => { primero.current?.focus(); }, []);

  // Las notas de cobro pueden haber salido en otro lote, con otro técnico.
  const turno = useRef(0);
  const cambiarTipo = async (valor) => {
    setTipo(valor); setError("");
    const mio = ++turno.current;
    try { const cuerpo = await pedir(consulta, valor); if (mio === turno.current && cuerpo.coincidencias[lugar]) setItem(cuerpo.coincidencias[lugar]); }
    catch (reason) { if (mio === turno.current) setError(textoError(reason, "Sin conexión: no se pudo ver quién entregó ese documento.")); }
  };
  const guardar = async (event) => {
    event.preventDefault();
    if (!motivo) { setError("Elige qué pasó."); primero.current?.focus(); return; }
    if (motivo === "OTRO" && detalle.trim().length < 5) { setError("Con «Otro», escribe lo que dijo el abonado."); return; }
    setEnviando(true); setError("");
    try {
      onGuardado(await leerJson(await apiFetch("/entregas/reclamos", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ clave_catastral: item.clave_catastral, numero_abonado: item.numero_abonado, tipo_documento: tipo, cantidad, motivo, detalle, responsable_id: elegido || null })
      }), "No se pudo registrar el reclamo."));
    } catch (reason) {
      setEnviando(false);
      setError(`${textoError(reason, "Sin conexión: no se sabe si quedó registrado.")} Lo escrito sigue aquí; mira la lista antes de volver a guardarlo.`);
    }
  };
  const quien = item.abonado_nombre ? nombrePropio(item.abonado_nombre) : "Sin nombre en el padrón";
  return createPortal(<dialog {...dialogo} className="rc rcm-ventana" aria-labelledby={`${id}-t`}>
    <form className="rcm-formulario" onSubmit={guardar}>
      <header><h2 id={`${id}-t`}>Registrar reclamo</h2><button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={enviando} aria-label="Cerrar"><Icon name="close" /></button></header>
      <p className="rcm-quien"><strong>{quien}</strong>, {[item.clave_catastral, item.numero_abonado && `ab. ${item.numero_abonado}`, item.entrega.barrio_nombre].filter(Boolean).join(", ")}</p>
      <fieldset><legend>¿Qué pasó?</legend>
        <div className="rcm-radios">{motivos.map((opcion, n) => <label key={opcion.codigo}><input ref={n ? undefined : primero} type="radio" name={`${id}-m`} checked={motivo === opcion.codigo} onChange={() => { setMotivo(opcion.codigo); setError(""); }} />{opcion.etiqueta}</label>)}</div>
      </fieldset>
      <label className="rcm-campo"><span>Lo que dijo el abonado{motivo && motivo !== "OTRO" ? " (opcional)" : ""}</span>
        <textarea rows={3} maxLength={1000} value={detalle} onChange={(event) => setDetalle(event.target.value)} /></label>
      <div className="rcm-documento">
        <div className="rcm-radios" role="radiogroup" aria-label="Documento">{[["FACTURA", "Factura"], ["NOTA_COBRO", "Nota de cobro"]].map(([valor, rotulo]) => <label key={valor}><input type="radio" name={`${id}-d`} checked={tipo === valor} onChange={() => cambiarTipo(valor)} />{rotulo}</label>)}</div>
        <div className="rcm-cuantas" role="group" aria-label="Cuántas">
          <button type="button" className="rc-icono-boton" disabled={cantidad <= 1} onClick={() => setCantidad(cantidad - 1)} aria-label="Una menos"><Icon name="minus" /></button>
          <output aria-live="polite">{documentos(cantidad, tipo)}</output>
          <button type="button" className="rc-icono-boton" disabled={cantidad >= MAX_CANTIDAD} onClick={() => setCantidad(cantidad + 1)} aria-label="Una más"><Icon name="plus" /></button>
        </div>
      </div>
      {cambiando || !sugerido ? <label className="rcm-campo"><span>Técnico que responde</span>
        <select value={elegido} onChange={(event) => setResponsable(event.target.value)}>
          {!sugerido ? <option value="">Dejarlo sin técnico por ahora</option> : null}
          {sugerido && !personal.some((persona) => persona.id === sugerido.id) ? <option value={String(sugerido.id)}>{sugerido.nombre}</option> : null}
          {personal.map((persona) => <option key={persona.id} value={String(persona.id)}>{persona.nombre_completo}{persona.id === sugerido?.id ? " (el que entregó)" : ""}</option>)}
        </select></label>
        : <p className="rcm-destino">Le llegará a <strong>{sugerido.nombre}</strong>, {item.entrega.origen === "LOTE" ? "que entregó en ese barrio" : "que tiene ese barrio en el reparto"}. <button type="button" className="rc-enlace" onClick={() => setCambiando(true)}>Cambiar</button></p>}
      {item.reclamos_abiertos?.length ? <p className="rcm-destino is-rojo">Ya tiene {plural(item.reclamos_abiertos.length, "reclamo abierto", "reclamos abiertos")}: este sería otro más.</p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
      <footer><button type="button" className="rc-boton" disabled={enviando} onClick={onCerrar}>Cancelar</button><button type="submit" className="rc-boton is-primario" disabled={enviando}>{enviando ? "Guardando…" : "Guardar reclamo"}</button></footer>
    </form>
  </dialog>, document.body);
}
