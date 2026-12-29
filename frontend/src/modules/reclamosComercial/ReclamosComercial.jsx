import { useEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronDown, CircleAlert, CircleCheck, FileText, Info, LoaderCircle, Search, Send, Wrench, X, Zap } from "lucide-react";
import { Icon } from "../../components/Icon";
import SelloLineal from "../lookup/SelloLineal";
import { sePuedeBuscar } from "../lookup/cuentaTextos";
import { fechaBreve, fechaHora, textoError, textoLegible } from "../reclamos/reclamosFormato";
import { ICONO } from "../servicios/serviciosDatos";
import { adelantar, buscarCuentas, cuentasGuardadas, listaGuardada, olvidar, preparar, registrar, traerLista, usarMemoriaDe } from "./reclamosComercialApi";
import { aQuien, cuerpoDe, enQueVa, estaCerrado, estadoDe, facturaPendiente, MAX_CANTIDAD, MOTIVOS, personaDe, PROBLEMAS, queFalta, queReclama, rapidez, VACIO, yaReclamo } from "./reclamoTextos";
import "../lookup/buscarCuenta.css";
import "./reclamosComercial.css";

const PESTANAS = [["ABIERTOS", "Sin cerrar"], ["CERRADOS", "Cerrados"], ["TODOS", "Todos"]];
const SIN_RED = "Sin conexión. Revisa la señal e intenta otra vez.";
const llaveDe = (cuenta) => `${cuenta.numero_abonado}|${cuenta.clave_catastral}`;
const barrioDe = (cuenta) => cuenta.entrega?.barrio_nombre || cuenta.barrio_colonia || "";

// Lo último de esta pestaña, por persona: al volver a Reclamos sigue ahí lo buscado, lo que
// se estaba escribiendo y el reclamo que no se pudo guardar.
const NADA = { dueno: "", texto: "", datos: null, indice: 0, escrito: null, resultado: null };
let ultimo = NADA;
let temporal = 0;

function Renglon({ item, conPersona, abierto }) {
  const estado = estadoDe(item);
  return (
    <details className="rcc-renglon" open={abierto || undefined}>
      <summary>
        <span className={`rcc-estado is-${estado.tono}`}>{estado.texto}</span>
        <span className="rcc-que">
          {conPersona ? <><strong>{personaDe(item)}</strong><small>{queReclama(item)}</small></> : <strong>{queReclama(item)}</strong>}
        </span>
        {conPersona ? <span className="rcc-barrio">{item.barrio_nombre}</span> : null}
        <time dateTime={item.created_at}>{fechaBreve(item.created_at)}</time>
        <ChevronDown aria-hidden="true" />
      </summary>
      <div className="rcc-dentro">
        <p className="rcc-va">{enQueVa(item)}</p>
        {item.detalle ? <p>{textoLegible(item.detalle)}</p> : null}
        <p className="rcc-datos">
          {conPersona && item.numero_abonado ? <span>Abonado <b>{item.numero_abonado}</b></span> : null}
          {conPersona && item.clave_catastral ? <span>Clave <b>{item.clave_catastral}</b></span> : null}
          {item.telefono ? <span>Teléfono <b>{item.telefono}</b></span> : null}
          <span>Lo anotó {item.created_by_nombre || "la oficina"} el {fechaHora(item.created_at)}</span>
        </p>
      </div>
    </details>
  );
}

function Lista({ apiFetch, foco, cerrarFoco }) {
  const [filtros, filtrar] = useState({ estado: "ABIERTOS", pagina: 1 });
  const [datos, guardar] = useState(() => listaGuardada({ estado: "ABIERTOS", pagina: 1 }));
  const [avisado, mostrar] = useState(null);
  const [error, avisar] = useState("");
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;

  useEffect(() => {
    let vivo = true;
    let hora = 0;
    const cargar = async () => {
      hora = Date.now();
      try {
        const nuevos = await traerLista(pedir.current, filtros);
        if (vivo) { guardar(nuevos); avisar(""); }
      } catch (fallo) { if (vivo) avisar(textoError(fallo, SIN_RED)); }
    };
    const guardada = listaGuardada(filtros);
    if (guardada) guardar(guardada);
    cargar();
    // Sin preguntar cada tanto: se pone al día al volver a la pestaña.
    const alVolver = () => { if (!document.hidden && Date.now() - hora > 15_000) cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => { vivo = false; document.removeEventListener("visibilitychange", alVolver); };
  }, [filtros]);

  // Una notificación abre ese reclamo, arriba de la lista.
  useEffect(() => {
    if (!foco) { mostrar(null); return undefined; }
    let vivo = true;
    traerLista(pedir.current, { reclamo: foco })
      .then(({ items }) => { if (vivo) { mostrar(items[0] || null); if (!items[0]) avisar("Ese reclamo ya no existe."); } })
      .catch((fallo) => { if (vivo) avisar(textoError(fallo, SIN_RED)); });
    return () => { vivo = false; };
  }, [foco]);

  const alDia = datos && datos.estado === filtros.estado && datos.pagina === filtros.pagina;
  const paginas = datos ? Math.max(Math.ceil(datos.total / datos.por_pagina), 1) : 1;
  const irA = (pagina) => ({
    onClick: () => filtrar({ ...filtros, pagina }),
    onPointerEnter: () => adelantar(pedir.current, { ...filtros, pagina })
  });
  return (
    <section className="rcc-lista" aria-label="Reclamos">
      {avisado ? (
        <div className="rcc-avisado">
          <div className="rcc-avisado-cabeza"><h2>Reclamo #{avisado.id}</h2><button type="button" className="bc-enlace" onClick={cerrarFoco}>Cerrar</button></div>
          <Renglon key={avisado.id} item={avisado} conPersona abierto />
        </div>
      ) : null}
      <div className="rcc-pestanas" role="group" aria-label="Qué reclamos ver">
        {PESTANAS.map(([estado, titulo]) => (
          <button type="button" key={estado} aria-pressed={filtros.estado === estado} onClick={() => filtrar({ estado, pagina: 1 })}
            onPointerEnter={() => adelantar(pedir.current, { estado, pagina: 1 })}>
            {titulo}{datos ? <b>{datos.conteos[estado]}</b> : null}
          </button>
        ))}
      </div>
      {error ? <p className="rcc-error" role="alert"><CircleAlert aria-hidden="true" />{error}</p> : null}
      {!datos ? (error ? null : <div className="rcc-espera" role="status" aria-label="Cargando los reclamos"><i /><i /><i /><i /></div>) : (
        <div className={alDia ? "rcc-renglones" : "rcc-renglones is-vieja"} aria-busy={!alDia}>
          {datos.items.length ? datos.items.map((item) => <Renglon key={`${item.clase}-${item.id}`} item={item} conPersona />)
            : <p className="rcc-vacio">{datos.estado === "ABIERTOS" ? "No hay reclamos sin cerrar." : "Todavía no hay reclamos."} Para anotar uno, busca al abonado arriba.</p>}
        </div>
      )}
      {datos && paginas > 1 ? (
        <nav className="rcc-paginas" aria-label="Páginas">
          <button type="button" disabled={filtros.pagina <= 1} {...irA(filtros.pagina - 1)}><ArrowLeft aria-hidden="true" />Anterior</button>
          <span>{filtros.pagina} de {paginas}</span>
          <button type="button" disabled={filtros.pagina >= paginas} {...irA(filtros.pagina + 1)}>Siguiente<ArrowRight aria-hidden="true" /></button>
        </nav>
      ) : null}
    </section>
  );
}

function Formulario({ cuenta, datos, escribir, guardar, preview }) {
  const [pedido, exigir] = useState(false); // tras intentar guardar, se dice qué falta
  const poner = (cambio) => escribir({ ...datos, ...cambio });
  const esEntrega = datos.clase === "entrega";
  const falta = queFalta(datos);
  const abiertos = yaReclamo(cuenta, datos);
  const deFactura = esEntrega ? facturaPendiente(cuenta) : "";
  const enviar = (evento) => {
    evento.preventDefault();
    if (preview) return;
    if (falta) { exigir(true); return; }
    guardar();
  };
  return (
    <form className="rcc-forma" onSubmit={enviar}>
      <div className="rcc-clases" role="group" aria-label="De qué es el reclamo">
        <button type="button" aria-pressed={esEntrega} onClick={() => poner({ clase: "entrega" })}><FileText aria-hidden="true" />Factura</button>
        <button type="button" aria-pressed={!esEntrega} disabled={cuenta.sin_padron} onClick={() => poner({ clase: "servicio" })}><Wrench aria-hidden="true" />Servicio</button>
      </div>
      {deFactura ? <p className="rcc-nota is-ocre"><Info aria-hidden="true" /><span>{deFactura}</span></p> : null}
      <fieldset>
        <legend>{esEntrega ? "¿Qué pasó con la factura?" : "¿Qué problema tiene?"}{esEntrega ? null : <small>Puedes marcar varios</small>}</legend>
        <div className="rcc-opciones">
          {(esEntrega ? MOTIVOS : PROBLEMAS).map(({ codigo, etiqueta }) => (
            <label key={codigo}>
              {esEntrega ? <input type="radio" name="rcc-motivo" checked={datos.motivo === codigo} onChange={() => poner({ motivo: codigo })} />
                : <input type="checkbox" checked={datos.tipos.includes(codigo)}
                    onChange={(evento) => poner({ tipos: evento.target.checked ? [...datos.tipos, codigo] : datos.tipos.filter((tipo) => tipo !== codigo) })} />}
              {esEntrega ? null : <Icon name={ICONO[codigo]} />}
              <span>{etiqueta}</span>
            </label>
          ))}
        </div>
      </fieldset>
      {abiertos.length ? (
        <p className="rcc-nota is-ocre"><Info aria-hidden="true" /><span>{esEntrega
          ? `Ya tiene ${abiertos.length === 1 ? "un reclamo de factura" : `${abiertos.length} reclamos de factura`} sin cerrar. Revísalo antes de anotar otro.`
          : `Ya había reclamado ${abiertos.length === 1 ? "esto" : "estos problemas"}. Se le suma esta llamada.`}</span></p>
      ) : null}
      <div className="rcc-fila">
        {esEntrega ? <>
          <label>Documento
            <select value={datos.documento} onChange={(evento) => poner({ documento: evento.target.value })}>
              <option value="FACTURA">Factura</option><option value="NOTA_COBRO">Nota de cobro</option>
            </select>
          </label>
          <label>Cuántas
            <input type="number" inputMode="numeric" min={1} max={MAX_CANTIDAD} value={datos.cantidad}
              onChange={(evento) => poner({ cantidad: evento.target.value === "" ? "" : Math.min(Math.max(Math.trunc(Number(evento.target.value)) || 1, 1), MAX_CANTIDAD) })}
              onBlur={() => { if (!datos.cantidad) poner({ cantidad: 1 }); }} />
          </label>
        </> : <label className="is-ancho">Teléfono (opcional)<input type="tel" inputMode="tel" autoComplete="off" maxLength={40} value={datos.telefono} onChange={(evento) => poner({ telefono: evento.target.value })} /></label>}
      </div>
      <label className="rcc-detalle">Qué dice el abonado (opcional)
        <textarea rows={2} maxLength={1000} value={datos.detalle} onChange={(evento) => poner({ detalle: evento.target.value })} />
      </label>
      <div className="rcc-guardar">
        <button type="submit" disabled={preview}><Send aria-hidden="true" />Guardar reclamo</button>
        <p role="status" className={pedido && falta ? "is-falta" : undefined}>{preview ? "Vista de prueba: se puede recorrer, pero no guarda." : pedido && falta ? falta : aQuien(cuenta, datos.clase)}</p>
      </div>
    </form>
  );
}

export default function ReclamosComercial({ apiFetch, user, preview = false, inicial = "", foco = null, cerrarFoco = () => {} }) {
  const dueno = `${user?.id}|${user?.role}|${preview}`;
  usarMemoriaDe(dueno);
  if (ultimo.dueno !== dueno) ultimo = { ...NADA, dueno };
  const llego = inicial || foco; // desde Buscar clave o desde un aviso no se sigue lo anterior
  const [texto, escribir] = useState(inicial || (foco ? "" : ultimo.texto));
  const [datos, mostrar] = useState(llego ? null : ultimo.datos);
  const [indice, elegir] = useState(llego ? 0 : ultimo.indice);
  const [escrito, anotar] = useState(ultimo.escrito); // { llave, datos }: lo del formulario
  const [resultado, contarle] = useState(ultimo.resultado);
  const [enCamino, sumar] = useState([]);
  const [mensaje, avisar] = useState("");
  const [buscando, marcarBuscando] = useState(false);
  const [lento, marcarLento] = useState(false);
  const [busquedas, contar] = useState(0);
  const [demora, medir] = useState(null);
  const input = useRef(null);
  const solicitud = useRef(null);
  const reloj = useRef(null);
  const lista = useRef(null);
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;

  useEffect(() => { ultimo = { dueno, texto, datos, indice, escrito, resultado }; }, [dueno, texto, datos, indice, escrito, resultado]);
  useEffect(() => {
    const alistar = () => preparar(pedir.current);
    alistar();
    window.addEventListener("focus", alistar);
    return () => { window.removeEventListener("focus", alistar); clearTimeout(reloj.current); solicitud.current?.abort(); };
  }, []);
  useEffect(() => {
    if (!buscando) { marcarLento(false); return undefined; }
    const espera = setTimeout(() => marcarLento(true), 160);
    return () => clearTimeout(espera);
  }, [buscando]);

  async function buscar(valor, cual = "") {
    clearTimeout(reloj.current);
    solicitud.current?.abort();
    const q = valor.trim();
    if (!q) { input.current?.focus(); return; }
    contar((n) => n + 1);
    const aplicar = (nuevos) => {
      mostrar(nuevos);
      elegir(cual ? Math.max(nuevos.coincidencias.findIndex((item) => llaveDe(item) === cual), 0) : 0);
      avisar(nuevos.coincidencias.length ? "" : "No encontramos esa clave, abonado ni nombre en el padrón de Aguas.");
    };
    const enMemoria = cuentasGuardadas(q);
    if (enMemoria) { marcarBuscando(false); medir(0); aplicar(enMemoria); return; }
    const control = new AbortController();
    solicitud.current = control;
    marcarBuscando(true);
    const inicio = performance.now();
    try {
      const nuevos = await buscarCuentas(pedir.current, q, control.signal);
      if (control.signal.aborted) return;
      medir(Math.max(performance.now() - inicio, 10));
      aplicar(nuevos);
    } catch (error) {
      if (control.signal.aborted) return;
      mostrar(null);
      avisar(textoError(error, SIN_RED));
    } finally { if (solicitud.current === control) marcarBuscando(false); }
  }

  // Al volver, se ve lo último mientras se pone al día; desde Buscar clave llega el abonado.
  useEffect(() => { if (texto && sePuedeBuscar(texto)) { const c = !llego && ultimo.datos?.coincidencias[ultimo.indice]; buscar(texto, c ? llaveDe(c) : ""); } }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Un aviso que llega con la pantalla abierta deja el buscador libre para mostrar su reclamo.
  useEffect(() => {
    if (!foco) return;
    olvidar(); // trae novedades: lo guardado de esa cuenta ya no vale
    clearTimeout(reloj.current);
    solicitud.current?.abort();
    escribir("");
    mostrar(null);
    avisar("");
    marcarBuscando(false);
  }, [foco]);

  function cambiar(valor) {
    clearTimeout(reloj.current);
    solicitud.current?.abort();
    escribir(valor);
    avisar("");
    if (foco) cerrarFoco();
    if (resultado?.bien) contarle(null);
    if (!sePuedeBuscar(valor)) { marcarBuscando(false); mostrar(null); return; }
    if (cuentasGuardadas(valor)) { buscar(valor); return; }
    marcarBuscando(true);
    reloj.current = setTimeout(() => buscar(valor), /^\s*\d/.test(valor) ? 90 : 160);
  }
  function limpiar() { cambiar(""); input.current?.focus(); }

  const cuentas = datos?.coincidencias || [];
  const cuenta = cuentas[indice] || null;
  const llave = cuenta ? llaveDe(cuenta) : "";
  const formulario = escrito?.llave === llave ? escrito.datos : VACIO;
  function mover(paso) {
    if (cuentas.length < 2) return;
    const siguiente = Math.min(Math.max(indice + paso, 0), cuentas.length - 1);
    elegir(siguiente);
    lista.current?.querySelectorAll("button")[siguiente]?.scrollIntoView({ block: "nearest" });
  }

  // El formulario queda libre al tocar Guardar. "Guardado" sale solo cuando el servidor confirma;
  // si falla, lo escrito vuelve con un toque.
  async function guardar() {
    const envio = { id: ++temporal, llave, texto, datos: formulario, quien: personaDe(cuenta) };
    sumar((otros) => [...otros, envio]);
    anotar(null);
    contarle(null);
    const inicio = performance.now();
    let queda;
    try {
      const nuevos = await registrar(pedir.current, cuerpoDe(cuenta, formulario));
      queda = { bien: true, quien: envio.quien, ms: Math.max(performance.now() - inicio, 10), repetido: nuevos.every((item) => item.repetido) };
      const esNuevo = (item) => nuevos.some((otro) => otro.clase === item.clase && otro.id === item.id);
      const conNuevos = (previos) => previos && { ...previos, coincidencias: previos.coincidencias.map((item) => (llaveDe(item) === envio.llave ? { ...item, reclamos: [...nuevos, ...item.reclamos.filter((viejo) => !esNuevo(viejo))].slice(0, 5) } : item)) };
      ultimo = { ...ultimo, datos: conNuevos(ultimo.datos) };
      mostrar(conNuevos);
    } catch (error) { queda = { bien: false, quien: envio.quien, error: textoError(error, "Sin conexión. Lo que escribiste no se perdió."), envio }; }
    ultimo = { ...ultimo, resultado: queda };
    contarle(queda);
    sumar((otros) => otros.filter((otro) => otro.id !== envio.id));
  }
  // Se busca otra vez antes de reintentar: si la red se cortó, el reclamo pudo haber quedado.
  function recuperar({ envio }) {
    contarle(null);
    anotar({ llave: envio.llave, datos: envio.datos });
    olvidar();
    escribir(envio.texto);
    buscar(envio.texto, envio.llave);
  }

  const deEsta = enCamino.filter((envio) => envio.llave === llave);
  return (
    <div className="bc rcc">
      <div className="bc-buscador">
        <SelloLineal busquedas={busquedas} esperando={lento} />
        <h1>Reclamos</h1>
        <form role="search" className={lento ? "is-buscando" : ""} onSubmit={(evento) => { evento.preventDefault(); buscar(texto); }}>
          <Search className="bc-lupa" aria-hidden="true" />
          <input ref={input} autoFocus={!foco} autoComplete="off" spellCheck={false} maxLength={80} enterKeyHint="search"
            aria-label="Clave catastral, abonado o nombre de quien reclama" aria-controls={cuentas.length > 1 ? "rcc-coincidencias" : undefined}
            placeholder="Clave, abonado o nombre" value={texto} onChange={(evento) => cambiar(evento.target.value)}
            onKeyDown={(evento) => {
              if (evento.key === "Escape") limpiar();
              else if (evento.key === "ArrowDown") { evento.preventDefault(); mover(1); }
              else if (evento.key === "ArrowUp") { evento.preventDefault(); mover(-1); }
            }}
            onFocus={(evento) => evento.target.select()} />
          {cuenta && !buscando && demora != null && demora < 1000 ? <span className="bc-rapidez" title="Tiempo de respuesta de la búsqueda"><Zap aria-hidden="true" />{rapidez(demora)}</span> : null}
          {texto ? <button type="button" className="bc-limpiar" onClick={limpiar} title="Limpiar (Esc)" aria-label="Limpiar"><X aria-hidden="true" /></button> : null}
          <span className="bc-progreso" aria-hidden="true" />
        </form>
      </div>
      <p className="bc-ayuda" role="status">{mensaje || (datos && datos.total > cuentas.length ? `Se muestran ${cuentas.length} de ${datos.total}. Agrega otro apellido o usa el abonado.` : "")}</p>

      {resultado ? (
        <div className={`rcc-resultado ${resultado.bien ? "is-bien" : "is-mal"}`} role={resultado.bien ? "status" : "alert"}>
          {resultado.bien ? <CircleCheck aria-hidden="true" /> : <CircleAlert aria-hidden="true" />}
          <p><strong>{resultado.bien ? (resultado.repetido ? `Se sumó la llamada de ${resultado.quien}` : `Reclamo de ${resultado.quien} guardado`) : `No se guardó el reclamo de ${resultado.quien}`}</strong>
            {resultado.bien ? null : <span>{resultado.error}</span>}</p>
          {resultado.bien ? <span className="bc-rapidez" title="Tiempo en guardar"><Zap aria-hidden="true" />{rapidez(resultado.ms)}</span>
            : <button type="button" className="rcc-volver" onClick={() => recuperar(resultado)}>Revisar y volver a guardar</button>}
          <button type="button" className="bc-limpiar" onClick={() => contarle(null)} aria-label="Cerrar aviso"><X aria-hidden="true" /></button>
        </div>
      ) : null}

      {cuenta ? (
        <div className={`bc-resultado${cuentas.length > 1 ? " con-lista" : ""}${buscando ? " is-buscando" : ""}`} aria-busy={buscando}>
          {cuentas.length > 1 ? (
            <nav className="bc-coincidencias" id="rcc-coincidencias" aria-label="Coincidencias">
              <div className="bc-coincidencias-cabeza"><h3>{cuentas.length} coincidencias</h3></div>
              <ul ref={lista}>{cuentas.map((item, i) => (
                <li key={llaveDe(item)}><button type="button" aria-current={i === indice ? "true" : undefined} onClick={() => elegir(i)}>
                  <strong>{personaDe(item)}</strong><span>{item.clave_catastral}{item.numero_abonado ? ` · Abonado ${item.numero_abonado}` : ""}</span>
                </button></li>
              ))}</ul>
            </nav>
          ) : null}
          <article className="bc-hoja bc-cuenta" aria-labelledby="rcc-titular">
            <header className="rcc-cabeza">
              <div className="bc-quien">
                <h2 id="rcc-titular">{cuenta.sin_padron ? "Clave sin cuenta en Aguas" : personaDe(cuenta)}</h2>
                <p>
                  {cuenta.numero_abonado ? <span className="bc-dato">Abonado <b>{cuenta.numero_abonado}</b></span> : null}
                  <span className="bc-dato">Clave <b>{cuenta.clave_catastral || "sin clave"}</b></span>
                  {barrioDe(cuenta) ? <span className="bc-dato">{barrioDe(cuenta)}</span> : null}
                </p>
              </div>
            </header>
            <div className="rcc-centro">
              <Formulario key={llave} cuenta={cuenta} datos={formulario} escribir={(nuevos) => anotar({ llave, datos: nuevos })} guardar={guardar} preview={preview} />
              <section className="rcc-suyos" aria-label="Sus reclamos">
                <h3>Sus reclamos</h3>
                {deEsta.map((envio) => <p className="rcc-enviando" key={envio.id} role="status"><LoaderCircle aria-hidden="true" />Guardando…</p>)}
                {cuenta.reclamos.length ? cuenta.reclamos.map((item) => <Renglon key={`${item.clase}-${item.id}`} item={item} abierto={!estaCerrado(item)} />)
                  : deEsta.length ? null : <p className="rcc-vacio">No ha reclamado antes.</p>}
              </section>
            </div>
          </article>
        </div>
      ) : !texto ? <Lista apiFetch={apiFetch} foco={foco} cerrarFoco={cerrarFoco} /> : null}
    </div>
  );
}
