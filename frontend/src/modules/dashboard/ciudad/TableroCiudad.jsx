import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@fontsource-variable/figtree";
import { Icon } from "../../../components/Icon";
import TarjetaTiempos from "../../midia/TarjetaTiempos";
import { filaDeTecnico } from "../../midia/miDiaDatos.js";
import { useMapaOperaciones } from "../../operaciones/useMapaOperaciones";
import { juntarPendientes } from "../areasDatos.js";
import { severidadAviso } from "../dashboardSelectors";
import { lotePendienteDe, useLotesComparacion } from "../LotesCambios";
import { useCortes } from "../useCortes";
import { useSondeo } from "../useSondeo";
import {
  areasDe, armarBarrios, armarVista, cambioDe, contar, cortesDeCiudad, css, entero, fechaCorta, fechaLarga,
  leerCiudad, lempiras, SIN_DATO, textoEntrega, VISTAS
} from "./ciudadDatos.js";
import { crearLienzo } from "./lienzoCiudad.js";
import "./ciudad.css";

const DetalleCartera = lazy(() => import("./DetalleCartera"));
const OCULTA_KEY = "aguas.dashboard.mora-oculta";
const VISTA_KEY = "aguas.dashboard.ciudad-vista";
const CADA_CORTE_MS = 1150;
const leer = (clave) => { try { return window.localStorage.getItem(clave); } catch { return null; } };
const guardar = (clave, valor) => { try { window.localStorage.setItem(clave, valor); } catch { /* vale para esta visita */ } };
// Ya se ven levantados en su barrio: abajo solo va lo que no tiene lugar en el plano.
const EN_EL_PLANO = new Set(["op-fichas", "op-inspecciones"]);

// La geometría se pide una vez por sesión; el navegador la guarda un día.
function useGeometria(pedir, memoria) {
  const [estado, setEstado] = useState(() => ({ datos: memoria?.ciudad || null, fallo: false }));
  const ref = useRef(pedir);
  ref.current = pedir;
  const cargar = useCallback(async () => {
    setEstado((actual) => ({ ...actual, fallo: false }));
    try {
      const datos = await ref.current();
      if (memoria) memoria.ciudad = datos;
      setEstado({ datos, fallo: false });
    } catch {
      setEstado({ datos: null, fallo: true });
    }
  }, [memoria]);
  useEffect(() => { if (!estado.datos && ref.current) cargar(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return { ...estado, cargar };
}

const Muestra = ({ color }) => <i className="tc-muestra" style={{ background: css(color) }} aria-hidden="true" />;

function Linea({ barrio, t }) {
  const puntos = barrio.saldos.map((valor, i) => ({ valor, i })).filter((p) => p.valor != null);
  if (puntos.length < 2) return null;
  const valores = puntos.map((p) => p.valor);
  const [min, max] = [Math.min(...valores), Math.max(...valores)];
  const lugar = (p) => [(p.i / (barrio.saldos.length - 1)) * 264 + 4, 52 - ((p.valor - min) / (max - min || 1)) * 44].map((n) => n.toFixed(1));
  const actual = puntos.find((p) => p.i === t);
  return <svg className="tc-linea" viewBox="0 0 272 60" role="img" aria-label="Mora del barrio en cada corte">
    <polyline points={puntos.map((p) => lugar(p).join(",")).join(" ")} />
    {actual ? <circle cx={lugar(actual)[0]} cy={lugar(actual)[1]} r="4" /> : null}
  </svg>;
}

function FichaBarrio({ barrio, t, cortes, monto, volver, abrir }) {
  const cambio = cambioDe(barrio, t);
  const saldo = barrio.saldos[t];
  const { entrega } = barrio;
  return <>
    <button type="button" className="tc-volver" onClick={volver}>← Toda la ciudad</button>
    <h2>{barrio.nombre}</h2>
    {saldo != null ? <>
      <p className="tc-saldo">{monto(saldo)}</p>
      <p className="tc-nota">en mora al {fechaLarga(cortes[t].dia)}. {cambio ? <b className={cambio < 0 ? "is-baja" : "is-sube"}>{cambio < 0 ? "Bajó" : "Subió"} {monto(cambio)}</b> : t ? "Sin cambio que comparar." : null}</p>
      <Linea barrio={barrio} t={t} />
    </> : null}
    <ul className="tc-datos">
      {saldo != null ? <>
        <li>Cuentas<b>{entero(barrio.cuentas[t])}</b></li>
        <li>En mora<b>{entero(barrio.mora[t])} ({Math.round((barrio.mora[t] / (barrio.cuentas[t] || 1)) * 100)} %)</b></li>
      </> : null}
      <li>Facturas<b>{textoEntrega(entrega)}{entrega ? `, ${entrega.nombre}` : ""}{entrega?.entregadas ? <small>{contar(entrega.entregadas, "entregada", "entregadas")}</small> : null}</b></li>
    </ul>
    {!barrio.ancho && barrio.k !== "n:Sin barrio" ? <p className="tc-nota">El plano todavía no tiene dibujado este barrio.</p> : null}
    {barrio.pendientes.length ? <ul className="tc-pendientes">
      {barrio.pendientes.map((p, i) => <li key={i}><button type="button" onClick={() => abrir(p.destino)}>
        <span>{p.texto}<small>{contar(p.dias, "día", "días")}{p.tipo === "fichas" ? (p.dias === 1 ? " hábil" : " hábiles") : ""}</small></span><Icon name="chevronRight" />
      </button></li>)}
    </ul> : null}
    {barrio.padron ? <button type="button" className="tc-accion" onClick={() => abrir({ cobranza: barrio.padron })}>Ver sus cuentas en Cobranza</button> : null}
    {entrega?.lote ? <button type="button" className="tc-accion is-segunda" onClick={() => abrir({ view: "entregas", hash: `entregas/lotes?lote=${Number(entrega.lote)}` })}>Abrir su último lote</button> : null}
  </>;
}

function Cortes({ cortes, t, monto, corriendo, alternar, elegir }) {
  const cambios = cortes.map((corte, i) => (i ? corte.total - cortes[i - 1].total : 0));
  const mayor = Math.max(1, ...cambios.map(Math.abs));
  const ultimo = cortes.length - 1;
  return <div className="tc-tiempo">
    <button type="button" className="tc-play" onClick={alternar} aria-label={corriendo ? "Pausar" : `Ver los cortes desde el ${fechaLarga(cortes[0].dia)}`}>
      <svg viewBox="0 0 20 20" aria-hidden="true"><path d={corriendo ? "M4 3h4v14H4zM12 3h4v14h-4z" : "M5 2.500v15l12-7.500z"} /></svg>
    </button>
    <div className="tc-barras" role="group" aria-label="Cambio de la mora en cada corte">
      {cortes.map((corte, i) => {
        if (!i) return null;
        const x = cambios[i];
        const texto = `${fechaLarga(corte.dia)}: ${x < 0 ? "bajó" : "subió"} ${monto(x)}`;
        return <button type="button" key={corte.dia} aria-pressed={i === t} aria-label={texto} title={texto} onClick={() => elegir(i)}>
          <i className={x < 0 ? "is-baja" : "is-sube"} style={{ height: Math.max(2, (Math.abs(x) / mayor) * 34) }} />
          <small className={(ultimo - i) % Math.ceil(ultimo / 7) ? "is-extra" : ""}>{fechaCorta(corte.dia)}</small>
        </button>;
      })}
    </div>
  </div>;
}

export default function TableroCiudad({ model }) {
  const memoria = model.cacheCortes;
  const estadoCortes = useCortes(model);
  const geometria = useGeometria(model.fetchCiudad, memoria);
  const avance = useSondeo(model.fetchAvanceEntregas, { memoria, clave: "avance" });
  const reclamos = useSondeo(model.fetchReclamos, { memoria, clave: "reclamos" });
  const operaciones = useMapaOperaciones({ apiFetch: model.apiFetch, onGo: model.navigate, activo: Boolean(model.apiFetch), memoria });
  const lotes = useLotesComparacion(model.fetchLotesComparacion, model.padronTotals?.updatedAt || "", memoria);

  const [vista, setVista] = useState(() => (VISTAS.some(([clave]) => clave === leer(VISTA_KEY)) ? leer(VISTA_KEY) : "movimiento"));
  const [corteElegido, setCorte] = useState(null); // null = el último, también cuando llega uno nuevo
  const [elegido, setElegido] = useState(null);
  const [tecnico, setTecnico] = useState(null);
  const [tiempos, setTiempos] = useState(false);
  const [corriendo, setCorriendo] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  const [oculto, setOculto] = useState(() => leer(OCULTA_KEY) === "1");
  const [detalle, setDetalle] = useState(false);
  const monto = useMemo(() => (oculto ? () => "L •••" : lempiras), [oculto]);

  const cortes = useMemo(() => cortesDeCiudad(estadoCortes.lista), [estadoCortes.lista]);
  const ultimo = Math.max(0, cortes.length - 1);
  const conTiempo = vista === "movimiento" || vista === "deuda";
  const t = conTiempo && corteElegido != null ? Math.min(corteElegido, ultimo) : ultimo;
  const areas = useMemo(() => areasDe(geometria.datos?.m), [geometria.datos]);
  const { fuentes } = operaciones;
  const barrios = useMemo(() => armarBarrios({
    cortes, areas, avance: avance.datos, fichas: fuentes?.fichas?.vencidas, reclamos: reclamos.datos?.abiertos, inspecciones: fuentes?.inspecciones?.bandeja
  }), [cortes, areas, avance.datos, reclamos.datos, fuentes]);
  const cual = useMemo(() => armarVista({ vista, t, barrios, tecnico, monto }), [vista, t, barrios, tecnico, monto]);
  const orden = useMemo(() => barrios.filter((b) => cual.peso(b) > 0).sort((a, b) => cual.peso(b) - cual.peso(a)), [barrios, cual]);
  const sinRespuesta = [...operaciones.fallas, reclamos.fallo && "Reclamos", avance.fallo && "Entregas"].filter((nombre, i, lista) => nombre && lista.indexOf(nombre) === i);
  const consultando = !fuentes || (!reclamos.datos && !reclamos.fallo);
  const { titulo, detalle: explicacion } = leerCiudad({ vista, t, cortes, barrios, avance: avance.datos, tecnico, monto, cargando: Boolean(estadoCortes.cargando), consultando, sinRespuesta });
  const barrio = barrios.find((b) => b.k === elegido) || null;

  // ── El lienzo ──
  const escena = useRef(null);
  const canvas = useRef(null);
  const cabeza = useRef(null);
  const panel = useRef(null);
  const pie = useRef(null);
  const lienzo = useRef(null);
  const desdeCiudad = useRef(false);
  const conocidos = useRef(new Set());
  conocidos.current = new Set(barrios.map((b) => b.k));
  useEffect(() => {
    if (!geometria.datos) return undefined;
    const marco = escena.current;
    const nuevo = crearLienzo({
      canvas: canvas.current, marco, geometria: geometria.datos,
      obstaculos: () => [cabeza, panel, pie].map((ref) => ref.current?.getBoundingClientRect()).filter(Boolean),
      alElegir: (k) => { setCorriendo(false); desdeCiudad.current = true; setElegido(k && conocidos.current.has(k) ? k : null); }
    });
    lienzo.current = nuevo;
    const medir = () => {
      const { width: ancho, height: alto } = marco.getBoundingClientRect();
      if (!ancho || !alto) return;
      const suelto = getComputedStyle(cabeza.current).position !== "absolute";
      const lado = suelto ? 0 : panel.current.offsetWidth + 24;
      nuevo.medir({
        ancho, alto, rotulosMax: suelto ? 3 : 6,
        libre: suelto ? { x: ancho / 2, y: alto * 0.56, ancho, alto } : { x: (ancho - lado) / 2 + 20, y: alto * 0.45, ancho: (ancho - lado) / 1.1, alto: alto - 210, barrio: [ancho * 0.08, alto * 0.14] }
      });
    };
    const observador = new ResizeObserver(medir);
    observador.observe(marco);
    medir();
    return () => { observador.disconnect(); nuevo.destruir(); lienzo.current = null; };
  }, [geometria.datos]);
  useEffect(() => {
    const porCodigo = new Map(barrios.map((b) => [b.k, b]));
    lienzo.current?.mostrar({
      formas: new Map(barrios.filter((b) => b.ancho).map((b) => [b.k, cual.forma(b)])),
      rotulos: orden.filter((b) => b.ancho).slice(0, 14),
      texto: (k) => { const b = porCodigo.get(k); return b ? [b.nombre, cual.texto(b)] : null; }
    });
  }, [geometria.datos, barrios, cual, orden]);
  useEffect(() => { lienzo.current?.elegir(barrio?.ancho ? barrio.k : null); }, [geometria.datos, barrio?.k, barrio?.ancho]);

  // Al abrir o cerrar un barrio desde el panel, el foco no se pierde con el botón que ya no está.
  const antes = useRef(null);
  useEffect(() => {
    if (antes.current !== elegido && panel.current && (document.activeElement === document.body || panel.current.contains(document.activeElement))) panel.current.focus({ preventScroll: true });
    antes.current = elegido;
    // En el teléfono la ficha queda debajo de la ciudad: se sube lo justo para verla.
    if (elegido && desdeCiudad.current && getComputedStyle(cabeza.current).position !== "absolute") {
      panel.current?.scrollIntoView({ block: "nearest", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
    }
    desdeCiudad.current = false;
  }, [elegido]);
  useEffect(() => {
    if (!elegido) return undefined;
    const cerrar = (event) => { if (event.key === "Escape" && !event.defaultPrevented && !document.querySelector("dialog[open], [role=dialog]")) setElegido(null); };
    document.addEventListener("keydown", cerrar);
    return () => document.removeEventListener("keydown", cerrar);
  }, [elegido]);

  // ── Los cortes, uno tras otro ──
  useEffect(() => {
    if (!corriendo) return undefined;
    if (t >= ultimo) { setCorriendo(false); setCorte(null); return undefined; }
    const reloj = window.setTimeout(() => setCorte(t + 1), CADA_CORTE_MS);
    return () => window.clearTimeout(reloj);
  }, [corriendo, t, ultimo]);
  const alternar = () => {
    if (corriendo) return setCorriendo(false);
    setElegido(null);
    if (t >= ultimo) setCorte(1);
    setCorriendo(true);
  };

  const cambiarVista = (clave) => { setVista(clave); setElegido(null); setTecnico(null); setCorriendo(false); guardar(VISTA_KEY, clave); };
  const cambiarOculto = () => { guardar(OCULTA_KEY, oculto ? "0" : "1"); setOculto(!oculto); };
  const abrir = (destino) => {
    if (destino.cobranza) return model.abrirMenu("cobranza", { barrio: destino.cobranza });
    if (destino.reclamo) return model.abrirReclamo(destino.reclamo);
    return operaciones.ir(destino);
  };
  const abrirAviso = ({ destino, aviso }) => {
    if (destino) return operaciones.ir(destino);
    if (aviso.filter) sessionStorage.setItem("aguas.clandestinos.focus", aviso.filter);
    return model.navigate(aviso.actionView);
  };

  // ── Lo que no tiene lugar en el plano ──
  const pendienteLote = lotePendienteDe(lotes.data);
  const sueltos = juntarPendientes({
    cuellos: operaciones.mapa.cuellos,
    avisos: [
      ...(model.attention || []).map((item) => ({ ...item, severidad: severidadAviso(item) })),
      ...(pendienteLote ? [{ key: "lote-pendiente", severidad: 2, title: `Lote ${pendienteLote.codigo} recibido sin aplicar`, detail: `${contar(pendienteLote.nuevos, "cuenta nueva", "cuentas nuevas")}, ${entero(pendienteLote.modificados)} con cambios`, actionView: "importacion", actionLabel: "Revisar lote" }] : [])
    ]
  }).filter((item) => !EN_EL_PLANO.has(item.key));
  const tecnicos = useMemo(() => {
    const vistos = new Map();
    for (const b of barrios) if (b.entrega && !vistos.has(b.entrega.tecnico)) vistos.set(b.entrega.tecnico, b.entrega.nombre);
    return [...vistos].sort((a, b) => a[1].localeCompare(b[1], "es"));
  }, [barrios]);
  const filaTiempos = tecnico ? filaDeTecnico(avance.datos, tecnico) : null;
  const sinDibujar = orden.filter((b) => !b.ancho && b.k !== "n:Sin barrio");
  const hora = model.lastUpdatedAt ? new Date(model.lastUpdatedAt).toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit", timeZone: "America/Tegucigalpa" }) : "";
  const actualizar = () => { model.refresh(); operaciones.cargar({ silent: true }); if (geometria.fallo) geometria.cargar(); };
  const buscar = (event) => {
    setBusqueda(event.target.value);
    const b = barrios.find((item) => item.nombre === event.target.value);
    if (b) { setBusqueda(""); setCorriendo(false); setElegido(b.k); }
  };

  return <main className="tc">
    <div className="tc-marco">
      <div className="tc-escena" ref={escena}>
        <canvas ref={canvas} role="img" aria-label="Choluteca por manzanas. La lista de barrios trae los mismos datos." />
        {geometria.datos ? null : <p className="tc-aviso" role="status">{geometria.fallo ? <>No se pudo cargar el plano de la ciudad. <button type="button" onClick={geometria.cargar}>Reintentar</button></> : "Dibujando la ciudad…"}</p>}
      </div>

      <header className="tc-cabeza" ref={cabeza}>
        <div className="tc-vistas" role="group" aria-label="Qué mostrar en la ciudad">
          {VISTAS.map(([clave, nombre]) => <button type="button" key={clave} aria-pressed={vista === clave} onClick={() => cambiarVista(clave)}>{nombre}</button>)}
        </div>
        <div aria-live={corriendo ? "off" : "polite"}>
          <h1>{titulo}</h1>
          <p className="tc-explica">{explicacion}</p>
        </div>
        <ul className="tc-leyenda" aria-label="Qué significa cada color">{cual.leyenda.map(([texto, color]) => <li key={texto}><Muestra color={color} />{texto}</li>)}</ul>
      </header>

      <section className="tc-panel" ref={panel} tabIndex={-1} aria-label={barrio ? barrio.nombre : cual.titulo}>
        {barrio ? <FichaBarrio barrio={barrio} t={t} cortes={cortes} monto={monto} volver={() => setElegido(null)} abrir={abrir} /> : <>
          <h2>{cual.titulo}</h2>
          {orden.length ? <ol className="tc-lista">
            {orden.slice(0, 6).map((b) => <li key={b.k}>
              <button type="button" onClick={() => { setCorriendo(false); setElegido(b.k); }} onPointerEnter={() => lienzo.current?.senalar(b.k)} onPointerLeave={() => lienzo.current?.senalar(null)}>
                <Muestra color={cual.forma(b)[1] || SIN_DATO} />
                <b>{b.nombre}{vista === "pendientes" ? <small>{cual.texto(b)}</small> : vista === "entregas" && !tecnico ? <small>{b.entrega.nombre}</small> : null}</b>
                <span>{cual.cifra(b)}</span>
              </button>
            </li>)}
          </ol> : <p className="tc-nota">{vista === "pendientes" ? (consultando ? "Cargando…" : sinRespuesta.length ? "Falta la respuesta de algunas áreas." : "Ningún barrio tiene algo atrasado.") : vista === "entregas" && avance.datos ? "No falta ningún barrio." : estadoCortes.cargando ? "Cargando…" : "Sin datos todavía."}</p>}
          {vista !== "pendientes" && sinDibujar.length ? <p className="tc-nota is-aparte">{sinDibujar.length === 1 ? `${sinDibujar[0].nombre} no está dibujado en el plano.` : `${entero(sinDibujar.length)} de estos barrios no están dibujados en el plano. El mayor es ${sinDibujar[0].nombre}.`}</p> : null}
          {vista === "pendientes" && sueltos.length ? <>
            <h3>Sin lugar en el plano</h3>
            <ul className="tc-pendientes">
              {sueltos.map((item) => <li key={item.key}><button type="button" onClick={() => abrirAviso(item)}>
                <span>{item.cifra != null ? `${item.texto}: ${entero(item.cifra)}` : item.texto}<small>{item.accion}</small></span><Icon name="chevronRight" />
              </button></li>)}
            </ul>
          </> : null}
          <input className="tc-busca" type="search" list="tc-barrios" placeholder="Buscar un barrio" aria-label="Buscar un barrio" value={busqueda} onChange={buscar} />
          <datalist id="tc-barrios">{barrios.map((b) => <option key={b.k} value={b.nombre} />)}</datalist>
        </>}
      </section>

      <footer className="tc-pie" ref={pie}>
        {conTiempo && cortes.length > 1 ? <Cortes cortes={cortes} t={t} monto={monto} corriendo={corriendo} alternar={alternar} elegir={(i) => { setCorriendo(false); setCorte(i === ultimo ? null : i); }} /> : null}
        {vista === "entregas" && tecnicos.length ? <div className="tc-tecnicos" role="group" aria-label="Técnico">
          <button type="button" aria-pressed={!tecnico} onClick={() => { setTecnico(null); setElegido(null); }}>Todos</button>
          {tecnicos.map(([id, nombre]) => <button type="button" key={id} aria-pressed={tecnico === id} onClick={() => { setTecnico(id); setElegido(null); }}>{nombre}</button>)}
          {filaTiempos ? <button type="button" className="is-enlace" onClick={() => setTiempos(true)}>Ver sus tiempos</button> : null}
        </div> : null}
        <div className="tc-camara" role="group" aria-label="Mover el plano">
          <button type="button" onClick={() => lienzo.current?.girar(1)} aria-label="Girar a la izquierda">↺</button>
          <button type="button" onClick={() => lienzo.current?.girar(-1)} aria-label="Girar a la derecha">↻</button>
          <button type="button" onClick={() => lienzo.current?.acercar(1.5)} aria-label="Acercar">+</button>
          <button type="button" onClick={() => lienzo.current?.acercar(1 / 1.5)} aria-label="Alejar">−</button>
        </div>
      </footer>
    </div>

    <section className="tc-detalle">
      <button type="button" aria-expanded={detalle} aria-controls="tc-cartera" onClick={() => setDetalle(!detalle)}>
        <Icon name="chevronDown" />Cartera por cuenta, servicio y corte, para revisar o imprimir
      </button>
      <p className="tc-estado">
        <span role="status">{model.connectionStatus === "retrying" ? "No se pudo actualizar, reintentando" : estadoCortes.error ? "Faltan algunos cortes" : sinRespuesta.length ? `Sin respuesta: ${sinRespuesta.join(", ")}` : hora ? `Cifras de las ${hora}` : ""}</span>
        <button type="button" onClick={actualizar} disabled={model.manualRefreshing}><Icon name="refresh" className={model.manualRefreshing ? "ds-icon-spin" : ""} />{model.manualRefreshing ? "Actualizando…" : "Actualizar"}</button>
        <button type="button" onClick={cambiarOculto} aria-pressed={oculto}><Icon name={oculto ? "eyeOff" : "eye"} />{oculto ? "Mostrar montos" : "Ocultar montos"}</button>
      </p>
      <div id="tc-cartera">{detalle ? <Suspense fallback={<p className="tc-nota">Abriendo la cartera…</p>}>
        <DetalleCartera model={model} cortes={estadoCortes} lotes={lotes} oculto={oculto} alternar={cambiarOculto} />
      </Suspense> : null}</div>
    </section>
    {tiempos && filaTiempos ? <TarjetaTiempos fila={filaTiempos} onCerrar={() => setTiempos(false)} /> : null}
  </main>;
}
