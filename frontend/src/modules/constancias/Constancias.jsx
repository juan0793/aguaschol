import { Suspense, lazy, useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, FileDown, FilePlus2, Info, LoaderCircle, Printer, RefreshCw, Search } from "lucide-react";
import logoAguas from "../../assets/logo-aguas-choluteca.png";
import { urlToDataUrl } from "../../utils/imageUtils";
import { SERVICE_COLUMNS } from "../requests/utils/serviceTable";
import { Icon } from "../../components/Icon";
import { estadoSaldo, montoTexto } from "../lookup/cuentaTextos";
import { consultar as consultarPadron, crearConsulta, prepararConsulta } from "../lookup/consultaRapida";
import { leerJson } from "../reclamos/reclamosFormato";
import { FIRMA, TIPOS, claveCompleta, desmentida, esAbonado, fechaCorta, hoyHonduras, ordenarAbonados, tieneAgua, tipoDe } from "./constanciaTexto";
import { ajustesAlDia } from "../impresion/ajustes";
import HojaConstancia from "./HojaConstancia";
import FilaConstancia from "./FilaConstancia";
import { eliminar, listaGuardada, olvidar, traerLista, usarMemoriaDe } from "./constanciasApi";
import "./constancias.css";

// Constancias de Comercialización: con la clave se llenan el nombre y el barrio (el número de
// abonado o el nombre encuentran la clave), se ven sus abonados en Aguas y la hoja sale lista para firmar.
const { preparar, consultar } = crearConsulta("/constancias/revisar");

async function entregar(datos, modo) {
  const [{ entregarPdf }, { medidas }, { jsPDF }, { crearConstanciaPdf }, logo, ajustes] = await Promise.all([
    import("../impresion/salida"), import("../impresion/papeles"), import("jspdf"), import("./constanciaPdf"), urlToDataUrl(logoAguas).catch(() => null), ajustesAlDia()
  ]);
  const hacer = async ({ papel }) => crearConstanciaPdf(new jsPDF({ unit: "mm", format: medidas(papel), compress: true }), { datos, logo, firma: ajustes.firma });
  return entregarPdf(hacer, { titulo: `Constancia ${datos.clave}`, reportType: "constancia", fija: true }, modo);
}

// Se lee al entrar y al volver a la ventana, por si administración cambió a quien firma.
function useFirma() {
  const [firma, poner] = useState(FIRMA);
  useEffect(() => {
    const leer = () => ajustesAlDia().then((ajustes) => poner(ajustes.firma || FIRMA));
    leer();
    window.addEventListener("focus", leer);
    return () => window.removeEventListener("focus", leer);
  }, []);
  return firma;
}

const igualar = (texto) => texto.replace(/\s+/g, " ").trim().toLocaleUpperCase("es");
const ORIGENES = { constancia: "el de su última constancia", alcaldia: "el de la Alcaldía", aguas: "el del padrón de Aguas", lote: "el del lote" };
const SALDOS = { deuda: "Debe", "al-dia": "Al día", "a-favor": "A favor", "sin-dato": "Saldo" };

// De dónde salió el nombre y los otros que se conocen de la clave. Siempre se puede cambiar.
// Los de Aguas ya salen en la lista de abonados, con su botón.
function NombresDeClave({ nombres, abonados, nombre, usar }) {
  const actual = nombres.find((item) => item.nombre === igualar(nombre));
  const enLista = new Set(abonados.map((item) => igualar(item.nombre || "")));
  const otros = nombres.filter((item) => item !== actual && !enLista.has(item.nombre));
  return (
    <div className="cst-nombres">
      <p>{actual ? `Es ${ORIGENES[actual.origen]}. Puedes cambiarlo.` : !nombres.length ? "Esta clave no trae nombre. Escríbelo y quedará guardado para la próxima vez." : otros.length ? "Lo escribiste tú. También puedes usar:" : "Lo escribiste tú."}</p>
      {otros.map((item) => <button key={item.nombre} type="button" onClick={() => usar(item.nombre)}><b>{item.nombre}</b><small>Usar {ORIGENES[item.origen]}</small></button>)}
    </div>
  );
}

// Busca en el padrón mientras se escribe un número de abonado o un nombre, sin clave todavía.
function useHallados(api, texto, activo, espera, intento) {
  const [hallado, mostrar] = useState(null);
  useEffect(() => {
    if (!activo) { mostrar(null); return undefined; }
    const control = new AbortController();
    const reloj = setTimeout(async () => {
      try {
        const { resultados, hayMas } = await leerJson(await consultarPadron(api, texto, control.signal), "No se pudo buscar.");
        if (!control.signal.aborted) mostrar({ texto, resultados, hayMas });
      } catch (fallo) { if (!control.signal.aborted) mostrar({ texto, resultados: [], error: fallo.message }); }
    }, espera);
    return () => { clearTimeout(reloj); control.abort(); };
  }, [api, texto, activo, espera, intento]);
  return hallado;
}

function DatosAbonado({ cuenta }) {
  const servicios = SERVICE_COLUMNS.filter(([codigo]) => cuenta.servicios.includes(codigo));
  const saldo = estadoSaldo(cuenta.total);
  return (
    <>
      <span className="cst-numero"><small>Abonado</small><b>{cuenta.abonado}</b></span>
      <span className="cst-titular"><b>{cuenta.nombre || "Sin titular"}</b><small>{cuenta.clave || "Sin clave"}</small></span>
      <span className={`cst-saldo is-${saldo}`}><small>{SALDOS[saldo]}</small><b>{montoTexto(saldo === "a-favor" ? Math.abs(cuenta.total) : cuenta.total)}</b></span>
      <span className="cst-servicios">{servicios.length ? servicios.map(([codigo, etiqueta, icono]) => <span key={codigo}><Icon name={icono} />{etiqueta}</span>) : "Sin servicios activos"}</span>
    </>
  );
}

// Con un número se ve de quién es y se toca (o Enter) para pasar a su clave.
function AbonadoHallado({ hallado, elegir, reintentar }) {
  const { texto, error } = hallado;
  const cuentas = hallado.resultados.map((fila) => fila.aguas).filter(Boolean);
  if (error) return <p className="cst-error" role="alert">{error} <button type="button" onClick={reintentar}><RefreshCw aria-hidden="true" />Reintentar</button></p>;
  if (!cuentas.length) return <p className="cst-anterior" role="status">No hay abonado {texto}. Si es una clave, escríbela completa.</p>;
  return (
    <div className="cst-abonados is-elegir" role="status">
      {cuentas.map((cuenta) => claveCompleta(cuenta.clave || "")
        ? <button key={cuenta.abonado} type="button" className="cst-abonado" onClick={() => elegir(cuenta)}><DatosAbonado cuenta={cuenta} /><span className="cst-usar">Usar este abonado</span></button>
        : <div key={cuenta.abonado} className="cst-abonado"><DatosAbonado cuenta={cuenta} /><span className="cst-nota">Su clave no está completa en el padrón. Escribe la clave a mano.</span></div>)}
    </div>
  );
}

// Sin clave escrita, el nombre busca los predios de esa persona en la Alcaldía.
function PrediosDe({ hallado, elegir }) {
  const { error, hayMas } = hallado;
  const porClave = new Map();
  for (const fila of hallado.resultados) for (const predio of fila.alcaldia) if (claveCompleta(predio.clave)) porClave.set(predio.clave, predio);
  const predios = [...porClave.values()];
  return (
    <div className="cst-nombres" role="status">
      <p>{error || (predios.length ? "Elige el predio para llenar la clave:" : "Nadie con ese nombre en la Alcaldía. Escribe la clave.")}</p>
      {predios.slice(0, 6).map((predio) => <button key={predio.clave} type="button" onClick={() => elegir(predio.clave)}><b>{predio.clave}</b><small>{predio.nombre}{predio.direccion ? `, ${predio.direccion}` : ""}</small></button>)}
      {hayMas || predios.length > 6 ? <p>Hay más. Escribe el nombre más completo.</p> : null}
    </div>
  );
}

// Qué dice Aguas de la clave: primero la conclusión y debajo sus abonados, uno por renglón.
const A_LA_VISTA = 3;
function conclusionConAgua({ abonados, lote }, donde) {
  const con = abonados.filter(tieneAgua).length;
  if (lote) return ["rojo", CircleAlert, `Esta clave no está en los padrones. ${con ? "El agua es de otra cuenta" : "Tampoco hay agua activa"} ${donde}.`];
  if (!abonados.length) return ["rojo", CircleAlert, "Esta clave no tiene cuenta en Aguas de Choluteca."];
  if (!con) return ["rojo", CircleAlert, `${abonados.length > 1 ? "Ningún abonado" : "El abonado"} ${donde} ${abonados.length > 1 ? "tiene" : "no tiene"} agua activa.`];
  return ["verde", CircleCheck, abonados.length > 1 ? `${con} de los ${abonados.length} abonados ${donde} ${con > 1 ? "tienen" : "tiene"} agua activa.` : `El abonado ${donde} tiene agua activa.`];
}
function Revision({ tipo, revision, buscado, nombre, usar, confirmada, confirmar }) {
  const [abierta, abrir] = useState(false);
  const { cuentas, anterior, lote, padron_disponible: disponible } = revision;
  const conAgua = tipo === "CON_AGUA";
  const abonados = ordenarAbonados(revision.abonados, buscado, conAgua);
  const donde = lote ? `del lote ${lote}` : "de esta clave";
  const enContra = desmentida(tipo, revision) || !disponible;
  const [tono, Icono, titulo] = !disponible ? ["rojo", CircleAlert, "El padrón de Aguas no está disponible. No se pudo comprobar si la clave tiene cuenta."]
    : conAgua ? conclusionConAgua(revision, donde)
    : cuentas.length ? ["rojo", CircleAlert, abonados.length > 1 ? `${cuentas.length} de los ${abonados.length} abonados ${donde} ${cuentas.length > 1 ? "tienen" : "tiene"} servicios o saldo` : `El abonado ${donde} tiene servicios o saldo`]
    : lote ? ["ocre", Info, `Esta clave no está en los padrones, pero sí su lote ${lote}, sin servicios ni saldo en Aguas.`]
    : revision.en_padron ? ["verde", CircleCheck, "Sin servicios ni saldo en Aguas de Choluteca."]
    : ["ocre", Info, "Esta clave no está en ningún padrón. Revisa que esté bien escrita."];
  return (
    <div className="cst-revision" role="status">
      <div className={`cst-abonados is-${tono}`}>
        <p className="cst-conclusion"><Icono aria-hidden="true" />{titulo}</p>
        {abonados.length ? <ul>{abonados.slice(0, abierta ? undefined : A_LA_VISTA).map((cuenta) => (
          <li key={`${cuenta.abonado}-${cuenta.clave}`} className="cst-abonado">
            <DatosAbonado cuenta={cuenta} />
            {!cuenta.nombre ? null : igualar(cuenta.nombre) === igualar(nombre) ? <span className="cst-nota">En la constancia</span>
              : <button type="button" className="cst-usar" onClick={() => usar(igualar(cuenta.nombre))}>Usar nombre</button>}
          </li>
        ))}</ul> : null}
        {abonados.length > A_LA_VISTA ? <button type="button" className="cst-mas" aria-expanded={abierta} onClick={() => abrir(!abierta)}>{abierta ? "Ver menos" : `Ver los ${abonados.length} abonados`}</button> : null}
        {enContra ? <label><input type="checkbox" checked={confirmada} onChange={(event) => confirmar(event.target.checked)} />Ya lo revisé, extender de todos modos</label> : null}
      </div>
      {anterior ? <p className="cst-anterior">Ya se extendió una de «{tipoDe(anterior.tipo).etiqueta}» el {fechaCorta(anterior.fecha)}, a nombre de {anterior.nombre}.</p> : null}
    </div>
  );
}

// La ventana de búsqueda se baja aparte, en cuanto la pantalla queda quieta.
const traerVentana = () => import("./BuscarConstancias");
const BuscarConstancias = lazy(traerVentana);

// Siempre a la vista: la última constancia extendida y la puerta a las demás.
function Ultima({ apiFetch, nueva, preview }) {
  const [lista, mostrar] = useState(() => listaGuardada({}));
  const [abierta, abrir] = useState(false);
  const turno = useRef(0);
  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    try { const datos = await traerLista(apiFetch, {}); if (mio === turno.current) mostrar(datos); } catch { /* la ventana de búsqueda dice qué pasó */ }
  }, [apiFetch]);
  useEffect(() => {
    // La recién hecha sale al momento, sin esperar la lista.
    if (nueva) mostrar((actual) => (actual?.ultima?.id >= nueva.id ? actual : { ...actual, ultima: nueva }));
    cargar();
  }, [cargar, nueva]);
  useEffect(() => { const reloj = setTimeout(() => traerVentana().catch(() => {}), 1200); return () => clearTimeout(reloj); }, []);
  const quitar = async (item) => { await eliminar(apiFetch, item.id); await cargar(); };
  const item = lista?.ultima;
  if (lista && !item) return null;
  return (
    <section className="cst-ultima" aria-label="Última constancia extendida">
      {item ? <FilaConstancia key={item.id} item={item} etiqueta="Última" preview={preview} sacar={entregar} eliminar={quitar} /> : null}
      <button type="button" className="cst-abrir" aria-label="Buscar constancias" onPointerEnter={traerVentana} onClick={() => abrir(true)}><Search aria-hidden="true" />Buscar</button>
      {abierta ? <Suspense fallback={null}><BuscarConstancias apiFetch={apiFetch} preview={preview} sacar={entregar} eliminar={quitar} cerrar={() => abrir(false)} /></Suspense> : null}
    </section>
  );
}

export default function Constancias({ apiFetch, user, claveInicial = "", tipoInicial = TIPOS[0].codigo, preview = false }) {
  const firma = useFirma();
  usarMemoriaDe(`${user?.id} ${user?.role} ${preview}`);
  const [clave, escribirClave] = useState(claveInicial);
  const [nombre, escribirNombre] = useState("");
  const [barrio, escribirBarrio] = useState("");
  const [tipo, elegirTipo] = useState(tipoInicial);
  const [fecha, elegirFecha] = useState(hoyHonduras);
  const [revision, guardarRevision] = useState(null); // { texto, ...respuesta } de la clave escrita
  const [confirmada, confirmar] = useState(false);
  const [error, avisar] = useState("");
  const [intento, reintentar] = useState(0);
  const [ocupado, ocupar] = useState("");
  const [buscado, marcarBuscado] = useState(""); // el abonado con que se llegó a la clave
  const [apurado, apurar] = useState("");
  const [lista, marcarLista] = useState(""); // aviso de que ya salió
  const [nueva, renovar] = useState(null); // la que se acaba de extender
  const entrada = useRef(null);
  const llenada = useRef(false); // el nombre y el barrio de la pantalla son de otra clave
  const escrito = useRef({}); // lo que ya estaba escrito a mano antes de la clave no se pisa
  escrito.current = { nombre: nombre.trim(), barrio: barrio.trim() };
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;
  const api = useCallback((...datos) => pedir.current(...datos), []);

  useEffect(() => { preparar(api); }, [api]);

  const completa = claveCompleta(clave);
  const vigente = revision?.texto === clave ? revision : null;
  const buscaNumero = esAbonado(clave);
  const buscaNombre = !clave.trim() && nombre.replace(/[^\p{L}]/gu, "").length >= 3;
  const hallado = useHallados(api, buscaNumero ? clave.trim() : nombre.trim(), buscaNumero || buscaNombre, buscaNumero ? 300 : 220, intento);
  const deNumero = buscaNumero && hallado?.texto === clave.trim() ? hallado : null;
  useEffect(() => {
    if (!completa) return undefined;
    const control = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const data = await leerJson(await consultar(api, clave.trim(), control.signal), "No se pudo revisar la clave.");
        if (control.signal.aborted) return;
        if (llenada.current || !escrito.current.nombre) escribirNombre(data.nombre);
        if (llenada.current || !escrito.current.barrio) escribirBarrio(data.barrio);
        llenada.current = true;
        guardarRevision({ texto: clave, ...data });
        confirmar(false);
        avisar("");
      } catch (fallo) { if (!control.signal.aborted) avisar(fallo.message); }
    }, 300);
    return () => { clearTimeout(espera); control.abort(); };
  }, [api, clave, completa, intento]);

  // Enter con un número escrito usa ese abonado, aunque la respuesta todavía venga en camino.
  useEffect(() => {
    if (!apurado || deNumero?.texto !== apurado) return;
    apurar("");
    const cuentas = deNumero.resultados.map((fila) => fila.aguas).filter(Boolean);
    if (cuentas.length === 1 && claveCompleta(cuentas[0].clave || "")) elegirAbonado(cuentas[0]);
  }, [apurado, deNumero]);

  const datos = { clave: vigente?.clave || (buscaNumero ? "" : clave), nombre, barrio, tipo, fecha };
  const enContra = Boolean(vigente) && (desmentida(tipo, vigente) || !vigente.padron_disponible);
  const puede = !preview && !ocupado && vigente && nombre.trim().length > 2 && barrio.trim().length > 2 && fecha && (!enContra || confirmada);
  const cambiar = (poner) => (event) => { poner(event.target.value); marcarLista(""); };

  // "Ya lo revisé" vale para lo que se estaba revisando: sí posee agua se comprueba al revés.
  function cambiarTipo(nuevo) {
    if ((nuevo === "CON_AGUA") !== (tipo === "CON_AGUA")) confirmar(false);
    elegirTipo(nuevo);
  }

  function elegirAbonado(cuenta) {
    marcarBuscado(cuenta.abonado);
    escribirClave(cuenta.clave);
    entrada.current?.focus();
  }

  function elegirPredio(predio) {
    llenada.current = true; // lo escrito era la búsqueda: lo reemplaza el nombre completo
    escribirClave(predio);
    entrada.current?.focus();
  }

  async function extender(modo) {
    if (!puede) return;
    ocupar(modo); avisar(""); marcarLista("");
    try {
      const guardada = await leerJson(await api("/constancias", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...datos, confirmada })
      }), "No se pudo guardar la constancia.");
      olvidar(); renovar(guardada);
      try { await entregar(guardada, modo); marcarLista(modo === "pdf" ? "PDF guardado." : "Constancia guardada."); }
      catch { avisar("La constancia quedó guardada, pero no se pudo preparar la hoja. Sácala de «Última»."); }
    } catch (fallo) { avisar(fallo.message); } finally { ocupar(""); }
  }

  function otra() {
    escribirClave(""); escribirNombre(""); escribirBarrio(""); elegirFecha(hoyHonduras());
    guardarRevision(null); marcarBuscado(""); confirmar(false); avisar(""); marcarLista(""); llenada.current = false;
    entrada.current?.focus();
  }

  return (
    <div className="cst">
      <h1>Constancias</h1>
      <Ultima apiFetch={api} nueva={nueva} preview={preview} />
      <div className="cst-mesa">
        <form id="cst-datos" onSubmit={(event) => { event.preventDefault(); extender("imprimir"); }}>
          <label className="cst-campo is-clave">Clave catastral o número de abonado
            <span><input ref={entrada} autoFocus autoComplete="off" spellCheck={false} maxLength={20} placeholder="113-101-19 o 22351" value={clave} onFocus={() => prepararConsulta(api)} onChange={cambiar(escribirClave)}
              onKeyDown={(event) => { if (event.key === "Enter" && buscaNumero) { event.preventDefault(); apurar(clave.trim()); } }} />
              {(completa && !vigente && !error) || (buscaNumero && !deNumero) ? <LoaderCircle className="cst-gira" aria-label="Buscando" /> : null}</span>
          </label>
          {error && !vigente ? <p className="cst-error" role="alert">{error}{completa ? <> <button type="button" onClick={() => { avisar(""); reintentar((n) => n + 1); }}><RefreshCw aria-hidden="true" />Reintentar</button></> : null}</p> : null}
          {deNumero ? <AbonadoHallado hallado={deNumero} elegir={elegirAbonado} reintentar={() => reintentar((n) => n + 1)} /> : null}
          {vigente ? <Revision key={vigente.clave} tipo={tipo} revision={vigente} buscado={buscado} nombre={nombre} usar={(valor) => { escribirNombre(valor); marcarLista(""); }} confirmada={confirmada} confirmar={confirmar} /> : null}
          <div className="cst-grupo">
            <label className="cst-campo">Nombre<input autoComplete="off" spellCheck={false} maxLength={180} placeholder={clave ? "" : "También puedes buscar por nombre"} value={nombre} onFocus={() => { if (!clave.trim()) prepararConsulta(api); }} onChange={cambiar(escribirNombre)} /></label>
            {vigente?.nombres ? <NombresDeClave nombres={vigente.nombres} abonados={vigente.abonados || []} nombre={nombre} usar={(valor) => { escribirNombre(valor); marcarLista(""); }} /> : null}
            {buscaNombre && hallado && !esAbonado(hallado.texto) ? <PrediosDe hallado={hallado} elegir={elegirPredio} /> : null}
          </div>
          <label className="cst-campo">Barrio<input autoComplete="off" spellCheck={false} maxLength={180} value={barrio} onChange={cambiar(escribirBarrio)} /></label>
          <fieldset>
            <legend>¿Para qué es?</legend>
            {TIPOS.map(({ codigo, etiqueta }) => <label key={codigo}><input type="radio" name="tipo" value={codigo} checked={tipo === codigo} onChange={cambiar(cambiarTipo)} />{etiqueta}</label>)}
          </fieldset>
          <label className="cst-campo is-fecha">Fecha<input type="date" required max={hoyHonduras()} value={fecha} onChange={cambiar(elegirFecha)} /></label>
        </form>
        <section className="cst-salida" aria-label="La constancia">
          <div className="cst-acciones">
            <button type="submit" form="cst-datos" className="is-principal" disabled={!puede}><Printer aria-hidden="true" />{ocupado === "imprimir" ? "Preparando…" : "Imprimir"}</button>
            <button type="button" disabled={!puede} onClick={() => extender("pdf")}><FileDown aria-hidden="true" />Guardar PDF</button>
            {clave || nombre ? <button type="button" onClick={otra}><FilePlus2 aria-hidden="true" />Nueva</button> : null}
          </div>
          {error && vigente ? <p className="cst-error" role="alert">{error}</p> : null}
          {preview ? <p className="cst-anterior">En la prueba de perfil se puede ver la hoja, pero no extenderla.</p> : null}
          {enContra && !confirmada && !preview ? <p className="cst-anterior">Para sacarla, marca «Ya lo revisé» debajo de la clave.</p> : null}
          <p className="cst-listo" role="status">{lista}</p>
          <HojaConstancia datos={datos} firma={firma} />
        </section>
      </div>
    </div>
  );
}
