import { useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { anotarReclamo, buscarPersonas, personasGuardadas } from "./serviciosApi";
import { ICONO } from "./serviciosDatos";
import { fechaCorta, leerJson, nombrePropio, plural, textoError } from "../reclamos/reclamosFormato";

const VACIO = { tipos: [], telefono: "", detalle: "", nombre: "", barrio: "" };

// Anotar mientras la persona habla, siempre a la vista arriba de la lista: quién es, qué pasa (uno o varios problemas) y
// guardar. Al terminar dice cuántos van en ese barrio y queda listo para la siguiente llamada.
// En la prueba de perfil (`previa`) se puede recorrer todo, pero no guarda.
export default function AnotarServicio({ apiFetch, tipos, previa, showAlert, onAnotado, onGuardado }) {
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
  const [buscando, setBuscando] = useState(false);
  const [fallidos, setFallidos] = useState([]); // lo que no se guardó, para volver a intentarlo
  const alLlegar = useRef(false); // Enter antes de que lleguen los nombres
  const montado = useRef(true);
  useEffect(() => { montado.current = true; return () => { montado.current = false; }; }, []);
  const [hecho, setHecho] = useState(null);
  const poner = (campo) => (event) => setDatos((actual) => ({ ...actual, [campo]: event.target.value }));

  // En computadora se puede escribir de una vez; en el teléfono abriría el teclado sin pedirlo.
  useEffect(() => { if (window.matchMedia("(pointer: fine)").matches) buscador.current?.focus({ preventScroll: true }); }, []);

  // Lo anterior se queda, atenuado, hasta que llega lo nuevo: así la lista no parpadea.
  useEffect(() => {
    const limpio = texto.trim();
    setErrorBusqueda("");
    alLlegar.current = false;
    const numero = /\d/.test(limpio);
    if (!limpio || (!numero && limpio.replace(/\s/g, "").length < 3)) { setHallado(null); setBuscando(false); return undefined; }
    const guardado = personasGuardadas(limpio);
    if (guardado) { setHallado(guardado); setBuscando(false); return undefined; }
    const control = new AbortController();
    setBuscando(true);
    const espera = window.setTimeout(async () => {
      try {
        const cuerpo = await buscarPersonas(api.current, limpio, control.signal);
        if (control.signal.aborted) return;
        setHallado(cuerpo); setBuscando(false);
        if (alLlegar.current && cuerpo.coincidencias.length === 1) elegir(cuerpo.coincidencias[0]);
      } catch (reason) { if (!control.signal.aborted) { setHallado(null); setBuscando(false); setErrorBusqueda(textoError(reason, "Sin conexión: la búsqueda necesita señal.")); } }
    }, numero ? 90 : 160);
    return () => { control.abort(); window.clearTimeout(espera); };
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

  // El formulario queda libre de una vez para la siguiente llamada; el servidor confirma por
  // detrás. Si falla, el reclamo vuelve con lo escrito.
  const guardar = async (event) => {
    event.preventDefault();
    if (previa || !datos.tipos.length) return;
    if (sinCuenta && !datos.barrio) { setError("Elige el barrio."); return; }
    const envio = { id: Date.now(), datos, cuenta, sinCuenta };
    const persona = cuenta ? nombrePropio(cuenta.abonado_nombre) || cuenta.clave_catastral : datos.nombre || "Sin nombre";
    const barrio = cuenta || { barrio_codigo: datos.barrio, barrio_nombre: barrios?.find((item) => item.codigo === datos.barrio)?.nombre || "" };
    otraVez();
    setHecho({ id: envio.id, guardando: true, persona });
    if (barrio.barrio_codigo) datos.tipos.filter((tipo) => !yaAbierto(tipo)).forEach((tipo) => onAnotado({ barrio_codigo: barrio.barrio_codigo, barrio_nombre: barrio.barrio_nombre, tipo }));
    try {
      const cuerpo = await anotarReclamo(api.current, {
        tipos: datos.tipos, telefono: datos.telefono, detalle: datos.detalle,
        ...(sinCuenta ? { barrio_codigo: datos.barrio, abonado_nombre: datos.nombre } : { clave_catastral: cuenta.clave_catastral, numero_abonado: cuenta.numero_abonado })
      });
      setHecho((actual) => (actual?.id === envio.id ? { id: envio.id, reclamos: cuerpo.reclamos } : actual));
    } catch (reason) {
      const motivo = textoError(reason, "Se cortó la conexión. Revisa en la lista si ya aparece antes de guardarlo otra vez.");
      if (!montado.current) { showAlert?.(`No se guardó el reclamo de ${persona}. ${motivo}`, "error"); return; }
      setHecho((actual) => (actual?.id === envio.id ? null : actual));
      setFallidos((lista) => [...lista, { ...envio, persona, motivo }]);
    } finally { onGuardado(); }
  };
  const reintentar = (envio) => {
    setFallidos((lista) => lista.filter((item) => item.id !== envio.id));
    setHecho(null); setError(""); setDatos(envio.datos); setCuenta(envio.cuenta); setSinCuenta(envio.sinCuenta);
  };

  const yaAbierto = (tipo) => cuenta?.abiertos.find((item) => item.tipo === tipo);
  const abiertos = datos.tipos.map(yaAbierto).filter(Boolean);
  const marcar = (tipo) => { setError(""); setDatos((actual) => ({ ...actual, tipos: actual.tipos.includes(tipo) ? actual.tipos.filter((otro) => otro !== tipo) : [...actual.tipos, tipo] })); };
  const corto = (codigo) => tipos.find((tipo) => tipo.codigo === codigo)?.corto;
  const conPersona = Boolean(cuenta || sinCuenta);

  const unico = hallado?.coincidencias.length === 1 ? hallado.coincidencias[0] : null;

  return <section className="sv-anotar" aria-labelledby="sv-anotar-titulo" onKeyDown={(event) => { if (event.key === "Escape" && conPersona) otraVez(); }}>
    {fallidos.map((envio) => <p key={envio.id} className="rc-aviso is-error sv-fallido" role="alert"><span><strong>No se guardó el reclamo de {envio.persona}.</strong> {envio.motivo}</span><button type="button" className="rc-boton" onClick={() => reintentar(envio)}>Volver a intentarlo</button></p>)}
    {!conPersona ? <>
      <label className="sv-anotar-titulo" id="sv-anotar-titulo" htmlFor="sv-buscar">Anotar un reclamo: ¿quién llama?</label>
      <div className="sv-quien-linea">
        <div className="rc-buscar-campo">
          <Icon name="search" />
          <input id="sv-buscar" ref={buscador} value={texto} onChange={(event) => setTexto(event.target.value)} onKeyDown={(event) => { if (event.key !== "Enter") return; event.preventDefault(); if (buscando) alLlegar.current = true; else if (unico) elegir(unico); }} placeholder="Nombre, abonado o clave" autoComplete="off" spellCheck="false" />
          {texto ? <button type="button" className="rc-buscar-limpiar" onClick={() => { setTexto(""); buscador.current?.focus(); }} aria-label="Borrar búsqueda"><Icon name="close" /></button> : null}
        </div>
        <button type="button" className="rc-boton" onClick={usarBarrio}>Solo sé el barrio</button>
      </div>
      {previa ? <p className="sv-previa"><strong>Estás probando este perfil: puedes ver cómo se anota, pero no se guarda.</strong> Para anotar de verdad, termina la prueba y entra a Operación, Reclamos de servicio.</p> : null}
      {hecho ? <p className={`sv-hecho${hecho.guardando ? " is-guardando" : ""}`} role="status"><Icon name="checkCircle" />{hecho.guardando ? <span>Guardando el reclamo de {hecho.persona}…</span> : <span>
        <strong>{hecho.reclamos.every((item) => item.repetido) ? "Ya estaba anotado; se sumó esta llamada." : hecho.reclamos.length > 1 ? `Reclamo anotado con ${hecho.reclamos.length} problemas.` : "Reclamo anotado."}</strong>
        {hecho.reclamos.map((item) => <span key={item.id}>{item.tipo_etiqueta}: {item.repetido ? `espera desde el ${fechaCorta(item.created_at)} y ha llamado ${item.llamadas} veces.` : `${item.van === 1 ? "va" : "van"} ${item.van} sin resolver en ${item.barrio_nombre}.`}</span>)}
      </span>}</p> : null}
      <div aria-live="polite">
        {errorBusqueda ? <p className="rc-aviso is-error">{errorBusqueda}</p> : null}
        {hallado?.coincidencias.length ? <ul className={`sv-hallados${buscando ? " is-vieja" : ""}`}>{hallado.coincidencias.map((item) => <li key={`${item.clave_catastral}-${item.numero_abonado}`}>
          <button type="button" onClick={() => elegir(item)}>
            <strong>{nombrePropio(item.abonado_nombre) || "Sin nombre en el padrón"}</strong>
            <small>{[item.numero_abonado && `Abonado ${item.numero_abonado}`, item.clave_catastral, item.barrio_nombre].filter(Boolean).join(" · ")}</small>
            {item.abiertos.length ? <em>{plural(item.abiertos.length, "reclamo abierto", "reclamos abiertos")}</em> : null}
          </button>
        </li>)}</ul> : null}
        {!buscando && hallado && hallado.total > hallado.coincidencias.length ? <p className="rc-nota">Hay {hallado.total}. Escribe algo más del nombre para acercarte.</p> : null}
        {!buscando && hallado && !hallado.total ? <p className="rc-nota">Nadie con ese dato en el padrón. Revisa cómo está escrito o toca «Solo sé el barrio».</p> : null}
      </div>
    </> : <form className="sv-datos" onSubmit={guardar}>
      <div className="sv-persona">
        {cuenta ? <p><strong id="sv-anotar-titulo">{nombrePropio(cuenta.abonado_nombre) || "Sin nombre en el padrón"}</strong><small>{[cuenta.numero_abonado && `Abonado ${cuenta.numero_abonado}`, cuenta.clave_catastral, cuenta.barrio_nombre].filter(Boolean).join(" · ")}</small></p>
          : <div className="sv-dos">
            <label><span className="rc-label" id="sv-anotar-titulo">Barrio</span><select value={datos.barrio} onChange={poner("barrio")} autoFocus><option value="">{barrios ? "Elige el barrio" : "Cargando…"}</option>{(barrios || []).map((barrio) => <option key={barrio.codigo} value={barrio.codigo}>{barrio.nombre}</option>)}</select></label>
            <label><span className="rc-label">Nombre (opcional)</span><input value={datos.nombre} onChange={poner("nombre")} maxLength={180} autoComplete="off" /></label>
          </div>}
        <button type="button" className="rc-boton" onClick={otraVez}>Cancelar</button>
      </div>

      <fieldset><legend>¿Qué problema tiene?<small>Puedes marcar varios</small></legend>
        <div className="rc-chips sv-problemas">{tipos.map((tipo) => <label key={tipo.codigo} data-tipo={tipo.codigo} className={datos.tipos.includes(tipo.codigo) ? "is-activo" : ""}>
          <input type="checkbox" checked={datos.tipos.includes(tipo.codigo)} onChange={() => marcar(tipo.codigo)} /><Icon name={ICONO[tipo.codigo]} />{tipo.etiqueta}{datos.tipos.includes(tipo.codigo) ? <Icon name="checkCircle" className="sv-marca" /> : null}
        </label>)}</div>
      </fieldset>

      {datos.tipos.length ? <>
        {abiertos.length ? <p className="sv-ya">Ya reclamó {abiertos.map((item) => `${corto(item.tipo)} (${fechaCorta(item.created_at)})`).join(" y ")} y sigue sin resolver. Al guardar se suma esta llamada, sin contarlo dos veces.</p> : null}
        <div className="sv-cierre">
          <label><span className="rc-label">Detalle{datos.tipos.includes("OTRO") ? "" : " (opcional)"}</span><input value={datos.detalle} onChange={poner("detalle")} maxLength={1000} placeholder="Desde cuándo, en qué calle" autoComplete="off" /></label>
          <label><span className="rc-label">Teléfono (opcional)</span><input value={datos.telefono} onChange={poner("telefono")} maxLength={40} inputMode="tel" autoComplete="off" /></label>
          <button type="submit" className="rc-boton is-primario" disabled={previa}>{abiertos.length === datos.tipos.length ? "Sumar la llamada" : "Guardar reclamo"}</button>
        </div>
        {previa ? <p className="sv-previa"><strong>Aquí se guardaría.</strong> Estás probando el perfil, por eso el botón está apagado.</p> : null}
      </> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    </form>}
  </section>;
}
