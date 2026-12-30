import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, Building2, CalendarClock, CalendarDays, Check, CircleAlert, CircleCheck, CircleHelp, DropletOff, ClipboardPlus, FileCheck2, Copy, FileDown, Files, Info, Landmark, MessageCircle, MessageSquareWarning, Printer, Search, Truck, X, Zap } from "lucide-react";
import { SERVICE_COLUMNS } from "../requests/utils/serviceTable";
import { createReportId } from "../../utils/printDocument";
import { informeCuenta } from "./informeCuenta";
import { estadoSaldo, llaveBusqueda, montoTexto, partesMonto, reparto, sePuedeBuscar, textoFactura } from "./cuentaTextos";
import { consultar, prepararConsulta } from "./consultaRapida";
import SelloLineal from "./SelloLineal";
import GuiaDobleHoja from "./GuiaDobleHoja";
import "./buscarCuenta.css";


// Búsquedas de esta pestaña, en memoria: repetir una es instantáneo. Vencen al minuto
// para que el estado de la factura no quede viejo. Nada se guarda en el navegador.
const VIGENCIA_MS = 60_000;
const cache = new Map();
const recientes = [];
let ultima = { texto: "", datos: null, indice: 0 }; // al volver a Buscar clave sigue lo último

const guardado = (texto) => {
  const item = cache.get(llaveBusqueda(texto));
  return item && Date.now() - item.hora < VIGENCIA_MS ? item.datos : null;
};

const fechaLarga = new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Tegucigalpa" });
const actualizado = (fecha) => (fecha && Number.isFinite(Date.parse(fecha)) ? `actualizado el ${fechaLarga.format(new Date(fecha))}` : "sin fecha de actualización");

const nombreDe = (fila, porNombre) => (porNombre ? fila.alcaldia[0]?.nombre : (fila.aguas || fila.alcaldia[0])?.nombre) || "Titular sin registrar";

function Monto({ valor }) {
  const partes = partesMonto(valor);
  if (!partes) return <p className="bc-monto is-vacio">Sin dato</p>;
  return (
    <p className="bc-monto" aria-label={montoTexto(valor)}>
      <span className="bc-moneda" aria-hidden="true">{partes.negativo ? "−L" : "L"}</span>
      <span className="bc-entero" aria-hidden="true">{partes.entero}</span>
      <span className="bc-centavos" aria-hidden="true">.{partes.centavos}</span>
    </p>
  );
}

function Copiable({ etiqueta, valor }) {
  const [copiado, marcar] = useState(false);
  useEffect(() => {
    if (!copiado) return undefined;
    const reloj = setTimeout(() => marcar(false), 1400);
    return () => clearTimeout(reloj);
  }, [copiado]);
  const copiar = async () => {
    try { await navigator.clipboard.writeText(valor); marcar(true); } catch { /* sin permiso de portapapeles: no pasa nada */ }
  };
  return (
    <span className="bc-dato">
      {etiqueta} <b>{valor}</b>
      <button type="button" className="bc-copiar" onClick={copiar} aria-label={`Copiar ${etiqueta.toLowerCase()} ${valor}`} title={copiado ? "Copiado" : `Copiar ${etiqueta.toLowerCase()}`}>
        {copiado ? <Check aria-hidden="true" /> : <Copy aria-hidden="true" />}
      </button>
    </span>
  );
}

const ICONO_FACTURA = { ENTREGADA: CircleCheck, REENTREGADA: CircleCheck, SOBRANTE: CircleAlert, LOTE_ABIERTO: Truck, SIN_LOTE: CalendarClock, OTRO_DEPARTAMENTO: Building2 };

function Factura({ factura }) {
  const texto = textoFactura(factura);
  if (!texto) {
    return (
      <section className="bc-factura is-gris" aria-label="Factura del ciclo">
        <CircleHelp className="bc-factura-icono" aria-hidden="true" />
        <div><strong>Factura del ciclo</strong><p>No se pudo consultar el reparto. La búsqueda sigue funcionando.</p></div>
      </section>
    );
  }
  const Icono = ICONO_FACTURA[factura.estado] || CircleHelp;
  return (
    <section className={`bc-factura is-${texto.tono}`} aria-label="Factura del ciclo">
      <Icono className="bc-factura-icono" aria-hidden="true" />
      <div>
        <strong>{texto.titulo}</strong>
        <p>{texto.detalle}</p>
        {texto.ciclo ? <small>{texto.ciclo}</small> : null}
      </div>
    </section>
  );
}

function HojaAguas({ cuenta, fecha, corteTerceraEdad, acciones }) {
  const estado = estadoSaldo(cuenta.total);
  const partes = reparto(cuenta);
  const servicios = SERVICE_COLUMNS.filter(([clave]) => cuenta.servicios.includes(clave));
  return (
    <article className="bc-hoja" aria-labelledby="bc-titular">
      <header className="bc-cabeza">
        <div className="bc-quien">
          <h2 id="bc-titular">{cuenta.nombre || "Titular sin registrar"}</h2>
          <p>
            <Copiable etiqueta="Abonado" valor={cuenta.abonado} />
            <Copiable etiqueta="Clave" valor={cuenta.clave} />
            {cuenta.direccion ? <span className="bc-dato">{cuenta.direccion}</span> : null}
          </p>
        </div>
        {acciones}
      </header>
      <div className="bc-centro">
        <section className={`bc-saldo is-${estado}`} aria-label="Saldo en Aguas de Choluteca">
          <div className="bc-saldo-cabeza">
            <h3>{estado === "a-favor" ? "Saldo a favor" : estado === "al-dia" ? "Al día" : "Saldo total"}</h3>
            {cuenta.terceraEdad ? <span className="bc-timbre" key={cuenta.abonado}>Tercera edad</span> : null}
          </div>
          <Monto valor={cuenta.total == null ? null : Math.abs(cuenta.total)} />
          {partes ? (
            <div className="bc-barra" aria-hidden="true">
              <i className="is-capital" style={{ flexGrow: partes.capital }} />
              {partes.intereses > 0 ? <i className="is-intereses" style={{ flexGrow: partes.intereses }} /> : null}
            </div>
          ) : null}
          <dl className="bc-desglose">
            <div><dt><i className="is-capital" aria-hidden="true" />Capital</dt><dd>{montoTexto(cuenta.monto)}{partes ? <small>{partes.capital}%</small> : null}</dd></div>
            <div><dt><i className="is-intereses" aria-hidden="true" />Intereses</dt><dd>{montoTexto(cuenta.intereses)}{partes ? <small>{partes.intereses}%</small> : null}</dd></div>
          </dl>
        </section>
        <Factura factura={cuenta.factura} />
      </div>
      <footer className="bc-pie">
        <div className="bc-servicios">
          <h3>Servicios activos</h3>
          {servicios.length ? (
            <ul>{servicios.map(([clave, etiqueta]) => <li key={clave}><Check aria-hidden="true" />{etiqueta}</li>)}</ul>
          ) : <span className="bc-ninguno">Ninguno</span>}
        </div>
        <p><CalendarDays aria-hidden="true" />Padrón de Aguas {actualizado(fecha)}</p>
        {cuenta.terceraEdad ? <p><Info aria-hidden="true" />Tercera edad según el SIACH{corteTerceraEdad ? `, lista del ${fechaLarga.format(new Date(`${corteTerceraEdad}T12:00:00Z`))}` : ""}</p> : null}
      </footer>
    </article>
  );
}

function FranjaAlcaldia({ registros, fuente, soloLote, dentro = false }) {
  return (
    <section className={dentro ? "bc-alcaldia is-dentro" : "bc-alcaldia"} aria-labelledby="bc-alcaldia-titulo">
      <h3 id="bc-alcaldia-titulo"><Landmark aria-hidden="true" />Alcaldía Municipal</h3>
      <div className="bc-alcaldia-cuerpo">
        {registros.length ? registros.map((registro, i) => (
          <div className="bc-alcaldia-fila" key={`${registro.clave}-${i}`}>
            <div className="bc-alcaldia-quien">
              <strong>{registro.nombre || "Titular sin registrar"}</strong>
              <span>Clave {registro.clave}{registro.direccion ? ` · ${registro.direccion}` : ""}</span>
            </div>
            <dl>
              <div><dt>Último período pagado</dt><dd>{registro.periodo || "Sin dato"}</dd></div>
              {registro.total != null ? <div><dt>Saldo municipal</dt><dd>{montoTexto(registro.total)}</dd></div> : null}
            </dl>
          </div>
        )) : <p className="bc-alcaldia-vacio">{fuente.disponible ? "Sin coincidencia en el padrón municipal." : "El padrón municipal no está disponible."}</p>}
        {soloLote && registros.length ? <p className="bc-lote"><Info aria-hidden="true" />Solo coincide el lote: estos datos son del predio completo.</p> : null}
      </div>
      <p className="bc-alcaldia-fecha">Padrón municipal {actualizado(fuente.fecha)}</p>
    </section>
  );
}

// Clave que solo está en el padrón municipal: la misma hoja, con el saldo municipal
// en grande y la Alcaldía dentro, bajo un filete.
function HojaSoloAlcaldia({ fila, datos, acciones }) {
  const principal = fila.alcaldia[0];
  return (
    <article className="bc-hoja is-sin-aguas" aria-labelledby="bc-titular">
      <header className="bc-cabeza">
        <div className="bc-quien">
          <h2 id="bc-titular">{principal?.nombre || "Titular sin registrar"}</h2>
          <p><span className="bc-dato">Clave <b>{principal?.clave}</b></span>{principal?.direccion ? <span className="bc-dato">{principal.direccion}</span> : null}</p>
        </div>
        {acciones}
      </header>
      <div className="bc-centro">
        <section className="bc-saldo" aria-label="Saldo municipal">
          <h3>Saldo municipal</h3>
          {principal?.total != null ? <Monto valor={principal.total} /> : <p className="bc-monto is-vacio">Sin dato</p>}
        </section>
        <section className="bc-factura is-gris" aria-label="Aguas de Choluteca">
          <DropletOff className="bc-factura-icono" aria-hidden="true" />
          <div>
            <strong>Sin cuenta en Aguas de Choluteca</strong>
            <p>{datos.aguas.disponible ? "Esta clave solo está en el padrón municipal." : "El padrón de Aguas no está disponible ahora."}</p>
          </div>
        </section>
      </div>
      <FranjaAlcaldia registros={fila.alcaldia} fuente={datos.alcaldia} soloLote={fila.soloLote} dentro />
    </article>
  );
}

export default function BuscarCuenta({ apiFetch, puedeImprimir, onNuevaInspeccion, onConstancia, onReclamo }) {
  const [texto, escribir] = useState(ultima.texto);
  const [datos, mostrar] = useState(ultima.datos);
  const [indice, elegir] = useState(ultima.indice);
  const [mensaje, avisar] = useState("");
  const [buscando, marcarBuscando] = useState(false);
  const [lento, marcarLento] = useState(false);
  const [seleccion, seleccionar] = useState([]);
  const [generando, preparar] = useState(false);
  const [adjuntar, manual] = useState(false);
  const [, redibujar] = useState(0);
  const [busquedas, contar] = useState(0); // cada una da una vuelta naranja al sello
  const [demora, medir] = useState(null); // milisegundos de la última respuesta; 0 = ya estaba en memoria
  const input = useRef(null);
  const solicitud = useRef(null);
  const reloj = useRef(null);
  const lista = useRef(null);

  useEffect(() => { ultima = { texto, datos, indice }; }, [texto, datos, indice]);
  useEffect(() => () => { clearTimeout(reloj.current); solicitud.current?.abort(); }, []);
  // Permiso y conexión listos antes de escribir, y otra vez al volver a la ventana.
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;
  useEffect(() => {
    const preparar = () => prepararConsulta(pedir.current);
    preparar();
    window.addEventListener("focus", preparar);
    return () => window.removeEventListener("focus", preparar);
  }, []);
  // La línea de "buscando" solo aparece si la respuesta tarda: así no parpadea.
  useEffect(() => {
    if (!buscando) { marcarLento(false); return undefined; }
    const espera = setTimeout(() => marcarLento(true), 160);
    return () => clearTimeout(espera);
  }, [buscando]);

  const aplicar = (data, valor) => {
    elegir(0);
    mostrar(data);
    manual(false);
    avisar(data.resultados.length ? "" : !data.aguas.disponible || !data.alcaldia.disponible
      ? "Sin resultados. Al menos uno de los padrones no está disponible."
      : data.porNombre ? "No encontramos ese nombre en Alcaldía." : "No encontramos esa clave ni ese abonado.");
    if (data.resultados.length) {
      const llave = llaveBusqueda(valor);
      const previo = recientes.findIndex((item) => item.llave === llave);
      if (previo >= 0) recientes.splice(previo, 1);
      recientes.unshift({ llave, texto: valor.trim(), nombre: nombreDe(data.resultados[0], data.porNombre) });
      recientes.length = Math.min(recientes.length, 6);
    }
  };

  async function buscar(valor) {
    clearTimeout(reloj.current);
    solicitud.current?.abort();
    const q = valor.trim();
    if (!q) { input.current?.focus(); return; }
    contar((n) => n + 1);
    const enMemoria = guardado(q);
    if (enMemoria) { marcarBuscando(false); medir(0); aplicar(enMemoria, q); return; }
    const control = new AbortController();
    solicitud.current = control;
    marcarBuscando(true);
    const inicio = performance.now();
    try {
      const respuesta = await consultar(apiFetch, q, control.signal);
      const data = await respuesta.json();
      if (control.signal.aborted) return;
      if (!respuesta.ok) throw new Error(data.message || "No se pudo consultar la cuenta.");
      cache.set(llaveBusqueda(q), { hora: Date.now(), datos: data });
      if (cache.size > 80) cache.delete(cache.keys().next().value);
      medir(Math.max(performance.now() - inicio, 10));
      aplicar(data, q);
    } catch (error) {
      if (control.signal.aborted) return;
      mostrar(null);
      avisar(error.message || "No se pudo consultar. Intenta de nuevo.");
    } finally {
      if (solicitud.current === control) marcarBuscando(false);
    }
  }

  // Mientras se escribe, lo anterior se queda (atenuado) hasta que llega lo nuevo.
  function cambiar(valor) {
    clearTimeout(reloj.current);
    escribir(valor);
    avisar("");
    solicitud.current?.abort();
    if (!sePuedeBuscar(valor)) {
      marcarBuscando(false);
      mostrar(null);
      return;
    }
    if (guardado(valor)) { buscar(valor); return; }
    marcarBuscando(true);
    reloj.current = setTimeout(() => buscar(valor), /^\s*\d/.test(valor) ? 90 : 160);
  }

  function limpiar() { cambiar(""); input.current?.focus(); }
  function limpiarRecientes() {
    recientes.length = 0;
    redibujar((n) => n + 1);
    input.current?.focus();
  }

  const resultados = datos?.resultados || [];
  const fila = resultados[indice] || null;

  function mover(paso) {
    if (resultados.length < 2) return;
    const siguiente = Math.min(Math.max(indice + paso, 0), resultados.length - 1);
    elegir(siguiente);
    manual(false);
    lista.current?.querySelectorAll("button")[siguiente]?.scrollIntoView({ block: "nearest" });
  }

  const baseActual = fila?.aguas || fila?.alcaldia[0];
  const idActual = fila?.aguas
    ? "agua-" + baseActual.abonado + "-" + baseActual.clave
    : "municipio-" + baseActual?.clave + "-" + baseActual?.nombre;
  const incluida = seleccion.some(item => item.id === idActual);

  function agregar() {
    if (!fila || buscando || incluida || seleccion.length >= 2) return;
    seleccionar([...seleccion, { id: idActual, fila, aguas: datos.aguas, alcaldia: datos.alcaldia }]);
    if (!seleccion.length) input.current?.focus();
  }

  async function salida(modo, doble = false) {
    try {
      manual(false);
      const reportId = createReportId();
      const documento = doble ? {
        reportId, titulo: "Consulta doble",
        nombre: seleccion.map(item => item.fila.aguas?.abonado || item.fila.alcaldia[0].clave).join(" y "),
        cuentas: seleccion.map(item => informeCuenta(item.fila, item, reportId))
      } : informeCuenta(fila, datos, reportId);
      preparar(true);
      const { estadoCuenta } = await import("../requests/estadoCuenta/estadoCuentaPdf");
      manual(await estadoCuenta(documento, modo) === "adjuntar");
    } catch (error) { avisar(error.message); } finally { preparar(false); }
  }

  // La constancia dice que la clave no tiene servicios ni saldo, o que sí tiene agua: solo se ofrece si es cierto.
  const sinServicios = fila && !(fila.aguas && (fila.aguas.servicios.length || fila.aguas.total > 0));

  const conAgua = fila?.aguas?.clave && fila.aguas.servicios.includes("agua");

  const acciones = fila && puedeImprimir ? (
    <div className="bc-acciones">
      {fila.aguas && onNuevaInspeccion ? <button type="button" className="is-principal" onClick={() => onNuevaInspeccion(fila.aguas)}><ClipboardPlus aria-hidden="true" />Nueva inspección</button> : null}
      {fila.aguas && onReclamo ? <button type="button" onClick={() => onReclamo(fila.aguas)}><MessageSquareWarning aria-hidden="true" />Reclamo</button> : null}
      {sinServicios && onConstancia ? <button type="button" className={fila.aguas ? undefined : "is-principal"} onClick={() => onConstancia(baseActual.clave)}><FileCheck2 aria-hidden="true" />Constancia</button> : null}
      {conAgua && onConstancia ? <button type="button" onClick={() => onConstancia(fila.aguas.clave, "CON_AGUA")}><FileCheck2 aria-hidden="true" />Constancia</button> : null}
      {seleccion.length < 2 && <button type="button" className="bc-agregar" disabled={buscando || incluida} onClick={agregar}>
        <Files aria-hidden="true" />{incluida ? "En la hoja" : seleccion.length ? "Añadir segunda" : "Dos por hoja"}
      </button>}
      <button type="button" disabled={generando} onClick={() => salida("imprimir")}><Printer aria-hidden="true" />Imprimir</button>
      <button type="button" disabled={generando} onClick={() => salida("pdf")}><FileDown aria-hidden="true" />PDF</button>
      <button type="button" disabled={generando} onClick={() => salida("whatsapp")}><MessageCircle aria-hidden="true" />WhatsApp</button>
    </div>
  ) : null;

  const ayuda = mensaje || (datos?.hayMas ? "Se muestran las primeras 50. Agrega otro apellido para precisar." : "");

  return (
    <div className="bc">
      <div className="bc-fondo"><SelloLineal className="bc-fondo-sello" /></div>
      <div className="bc-buscador">
        <SelloLineal busquedas={busquedas} esperando={lento} />
        <h1>Buscar clave</h1>
        <form role="search" className={lento ? "is-buscando" : ""} onSubmit={(event) => { event.preventDefault(); buscar(texto); }}>
          <Search className="bc-lupa" aria-hidden="true" />
          <input
            ref={input}
            autoFocus
            autoComplete="off"
            spellCheck={false}
            maxLength={100}
            enterKeyHint="search"
            aria-label="Clave catastral, abonado o nombre en Alcaldía"
            aria-controls={resultados.length > 1 ? "bc-coincidencias" : undefined}
            placeholder="Buscar clave, abonado o nombre"
            value={texto}
            onChange={(event) => cambiar(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Escape") limpiar();
              else if (event.key === "ArrowDown") { event.preventDefault(); mover(1); }
              else if (event.key === "ArrowUp") { event.preventDefault(); mover(-1); }
            }}
            onFocus={(event) => event.target.select()}
          />
          {fila && !buscando && demora != null && demora < 1000 ? (
            <span className="bc-rapidez" title="Tiempo de respuesta de la búsqueda"><Zap aria-hidden="true" />{demora ? `${(demora / 1000).toFixed(2)} s` : "al instante"}</span>
          ) : null}
          {texto ? <button type="button" className="bc-limpiar" onClick={limpiar} title="Limpiar (Esc)" aria-label="Limpiar"><X aria-hidden="true" /></button> : null}
          <span className="bc-progreso" aria-hidden="true" />
        </form>
      </div>
      <p className="bc-ayuda" role="status">{ayuda}</p>
      {adjuntar ? <p className="bc-ayuda">Adjunta el PDF descargado en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</p> : null}

      {puedeImprimir && seleccion.length > 0 && (
        <section className="bc-doble" aria-label="Dos consultas por hoja" aria-live="polite">
          {seleccion.map(({ id, fila: cuenta }, i) => (
            <div key={id} className="bc-elegida">
              <b>{i + 1}</b>
              <span><strong>{nombreDe(cuenta, false)}</strong>
                {cuenta.aguas ? "Abonado " + cuenta.aguas.abonado + " · " : "Alcaldía · "}
                {(cuenta.aguas || cuenta.alcaldia[0]).clave}
              </span>
              <button type="button" onClick={() => seleccionar(seleccion.filter(item => item.id !== id))}
                aria-label={"Quitar " + nombreDe(cuenta, false)}><X size={17} /></button>
            </div>
          ))}
          {seleccion.length === 1 ? <span>Busca la otra cuenta y toca «Añadir segunda».</span> :
            <div className="bc-acciones">
              <button type="button" disabled={generando} className="is-principal" onClick={() => salida("imprimir", true)}><Printer />Imprimir ambas</button>
              <button type="button" disabled={generando} onClick={() => salida("pdf", true)}><FileDown />PDF doble</button>
            </div>}
        </section>
      )}

      {!datos && !texto && !mensaje ? (
        <div className="bc-inicio">
          <p>Escribe una clave catastral (<span className="bc-ejemplo">05-13-05-01</span>), un número de abonado o el nombre del titular en Alcaldía.</p>
          {recientes.length ? (
            <div className="bc-recientes">
              <div className="bc-recientes-cabeza">
                <h2>Búsquedas recientes</h2>
                <button type="button" className="bc-enlace" onClick={limpiarRecientes} aria-label="Limpiar búsquedas recientes">Limpiar</button>
              </div>
              <ul>{recientes.map((item) => <li key={item.llave}><button type="button" onClick={() => { escribir(item.texto); buscar(item.texto); }}><b>{item.texto}</b><span>{item.nombre}</span><ArrowRight aria-hidden="true" /></button></li>)}</ul>
            </div>
          ) : null}
          {puedeImprimir ? <GuiaDobleHoja /> : null}
        </div>
      ) : null}

      {fila ? (
        <div className={`bc-resultado${resultados.length > 1 ? " con-lista" : ""}${buscando ? " is-buscando" : ""}`} aria-busy={buscando}>
          {resultados.length > 1 ? (
            <nav className="bc-coincidencias" id="bc-coincidencias" aria-label="Coincidencias">
              <div className="bc-coincidencias-cabeza">
                <h3>{resultados.length} coincidencias</h3>
                <p><kbd aria-label="Flecha arriba"><ArrowUp aria-hidden="true" /></kbd><kbd aria-label="Flecha abajo"><ArrowDown aria-hidden="true" /></kbd> para recorrerlas</p>
              </div>
              <ul ref={lista}>
                {resultados.map((resultado, i) => {
                  const base = resultado.aguas || resultado.alcaldia[0];
                  return (
                    <li key={`${base?.clave}-${resultado.aguas?.abonado || i}`}>
                      <button type="button" aria-current={i === indice ? "true" : undefined} onClick={() => { elegir(i); manual(false); }}>
                        <strong>{nombreDe(resultado, datos.porNombre)}</strong>
                        <span>{base?.clave}{resultado.aguas ? ` · Abonado ${resultado.aguas.abonado}` : " · Solo Alcaldía"}</span>
                        {resultado.aguas?.terceraEdad ? <span className="is-tercera-edad">Tercera edad</span> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </nav>
          ) : null}
          <div className="bc-cuenta">
            {fila.aguas ? <>
              <HojaAguas cuenta={fila.aguas} fecha={datos.aguas.fecha} corteTerceraEdad={datos.corteTerceraEdad} acciones={acciones} />
              <FranjaAlcaldia registros={fila.alcaldia} fuente={datos.alcaldia} soloLote={fila.soloLote} />
            </> : <HojaSoloAlcaldia fila={fila} datos={datos} acciones={acciones} />}
          </div>
        </div>
      ) : null}
    </div>
  );
}
