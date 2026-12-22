import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { ICONO } from "./serviciosDatos";
import { fechaCorta, leerJson, nombrePropio, plural, textoError } from "../reclamos/reclamosFormato";

const VACIO = { tipo: "", telefono: "", detalle: "", nombre: "", barrio: "" };

// Anotar mientras la persona habla: primero quién es, luego qué pasa. Al guardar dice cuántos
// van en ese barrio y queda listo para la siguiente llamada.
export default function AnotarServicio({ apiFetch, tipos, onGuardado, onCerrar }) {
  const dialogo = useRef(null);
  const buscador = useRef(null);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  const [texto, setTexto] = useState("");
  const [hallado, setHallado] = useState(null);
  const [errorBusqueda, setErrorBusqueda] = useState("");
  const [cuenta, setCuenta] = useState(null);
  const [sinCuenta, setSinCuenta] = useState(false);
  const [barrios, setBarrios] = useState(null);
  const [datos, setDatos] = useState(VACIO);
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [hecho, setHecho] = useState(null);
  const poner = (campo) => (event) => setDatos((actual) => ({ ...actual, [campo]: event.target.value }));

  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    buscador.current?.focus();
    return () => elemento.close();
  }, []);

  useEffect(() => {
    const limpio = texto.trim();
    setErrorBusqueda("");
    if (limpio.length < 3) { setHallado(null); return undefined; }
    let vigente = true;
    const espera = window.setTimeout(async () => {
      try {
        const cuerpo = await leerJson(await api.current(`/reclamos-servicio/buscar?${new URLSearchParams({ q: limpio })}`), "No se pudo buscar.");
        if (vigente) setHallado(cuerpo);
      } catch (reason) { if (vigente) { setHallado(null); setErrorBusqueda(textoError(reason, "Sin conexión: la búsqueda necesita señal.")); } }
    }, 280);
    return () => { vigente = false; window.clearTimeout(espera); };
  }, [texto]);

  const usarBarrio = async () => {
    setSinCuenta(true); setHecho(null); setErrorBusqueda("");
    if (barrios) return;
    try { setBarrios(await leerJson(await api.current("/reclamos-servicio/barrios"), "No se pudieron cargar los barrios.")); }
    catch (reason) { setError(textoError(reason)); }
  };
  const elegir = (item) => { setCuenta(item); setHecho(null); setError(""); };
  const otraVez = () => {
    setCuenta(null); setSinCuenta(false); setTexto(""); setHallado(null); setDatos(VACIO); setError("");
    window.requestAnimationFrame(() => buscador.current?.focus());
  };

  const guardar = async (event) => {
    event.preventDefault();
    if (!datos.tipo) { setError("Elige qué problema reporta."); return; }
    if (sinCuenta && !datos.barrio) { setError("Elige el barrio."); return; }
    setGuardando(true); setError("");
    try {
      const cuerpo = await leerJson(await apiFetch("/reclamos-servicio", {
        method: "POST",
        body: JSON.stringify({
          tipo: datos.tipo, telefono: datos.telefono, detalle: datos.detalle,
          ...(sinCuenta ? { barrio_codigo: datos.barrio, abonado_nombre: datos.nombre } : { clave_catastral: cuenta.clave_catastral, numero_abonado: cuenta.numero_abonado })
        })
      }), "No se pudo guardar el reclamo.");
      setHecho(cuerpo);
      otraVez();
      onGuardado(cuerpo);
    } catch (reason) {
      setError(textoError(reason, "Se cortó la conexión. Antes de guardar otra vez, revisa si ya aparece en la lista."));
    } finally { setGuardando(false); }
  };

  const abierto = cuenta?.abiertos.find((item) => item.tipo === datos.tipo);
  const conPersona = Boolean(cuenta || sinCuenta);

  return <dialog ref={dialogo} className="rc rc-rep sv-anotar" aria-labelledby="sv-anotar-titulo" onCancel={(event) => { event.preventDefault(); if (!guardando) onCerrar(); }}>
    <div className="rc-rep-hoja">
      <header>
        <h2 id="sv-anotar-titulo">Anotar reclamo de servicio</h2>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={guardando} aria-label="Cerrar"><Icon name="close" /></button>
      </header>

      {hecho ? <p className="sv-hecho" role="status"><Icon name="checkCircle" /><span>
        <strong>{hecho.repetido ? "Ya estaba anotado; se sumó esta llamada" : "Reclamo anotado"}</strong>
        {hecho.repetido ? ` Espera desde el ${fechaCorta(hecho.created_at)} y ha llamado ${hecho.llamadas} veces.` : ` ${hecho.tipo_etiqueta}: van ${hecho.van} sin resolver en ${hecho.barrio_nombre}.`}
      </span></p> : null}

      {!conPersona ? <div className="sv-quien">
        <label className="rc-label" htmlFor="sv-buscar">¿Quién reclama?</label>
        <div className="rc-buscar-campo">
          <Icon name="search" />
          <input id="sv-buscar" ref={buscador} value={texto} onChange={(event) => setTexto(event.target.value)} placeholder="Nombre, abonado o clave" autoComplete="off" spellCheck="false" />
          {texto ? <button type="button" className="rc-buscar-limpiar" onClick={() => { setTexto(""); buscador.current?.focus(); }} aria-label="Borrar búsqueda"><Icon name="close" /></button> : null}
        </div>
        <div aria-live="polite">
          {errorBusqueda ? <p className="rc-aviso is-error">{errorBusqueda}</p> : null}
          {hallado?.coincidencias.length ? <ul className="sv-hallados">{hallado.coincidencias.map((item) => <li key={`${item.clave_catastral}-${item.numero_abonado}`}>
            <button type="button" onClick={() => elegir(item)}>
              <strong>{nombrePropio(item.abonado_nombre) || "Sin nombre en el padrón"}</strong>
              <small>{[item.numero_abonado && `Abonado ${item.numero_abonado}`, item.clave_catastral, item.barrio_nombre].filter(Boolean).join(" · ")}</small>
              {item.abiertos.length ? <em>{plural(item.abiertos.length, "reclamo abierto", "reclamos abiertos")}</em> : null}
            </button>
          </li>)}</ul> : null}
          {hallado && hallado.total > hallado.coincidencias.length ? <p className="rc-nota">Hay {hallado.total}. Escribe algo más del nombre para acercarte.</p> : null}
          {hallado && !hallado.total ? <p className="rc-nota">Nadie con ese dato en el padrón.</p> : null}
        </div>
        <button type="button" className="rc-enlace" onClick={usarBarrio}>No tiene cuenta o no la sabe: anotar solo con el barrio</button>
      </div> : <form className="sv-datos" onSubmit={guardar}>
        <div className="sv-persona">
          {cuenta ? <p><strong>{nombrePropio(cuenta.abonado_nombre) || "Sin nombre en el padrón"}</strong><small>{[cuenta.numero_abonado && `Abonado ${cuenta.numero_abonado}`, cuenta.clave_catastral, cuenta.barrio_nombre].filter(Boolean).join(" · ")}</small></p>
            : <div className="sv-dos">
              <label><span className="rc-label">Barrio</span><select value={datos.barrio} onChange={poner("barrio")} autoFocus><option value="">{barrios ? "Elige el barrio" : "Cargando…"}</option>{(barrios || []).map((barrio) => <option key={barrio.codigo} value={barrio.codigo}>{barrio.nombre}</option>)}</select></label>
              <label><span className="rc-label">Nombre (opcional)</span><input value={datos.nombre} onChange={poner("nombre")} maxLength={180} autoComplete="off" /></label>
            </div>}
          <button type="button" className="rc-enlace" onClick={otraVez} disabled={guardando}>Cambiar</button>
        </div>

        <fieldset className="rc-campo"><legend>¿Qué pasa?</legend>
          <div className="rc-chips sv-problemas">{tipos.map((tipo) => <label key={tipo.codigo} data-tipo={tipo.codigo} className={datos.tipo === tipo.codigo ? "is-activo" : ""}>
            <input type="radio" name="sv-tipo" checked={datos.tipo === tipo.codigo} onChange={() => { setError(""); setDatos((actual) => ({ ...actual, tipo: tipo.codigo })); }} /><Icon name={ICONO[tipo.codigo]} />{tipo.etiqueta}
          </label>)}</div>
        </fieldset>
        {abierto ? <p className="sv-ya">Ya lo reclamó el {fechaCorta(abierto.created_at)} y sigue abierto. Al guardar se suma esta llamada, sin contarlo dos veces.</p> : null}

        <label><span className="rc-label">Detalle{datos.tipo === "OTRO" ? "" : " (opcional)"}</span><textarea value={datos.detalle} onChange={poner("detalle")} maxLength={1000} placeholder="Desde cuándo, en qué calle, una seña para llegar" /></label>
        <label className="sv-telefono"><span className="rc-label">Teléfono (opcional)</span><input value={datos.telefono} onChange={poner("telefono")} maxLength={40} inputMode="tel" autoComplete="off" /></label>

        {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
        <footer>
          <span />
          <button type="button" className="rc-boton" onClick={onCerrar} disabled={guardando}>Cancelar</button>
          <button type="submit" className="rc-boton is-primario" disabled={guardando}>{guardando ? "Guardando…" : abierto ? "Sumar la llamada" : "Guardar reclamo"}</button>
        </footer>
      </form>}
    </div>
  </dialog>;
}
