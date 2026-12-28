import { useEffect, useImperativeHandle, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { fechaCorta, leerJson, nombrePropio, textoError } from "../reclamos/reclamosFormato";
import useDialogo from "../reclamos/useDialogo";
import { anotarReclamo, buscarPersonas, personasGuardadas } from "./serviciosApi";
import { ICONO, textoAnotado } from "./serviciosDatos";

const VACIO = { tipos: [], telefono: "", detalle: "", nombre: "", barrio: "" };
const nombreDeCuenta = (cuenta) => nombrePropio(cuenta.abonado_nombre) || "Sin nombre en el padrón";
const numerosDeCuenta = (cuenta) => [cuenta.clave_catastral, cuenta.numero_abonado && `ab. ${cuenta.numero_abonado}`, cuenta.barrio_nombre].filter(Boolean).join(", ");

// Un solo campo para quien llama: clave, abonado o nombre. Debajo sale quién es y si ya reclamó;
// al elegirlo se abre la ventana con los problemas. Si no se sabe quién es, basta el barrio.
// `mando.abrir(envio)` vuelve a abrir la ventana con lo que no se pudo guardar.
export default function AnotarServicio({ apiFetch, tipos, previa, mando, onAnotado, onAvisar, onFallo, onGuardado }) {
  const caja = useRef(null);
  const campo = useRef(null);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  const [texto, setTexto] = useState("");
  const [hallado, setHallado] = useState(null);
  const [error, setError] = useState("");
  const [buscando, setBuscando] = useState(false);
  const [abierto, setAbierto] = useState(false);
  const [envio, setEnvio] = useState(null); // { cuenta, datos } de la ventana; sin cuenta, solo el barrio
  const alLlegar = useRef(false); // Enter antes de que lleguen los nombres
  useImperativeHandle(mando, () => ({ abrir: setEnvio }), []);

  // En computadora se puede escribir de una vez; en el teléfono abriría el teclado sin pedirlo.
  const enfocar = () => { if (window.matchMedia("(pointer: fine)").matches) campo.current?.focus({ preventScroll: true }); };
  useEffect(enfocar, []);

  const elegir = (cuenta) => { setAbierto(false); setEnvio({ cuenta, datos: VACIO }); };
  // Lo anterior se queda, atenuado, hasta que llega lo nuevo: así la lista no parpadea.
  useEffect(() => {
    const limpio = texto.trim();
    setError("");
    alLlegar.current = false;
    const numero = /\d/.test(limpio);
    if (!limpio || (!numero && limpio.replace(/\s/g, "").length < 3)) { setHallado(null); setBuscando(false); return undefined; }
    setAbierto(true);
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
      } catch (reason) { if (!control.signal.aborted) { setHallado(null); setBuscando(false); setError(textoError(reason, "Sin conexión: la búsqueda necesita señal.")); } }
    }, numero ? 90 : 160);
    return () => { control.abort(); window.clearTimeout(espera); };
  }, [texto]);
  useEffect(() => {
    if (!abierto) return undefined;
    const fuera = (event) => { if (!caja.current?.contains(event.target)) setAbierto(false); };
    document.addEventListener("pointerdown", fuera, true);
    return () => document.removeEventListener("pointerdown", fuera, true);
  }, [abierto]);

  // La ventana se cierra de una vez para la siguiente llamada; el servidor confirma por detrás.
  // Si falla, el reclamo vuelve con lo escrito.
  const guardar = async ({ cuenta, datos, barrio }) => {
    const persona = cuenta ? nombreDeCuenta(cuenta) : datos.nombre.trim() || "Sin nombre";
    setEnvio(null); setTexto(""); setHallado(null);
    window.setTimeout(enfocar, 0); // ya cerrada la ventana, que devuelve el foco a su botón
    onAvisar(`Guardando el reclamo de ${persona}…`);
    const lugar = cuenta || barrio;
    if (lugar.barrio_codigo) datos.tipos.filter((tipo) => !cuenta?.abiertos.some((item) => item.tipo === tipo)).forEach((tipo) => onAnotado({ barrio_codigo: lugar.barrio_codigo, barrio_nombre: lugar.barrio_nombre, tipo }));
    try {
      const cuerpo = await anotarReclamo(api.current, {
        tipos: datos.tipos, telefono: datos.telefono, detalle: datos.detalle,
        ...(cuenta ? { clave_catastral: cuenta.clave_catastral, numero_abonado: cuenta.numero_abonado } : { barrio_codigo: datos.barrio, abonado_nombre: datos.nombre })
      });
      onAvisar(textoAnotado(cuerpo.reclamos));
    } catch (reason) {
      onFallo({ id: Date.now(), cuenta, datos, persona, motivo: textoError(reason, "Se cortó la conexión. Revisa en la lista si ya aparece antes de guardarlo otra vez.") });
    } finally { onGuardado(); }
  };

  const hallados = hallado?.coincidencias || [];
  const limpiar = () => { setTexto(""); setAbierto(false); campo.current?.focus(); };
  return <div className="sv-registro">
    <div className="rcm-registrar" ref={caja} onKeyDown={(event) => { if (event.key === "Escape" && abierto) { event.stopPropagation(); setAbierto(false); campo.current?.focus(); } }}>
      <form role="search" onSubmit={(event) => { event.preventDefault(); if (buscando) alLlegar.current = true; else if (hallados.length === 1) elegir(hallados[0]); }}>
        <label className="rc-sr" htmlFor="sv-registrar">Registrar un reclamo: clave, abonado o nombre</label>
        <Icon name="plus" />
        <input id="sv-registrar" ref={campo} value={texto} onChange={(event) => setTexto(event.target.value)} onFocus={() => { if (hallado || error) setAbierto(true); }} placeholder="Registrar: clave, abonado o nombre" autoComplete="off" spellCheck="false" enterKeyHint="search" />
        {texto ? <button type="button" className="rcm-quitar" onClick={limpiar} aria-label="Borrar lo escrito"><Icon name="close" /></button> : null}
      </form>
      {abierto && (hallado || error) ? <div className={`rcm-hallados${buscando ? " is-vieja" : ""}`} role="region" aria-label="Resultados" aria-live="polite">
        {error ? <p className="rcm-hallados-nota is-rojo">{error}</p> : null}
        {hallado && !hallados.length && !buscando ? <p className="rcm-hallados-nota"><strong>No aparece en el padrón.</strong> Revisa cómo está escrito o usa «Solo sé el barrio».</p> : null}
        {hallados.length ? <ul>{hallados.map((item) => <li key={`${item.clave_catastral}-${item.numero_abonado}`}>
          <div>
            <strong>{nombreDeCuenta(item)}</strong>
            <span>{numerosDeCuenta(item)}</span>
            {item.abiertos.length ? <span className="is-rojo">Ya reclamó: {item.abiertos.map((otro) => tipos.find((tipo) => tipo.codigo === otro.tipo)?.corto.toLowerCase()).join(", ")}</span> : null}
          </div>
          <button type="button" className="rc-boton is-primario" aria-label={`Registrar un reclamo de ${nombreDeCuenta(item)}`} onClick={() => elegir(item)}>Registrar</button>
        </li>)}</ul> : null}
        {!buscando && hallado?.total > hallados.length ? <p className="rcm-hallados-nota">Se ven {hallados.length} de {hallado.total}. Escribe algo más del nombre o el número.</p> : null}
      </div> : null}
    </div>
    <button type="button" className="rc-boton" onClick={() => { setAbierto(false); setEnvio({ cuenta: null, datos: VACIO }); }}><Icon name="pin" />Solo sé el barrio</button>
    {envio ? <Formulario {...envio} apiFetch={apiFetch} tipos={tipos} previa={previa} onGuardar={guardar} onCerrar={() => setEnvio(null)} /> : null}
  </div>;
}

function Formulario({ cuenta, datos: iniciales, apiFetch, tipos, previa, onGuardar, onCerrar }) {
  const [datos, setDatos] = useState(iniciales);
  const [barrios, setBarrios] = useState(null);
  const [error, setError] = useState("");
  const dialogo = useDialogo(onCerrar);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  useEffect(() => {
    if (cuenta) return;
    api.current("/reclamos-servicio/barrios").then((respuesta) => leerJson(respuesta, "No se pudieron cargar los barrios.")).then(setBarrios).catch((reason) => setError(textoError(reason)));
  }, [cuenta]);
  const poner = (campo) => (event) => setDatos((actual) => ({ ...actual, [campo]: event.target.value }));
  const marcar = (tipo) => { setError(""); setDatos((actual) => ({ ...actual, tipos: actual.tipos.includes(tipo) ? actual.tipos.filter((otro) => otro !== tipo) : [...actual.tipos, tipo] })); };
  const abierto = (tipo) => cuenta?.abiertos.find((item) => item.tipo === tipo);
  const repetidos = datos.tipos.map(abierto).filter(Boolean);
  const pideDetalle = datos.tipos.includes("OTRO");

  const guardar = (event) => {
    event.preventDefault();
    if (previa) return;
    if (!cuenta && !datos.barrio) { setError("Elige el barrio."); return; }
    if (!datos.tipos.length) { setError("Marca qué problema tiene."); return; }
    if (pideDetalle && datos.detalle.trim().length < 5) { setError("Con «Otro», escribe qué pasa."); return; }
    const barrio = barrios?.find((item) => item.codigo === datos.barrio);
    onGuardar({ cuenta, datos, barrio: { barrio_codigo: datos.barrio, barrio_nombre: barrio?.nombre || "" } });
  };

  return createPortal(<dialog {...dialogo} className="rc rcm-ventana sv-ventana" aria-labelledby="sv-reg-t">
    <form className="rcm-formulario" onSubmit={guardar}>
      <header><h2 id="sv-reg-t">{cuenta ? nombreDeCuenta(cuenta) : "Solo sé el barrio"}</h2><button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} aria-label="Cerrar"><Icon name="close" /></button></header>
      {cuenta ? <p className="rcm-quien">{numerosDeCuenta(cuenta)}</p> : <div className="sv-dos">
        <label className="rcm-campo"><span>Barrio</span><select value={datos.barrio} onChange={(event) => { setError(""); poner("barrio")(event); }} autoFocus><option value="">{barrios ? "Elige el barrio" : "Cargando…"}</option>{(barrios || []).map((barrio) => <option key={barrio.codigo} value={barrio.codigo}>{barrio.nombre}</option>)}</select></label>
        <label className="rcm-campo"><span>Nombre (opcional)</span><input value={datos.nombre} onChange={poner("nombre")} maxLength={180} autoComplete="off" /></label>
      </div>}
      <fieldset><legend>¿Qué problema tiene? <small>Puedes marcar varios</small></legend>
        <div className="sv-opciones is-dos">{tipos.map((tipo) => <label key={tipo.codigo} data-tipo={tipo.codigo} title={tipo.etiqueta}>
          <input type="checkbox" checked={datos.tipos.includes(tipo.codigo)} onChange={() => marcar(tipo.codigo)} /><Icon name={ICONO[tipo.codigo]} />{tipo.corto}{abierto(tipo.codigo) ? <small>ya anotado</small> : null}
        </label>)}</div>
      </fieldset>
      {repetidos.length ? <p className="sv-ya">Ya lo reclamó el {fechaCorta(repetidos[0].created_at)} y sigue sin resolver. Se suma esta llamada, sin contarlo dos veces.</p> : null}
      <label className="rcm-campo"><span>Detalle{pideDetalle ? "" : " (opcional)"}</span><textarea rows={2} maxLength={1000} value={datos.detalle} onChange={poner("detalle")} placeholder="Desde cuándo, en qué calle" /></label>
      <label className="rcm-campo"><span>Teléfono para avisarle (opcional)</span><input type="tel" value={datos.telefono} onChange={poner("telefono")} maxLength={40} autoComplete="off" /></label>
      {previa ? <p className="sv-ya">Estás probando este perfil: puedes ver cómo se anota, pero no se guarda.</p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
      <footer><button type="button" className="rc-boton" onClick={onCerrar}>Cancelar</button><button type="submit" className="rc-boton is-primario" disabled={previa}>{repetidos.length && repetidos.length === datos.tipos.length ? "Sumar la llamada" : "Guardar reclamo"}</button></footer>
    </form>
  </dialog>, document.body);
}
