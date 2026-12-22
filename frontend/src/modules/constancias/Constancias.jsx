import { useCallback, useEffect, useRef, useState } from "react";
import { CircleAlert, CircleCheck, FileDown, FilePlus2, Info, LoaderCircle, Printer, RefreshCw, Search } from "lucide-react";
import logoAguas from "../../assets/logo-aguas-choluteca.png";
import { urlToDataUrl } from "../../utils/imageUtils";
import { imprimirPdf } from "../../utils/imprimirPdf";
import { SERVICE_COLUMNS } from "../requests/utils/serviceTable";
import { montoTexto } from "../lookup/cuentaTextos";
import { consultar as consultarPadron, crearConsulta, prepararConsulta } from "../lookup/consultaRapida";
import { leerJson } from "../reclamos/reclamosFormato";
import { FIRMA, MEMBRETE, TIPOS, claveCompleta, fechaCorta, hoyHonduras, parrafosDe, tipoDe } from "./constanciaTexto";
import "./constancias.css";

// Constancias de Comercialización: con la clave se llenan el nombre y el barrio (o con el
// nombre se encuentra la clave), se revisa
// que no tenga cuenta en Aguas y la hoja sale lista para firmar.
const { preparar, consultar } = crearConsulta("/constancias/revisar");

async function entregar(datos, modo) {
  const [{ jsPDF }, { crearConstanciaPdf }, logo] = await Promise.all([import("jspdf"), import("./constanciaPdf"), urlToDataUrl(logoAguas).catch(() => null)]);
  const pdf = crearConstanciaPdf(new jsPDF({ unit: "mm", format: "letter", compress: true }), { datos, logo });
  pdf.setProperties({ title: `Constancia ${datos.clave}` });
  const guardar = () => pdf.save(`constancia-${datos.clave}.pdf`);
  if (modo === "pdf") guardar(); else await imprimirPdf(pdf, guardar);
}

function Hoja({ datos }) {
  return (
    <article className="cst-hoja" aria-label="Así saldrá la constancia">
      <header>
        <img src={logoAguas} alt="" />
        <div><strong>{MEMBRETE.empresa}</strong>{MEMBRETE.lineas.map((linea) => <span key={linea}>{linea}</span>)}</div>
      </header>
      <h2>CONSTANCIA</h2>
      {parrafosDe(datos).map((parrafo, i) => <p key={i}>{parrafo.map(({ t, b }, n) => b ? <b key={n}>{t} </b> : <span key={n}>{t} </span>)}</p>)}
      <footer><span>{FIRMA.nombre}</span><b>{FIRMA.cargo}</b></footer>
    </article>
  );
}

const igualar = (texto) => texto.replace(/\s+/g, " ").trim().toLocaleUpperCase("es");
const ORIGENES = { constancia: "el de su última constancia", alcaldia: "el de la Alcaldía", aguas: "el del padrón de Aguas", lote: "el del lote" };

// De dónde salió el nombre y los otros que se conocen de la clave. Siempre se puede cambiar.
function NombresDeClave({ nombres, nombre, usar }) {
  const actual = nombres.find((item) => item.nombre === igualar(nombre));
  const otros = nombres.filter((item) => item !== actual);
  return (
    <div className="cst-nombres">
      <p>{actual ? `Es ${ORIGENES[actual.origen]}. Puedes cambiarlo.` : nombres.length ? "Lo escribiste tú. También puedes usar:" : "Esta clave no trae nombre. Escríbelo y quedará guardado para la próxima vez."}</p>
      {otros.map((item) => <button key={item.nombre} type="button" onClick={() => usar(item.nombre)}><b>{item.nombre}</b><small>Usar {ORIGENES[item.origen]}</small></button>)}
    </div>
  );
}

// Sin clave escrita, el nombre busca los predios de esa persona en la Alcaldía.
function PrediosDe({ api, nombre, elegir }) {
  const [hallado, mostrar] = useState(null);
  const texto = nombre.trim();
  useEffect(() => {
    if (texto.replace(/[^\p{L}]/gu, "").length < 3) { mostrar(null); return undefined; }
    const control = new AbortController();
    const espera = setTimeout(async () => {
      try {
        const data = await leerJson(await consultarPadron(api, texto, control.signal), "No se pudo buscar el nombre.");
        const predios = new Map();
        for (const fila of data.resultados) for (const predio of fila.alcaldia) if (claveCompleta(predio.clave)) predios.set(predio.clave, predio);
        if (!control.signal.aborted) mostrar({ predios: [...predios.values()], hayMas: data.hayMas });
      } catch (fallo) { if (!control.signal.aborted) mostrar({ predios: [], error: fallo.message }); }
    }, 220);
    return () => { clearTimeout(espera); control.abort(); };
  }, [api, texto]);
  if (!hallado) return null;
  const { predios, hayMas, error } = hallado;
  return (
    <div className="cst-nombres" role="status">
      <p>{error || (predios.length ? "Elige el predio para llenar la clave:" : "Nadie con ese nombre en la Alcaldía. Escribe la clave.")}</p>
      {predios.slice(0, 6).map((predio) => <button key={predio.clave} type="button" onClick={() => elegir(predio.clave)}><b>{predio.clave}</b><small>{predio.nombre}{predio.direccion ? `, ${predio.direccion}` : ""}</small></button>)}
      {hayMas || predios.length > 6 ? <p>Hay más. Escribe el nombre más completo.</p> : null}
    </div>
  );
}

function Revision({ revision, confirmada, confirmar }) {
  const { cuentas, anterior } = revision;
  const enContra = cuentas.length > 0 || !revision.padron_disponible;
  return (
    <div className="cst-revision" role="status">
      {enContra ? (
        <div className="cst-aviso is-rojo">
          <CircleAlert aria-hidden="true" />
          <div>
            <strong>{cuentas.length ? revision.lote ? `El lote ${revision.lote} sí tiene cuenta en Aguas` : "Esta clave sí tiene cuenta en Aguas" : "El padrón de Aguas no está disponible"}</strong>
            {cuentas.length ? <ul>{cuentas.slice(0, 4).map((cuenta) => {
              const servicios = SERVICE_COLUMNS.filter(([codigo]) => cuenta.servicios.includes(codigo)).map(([, etiqueta]) => etiqueta);
              return <li key={`${cuenta.abonado}-${cuenta.clave}`}>Abonado {cuenta.abonado}, {cuenta.nombre || "sin titular"}. Saldo {montoTexto(cuenta.total)}. {servicios.length ? `Servicios: ${servicios.join(", ")}.` : "Sin servicios activos."}</li>;
            })}</ul> : <p>No se pudo comprobar si la clave tiene cuenta.</p>}
            {cuentas.length > 4 ? <p>Y {cuentas.length - 4} cuentas más.</p> : null}
            <label><input type="checkbox" checked={confirmada} onChange={(event) => confirmar(event.target.checked)} />Ya lo revisé, extender de todos modos</label>
          </div>
        </div>
      ) : revision.lote ? (
        <p className="cst-aviso is-ocre"><Info aria-hidden="true" />Esta clave no está en los padrones, pero sí su lote {revision.lote}, sin servicios ni saldo en Aguas.</p>
      ) : revision.en_padron ? (
        <p className="cst-aviso is-verde"><CircleCheck aria-hidden="true" />Sin servicios ni saldo en Aguas de Choluteca.</p>
      ) : (
        <p className="cst-aviso is-ocre"><Info aria-hidden="true" />Esta clave no está en ningún padrón. Revisa que esté bien escrita.</p>
      )}
      {anterior ? <p className="cst-anterior">Ya se extendió una el {fechaCorta(anterior.fecha)} para {tipoDe(anterior.tipo).etiqueta.toLowerCase()}, a nombre de {anterior.nombre}.</p> : null}
    </div>
  );
}

function Extendidas({ apiFetch, version }) {
  const [texto, escribir] = useState("");
  const [pedido, pedir] = useState({ q: "", pagina: 1, intento: 0 });
  const [lista, mostrar] = useState(null);
  const [error, avisar] = useState("");
  const [saliendo, marcar] = useState(false);
  useEffect(() => {
    const espera = setTimeout(() => pedir((actual) => actual.q === texto.trim() ? actual : { ...actual, q: texto.trim(), pagina: 1 }), 220);
    return () => clearTimeout(espera);
  }, [texto]);
  useEffect(() => {
    const control = new AbortController();
    apiFetch(`/constancias?${new URLSearchParams({ q: pedido.q, pagina: pedido.pagina })}`, { signal: control.signal })
      .then((respuesta) => leerJson(respuesta, "No se pudieron cargar las constancias."))
      .then((data) => { if (!control.signal.aborted) { mostrar(data); avisar(""); } })
      .catch((fallo) => { if (!control.signal.aborted) avisar(fallo.message); });
    return () => control.abort();
  }, [apiFetch, pedido, version]);
  const sacar = async (item, modo) => {
    marcar(true);
    try { await entregar(item, modo); } catch { avisar("No se pudo preparar la hoja. Intenta de nuevo."); } finally { marcar(false); }
  };
  if (lista && !lista.total && !pedido.q && !error) return null;
  return (
    <section className="cst-lista" aria-labelledby="cst-lista-titulo">
      <header>
        <h2 id="cst-lista-titulo">Constancias extendidas</h2>
        <label className="cst-buscar"><Search aria-hidden="true" /><input type="search" aria-label="Buscar constancia" placeholder="Clave, nombre o barrio" value={texto} maxLength={80} onChange={(event) => escribir(event.target.value)} /></label>
      </header>
      {error ? <p className="cst-error" role="alert">{error} <button type="button" onClick={() => pedir((actual) => ({ ...actual, intento: actual.intento + 1 }))}><RefreshCw aria-hidden="true" />Reintentar</button></p> : null}
      {lista && !lista.total && pedido.q ? <p className="cst-vacia">Ninguna constancia coincide con «{pedido.q}».</p> : null}
      <ul>{lista?.items.map((item) => (
        <li key={item.id}>
          <span className="cst-cuando">{fechaCorta(item.fecha)}<small>{item.creada_por}</small></span>
          <span className="cst-quien"><b>{item.nombre}</b><small>{item.clave} · {item.barrio}</small></span>
          <span className="cst-para">{tipoDe(item.tipo).etiqueta}</span>
          <span className="cst-botones">
            <button type="button" disabled={saliendo} onClick={() => sacar(item, "imprimir")} title="Volver a imprimir" aria-label={`Volver a imprimir la constancia de ${item.nombre}`}><Printer aria-hidden="true" /></button>
            <button type="button" disabled={saliendo} onClick={() => sacar(item, "pdf")} title="Guardar PDF" aria-label={`Guardar en PDF la constancia de ${item.nombre}`}><FileDown aria-hidden="true" /></button>
          </span>
        </li>
      ))}</ul>
      {lista?.paginas > 1 ? <nav aria-label="Páginas de constancias">
        <button type="button" disabled={lista.pagina <= 1} onClick={() => pedir({ ...pedido, pagina: lista.pagina - 1 })}>Anterior</button>
        <span>{lista.pagina} de {lista.paginas}</span>
        <button type="button" disabled={lista.pagina >= lista.paginas} onClick={() => pedir({ ...pedido, pagina: lista.pagina + 1 })}>Siguiente</button>
      </nav> : null}
    </section>
  );
}

export default function Constancias({ apiFetch, claveInicial = "", preview = false }) {
  const [clave, escribirClave] = useState(claveInicial);
  const [nombre, escribirNombre] = useState("");
  const [barrio, escribirBarrio] = useState("");
  const [tipo, elegirTipo] = useState(TIPOS[0].codigo);
  const [fecha, elegirFecha] = useState(hoyHonduras);
  const [revision, guardarRevision] = useState(null); // { texto, ...respuesta } de la clave escrita
  const [confirmada, confirmar] = useState(false);
  const [error, avisar] = useState("");
  const [intento, reintentar] = useState(0);
  const [ocupado, ocupar] = useState("");
  const [lista, marcarLista] = useState(""); // aviso de que ya salió
  const [version, renovar] = useState(0);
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

  const datos = { clave: vigente?.clave || clave, nombre, barrio, tipo, fecha };
  const enContra = Boolean(vigente) && (vigente.cuentas.length > 0 || !vigente.padron_disponible);
  const puede = !preview && !ocupado && vigente && nombre.trim().length > 2 && barrio.trim().length > 2 && fecha && (!enContra || confirmada);
  const cambiar = (poner) => (event) => { poner(event.target.value); marcarLista(""); };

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
      renovar((n) => n + 1);
      try { await entregar(guardada, modo); marcarLista(modo === "pdf" ? "PDF guardado." : "Constancia lista para imprimir."); }
      catch { avisar("La constancia quedó guardada, pero no se pudo preparar la hoja. Sácala de la lista de abajo."); }
    } catch (fallo) { avisar(fallo.message); } finally { ocupar(""); }
  }

  function otra() {
    escribirClave(""); escribirNombre(""); escribirBarrio(""); elegirFecha(hoyHonduras());
    guardarRevision(null); confirmar(false); avisar(""); marcarLista(""); llenada.current = false;
    entrada.current?.focus();
  }

  return (
    <div className="cst">
      <h1>Constancias</h1>
      <div className="cst-mesa">
        <form onSubmit={(event) => { event.preventDefault(); extender("imprimir"); }}>
          <label className="cst-campo is-clave">Clave catastral
            <span><input ref={entrada} autoFocus autoComplete="off" spellCheck={false} maxLength={20} placeholder="113-101-19" value={clave} onChange={cambiar(escribirClave)} />
              {completa && !vigente && !error ? <LoaderCircle className="cst-gira" aria-label="Revisando la clave" /> : null}</span>
          </label>
          {vigente ? <Revision revision={vigente} confirmada={confirmada} confirmar={confirmar} /> : null}
          <div className="cst-grupo">
            <label className="cst-campo">Nombre<input autoComplete="off" spellCheck={false} maxLength={180} placeholder={clave ? "" : "También puedes buscar por nombre"} value={nombre} onFocus={() => { if (!clave.trim()) prepararConsulta(api); }} onChange={cambiar(escribirNombre)} /></label>
            {vigente?.nombres ? <NombresDeClave nombres={vigente.nombres} nombre={nombre} usar={(valor) => { escribirNombre(valor); marcarLista(""); }} /> : null}
            {clave.trim() ? null : <PrediosDe api={api} nombre={nombre} elegir={elegirPredio} />}
          </div>
          <label className="cst-campo">Barrio<input autoComplete="off" spellCheck={false} maxLength={180} value={barrio} onChange={cambiar(escribirBarrio)} /></label>
          <fieldset>
            <legend>¿Para qué es?</legend>
            {TIPOS.map(({ codigo, etiqueta }) => <label key={codigo}><input type="radio" name="tipo" value={codigo} checked={tipo === codigo} onChange={cambiar(elegirTipo)} />{etiqueta}</label>)}
          </fieldset>
          <label className="cst-campo is-fecha">Fecha<input type="date" required max={hoyHonduras()} value={fecha} onChange={cambiar(elegirFecha)} /></label>
          {error ? <p className="cst-error" role="alert">{error}{completa && !vigente ? <> <button type="button" onClick={() => { avisar(""); reintentar((n) => n + 1); }}><RefreshCw aria-hidden="true" />Reintentar</button></> : null}</p> : null}
          {preview ? <p className="cst-anterior">En la prueba de perfil se puede ver la hoja, pero no extenderla.</p> : null}
          <div className="cst-acciones">
            <button type="submit" className="is-principal" disabled={!puede}><Printer aria-hidden="true" />{ocupado === "imprimir" ? "Preparando…" : "Imprimir"}</button>
            <button type="button" disabled={!puede} onClick={() => extender("pdf")}><FileDown aria-hidden="true" />Guardar PDF</button>
            {clave || nombre ? <button type="button" onClick={otra}><FilePlus2 aria-hidden="true" />Nueva</button> : null}
          </div>
          <p className="cst-listo" role="status">{lista}</p>
        </form>
        <Hoja datos={datos} />
      </div>
      <Extendidas apiFetch={api} version={version} />
    </div>
  );
}
