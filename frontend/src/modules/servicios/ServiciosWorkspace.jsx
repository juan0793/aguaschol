import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "../reclamos/FiltroFecha";
import IndicePaginas from "../reclamos/IndicePaginas";
import { fechaBreve, nombrePropio, plural, textoError } from "../reclamos/reclamosFormato";
import AnotarServicio from "./AnotarServicio";
import FichaReclamo from "./FichaReclamo";
import InformeServicios from "./InformeServicios";
import ResolverBarrio from "./ResolverBarrio";
import ResumenBarrios from "./ResumenBarrios";
import { adelantarLista, borrarReclamo, cambiarReclamos, huboCambios, listaGuardada, olvidar, prepararServicios, traerLista, usarMemoriaDe } from "./serviciosApi";
import { pedirConteo, publicarConteo } from "../../utils/conteoReclamos";
import { DIAS_LARGO, ICONO, actualizarElegidas, armarTabla, diasEntre, juntarPersonas, llaveDe, ordenarElegidas, personaDe, promedio, restarResueltos, sumarReclamo, tardo, textoDias } from "./serviciosDatos";
import "../reclamos/reclamos.css";
import "../reclamos/reclamosOficina.css";
import "./servicios.css";

const INICIO = { estado: "ABIERTOS", fecha: "", q: "" };
const FILAS = 8; // barrios por página
const filasDe = (barrio) => (barrio ? 8 : 15); // personas por página
const AVISO_MS = 8000;
const REVISAR_MS = 60_000; // cada cuánto se pregunta si otra persona cambió algo
// Las personas de un barrio, tal como las pide el panel.
const personasDe = ({ estado, fecha, q, tipo }, barrio = "", pagina = 1) => ({ estado, fecha, q, tipo, barrio, pagina, filas: filasDe(barrio), solo: "lista" });
const paginaDe = (total, pagina, filas = FILAS) => Math.min(pagina, Math.max(1, Math.ceil(total / filas)));

// Reclamos de servicio (agua, alcantarillado, basura…): los atiende otro departamento y aquí se
// lleva el control. Van aparte de los reclamos de entrega y los técnicos no los ven.
export default function ServiciosWorkspace({ apiFetch, session, showAlert }) {
  const api = useRef(apiFetch);
  api.current = apiFetch;
  usarMemoriaDe(session?.user);
  const [filtros, setFiltros] = useState({ ...INICIO, tipo: "" });
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [data, setData] = useState(() => listaGuardada(INICIO));
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [version, setVersion] = useState(0);
  const [informe, setInforme] = useState(false);
  const [resumen, setResumen] = useState(null);
  const esReclamos = session?.user?.role === "reclamos";
  const clicFila = useRef(null);
  useEffect(() => () => clearTimeout(clicFila.current), []);
  const [persona, setPersona] = useState(null); // los reclamos de quien está en la ventana
  const [barrio, setBarrio] = useState(null); // { fila, tipo } de la ventana para resolver un barrio
  const [fallidos, setFallidos] = useState([]); // lo que no se pudo guardar, para volver a intentarlo
  const [aviso, setAviso] = useState(null); // { texto, correr }
  const registro = useRef(null);
  const turno = useRef(0);
  const [elegidas, setElegidas] = useState(() => new Map()); // fichas marcadas para imprimir
  const [paso, setPaso] = useState("");
  const [pagina, setPagina] = useState(1);
  const callada = useRef(false); // la recarga automática no mueve ni avisa nada
  const versionVista = useRef("");
  versionVista.current = data?.version;

  // El aviso de la campana y la notificación llegan con "#atrasados".
  useEffect(() => {
    const leer = () => {
      if (window.location.hash !== "#atrasados") return;
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      setBusqueda(""); cambiar({ ...INICIO, tipo: "", estado: "ATRASADOS" });
    };
    leer();
    window.addEventListener("hashchange", leer);
    return () => window.removeEventListener("hashchange", leer);
  }, []);

  const cambiar = (nuevos) => { setAbierto(null); setPagina(1); setFiltros((actual) => ({ ...actual, ...nuevos })); };
  useEffect(() => {
    if (busqueda === filtros.q) return undefined;
    const espera = window.setTimeout(() => cambiar({ q: busqueda }), 120);
    return () => window.clearTimeout(espera);
  }, [busqueda, filtros.q]);

  // Permiso y conexión listos antes de escribir, y otra vez al volver a la ventana.
  useEffect(() => {
    const preparar = () => prepararServicios(api.current);
    preparar();
    window.addEventListener("focus", preparar);
    return () => window.removeEventListener("focus", preparar);
  }, []);

  // Se actualiza sola: una pregunta mínima por minuto, solo con la pantalla a la vista, y al
  // volver a ella. La lista se pide otra vez únicamente si algo cambió.
  useEffect(() => {
    let ultima = Date.now();
    const revisar = async () => {
      if (document.hidden || !versionVista.current || Date.now() - ultima < REVISAR_MS / 4) return;
      ultima = Date.now();
      if (await huboCambios(api.current, versionVista.current)) { olvidar(); callada.current = true; setVersion((n) => n + 1); }
    };
    const reloj = window.setInterval(revisar, REVISAR_MS);
    document.addEventListener("visibilitychange", revisar);
    return () => { window.clearInterval(reloj); document.removeEventListener("visibilitychange", revisar); };
  }, []);

  // Las cifras y la tabla; las listas de abonados las pide cada panel.
  useEffect(() => {
    const mio = ++turno.current;
    const { tipo, ...sinTipo } = filtros;
    const guardada = listaGuardada(sinTipo);
    if (guardada) { setData(guardada); setError(""); }
    const sinAviso = callada.current;
    callada.current = false;
    if (!sinAviso) setCargando(true);
    (async () => {
      try {
        const cuerpo = await traerLista(api.current, sinTipo);
        if (mio === turno.current) { setData(cuerpo); setError(""); }
        // La otra pestaña queda lista: cambiar no espera.
        if (mio === turno.current && !sinTipo.q) adelantarLista(api.current, { ...sinTipo, estado: sinTipo.estado === "ABIERTOS" ? "RESUELTO" : "ABIERTOS" });
      } catch (reason) { if (mio === turno.current && !sinAviso) setError(textoError(reason)); }
      finally { if (mio === turno.current) setCargando(false); }
    })();
  // El problema elegido solo reordena la tabla: no hace falta pedirla otra vez.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.estado, filtros.fecha, filtros.q, version]);

  const cifraParcial = useRef(false);
  cifraParcial.current = Boolean(filtros.fecha || filtros.q);
  const recargar = useCallback(() => { olvidar(); setVersion((n) => n + 1); if (cifraParcial.current) pedirConteo(); }, []);
  // El aviso de abajo, con «Deshacer» cuando se puede.
  const avisar = useCallback((texto, correr = null) => setAviso((actual) => ({ texto, correr, numero: (actual?.numero || 0) + 1 })), []);
  useEffect(() => {
    if (!aviso) return undefined;
    const espera = window.setTimeout(() => setAviso(null), AVISO_MS);
    return () => window.clearTimeout(espera);
  }, [aviso]);

  // Las cifras cambian de una vez; la recarga que sigue trae las del servidor.
  const enVista = (cambio) => { turno.current += 1; setData((actual) => (actual && !conFiltro && abiertosAhora ? cambio(actual) : actual)); };
  // Uno o varios cambios seguidos. Si uno falla, lanza el motivo para que la ventana lo diga; lo
  // que sí se cerró queda con su «Deshacer».
  const aplicar = async (pedidos, texto, items = []) => {
    const ids = [];
    let cambiados = 0;
    const { estado } = pedidos[0];
    try {
      for (const pedido of pedidos) {
        const cuerpo = await cambiarReclamos(api.current, pedido);
        cambiados += cuerpo.cambiados;
        ids.push(...(cuerpo.ids || []));
        if (estado === "RESUELTO") (pedido.grupo ? [pedido.grupo] : items).forEach((item) => enVista((actual) => restarResueltos(actual, item)));
      }
    } finally {
      setElegidas((actual) => actualizarElegidas(actual, (otro) => (!ids.includes(otro.id) ? otro : estado === "EN_ATENCION" ? { ...otro, estado, atendido_en: otro.atendido_en || new Date().toISOString() } : null)));
      recargar();
      if (cambiados) avisar(texto(cambiados), estado === "RESUELTO" && ids.length ? async () => { await cambiarReclamos(api.current, { ids, estado: "PENDIENTE", deshacer: true }); recargar(); } : null);
    }
    if (!cambiados) avisar("Ya estaba así: otra persona lo cambió antes.");
  };
  const correrAviso = async () => {
    const { correr } = aviso;
    setAviso(null); setPersona(null);
    try { await correr(); avisar("Listo: quedó como estaba."); } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: no se pudo deshacer."), "error"); recargar(); }
  };
  const borrar = async (item) => {
    try {
      await borrarReclamo(api.current, item.id);
      setElegidas((actual) => actualizarElegidas(actual, (otro) => (otro.id === item.id ? null : otro)));
    } finally { recargar(); }
  };

  const elegir = useCallback((grupos, si) => setElegidas((actual) => {
    const nuevas = new Map(actual);
    grupos.forEach((items) => { if (si) nuevas.set(llaveDe(items[0]), items); else nuevas.delete(llaveDe(items[0])); });
    return nuevas;
  }), []);
  // Lo elegido toma lo último que se leyó: si otra persona lo cambió, así sale en el papel.
  const alDia = useCallback((items) => setElegidas((actual) => (actual.size ? actualizarElegidas(actual, (otro) => {
    const visto = items.find((item) => item.id === otro.id);
    return visto && JSON.stringify(visto) !== JSON.stringify(otro) ? visto : otro;
  }) : actual)), []);
  const imprimirElegidas = async (modo) => {
    setPaso("Preparando…");
    try {
      const { generarFichaServicio } = await import("./serviciosReporte");
      await generarFichaServicio({ personas: ordenarElegidas(elegidas), tipos: data?.tipos, impresoPor, modo });
    } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: la hoja necesita señal la primera vez."), "error"); }
    setPaso("");
  };

  const tipos = data?.tipos || [];
  // Al cambiar de pestaña no se muestran las cifras de la otra mientras llegan las nuevas.
  const listo = data?.estado === filtros.estado;
  const tabla = armarTabla(listo ? data.por_barrio : [], filtros.tipo);
  const conteos = data?.conteos || {};
  const sinResolver = (conteos.PENDIENTE || 0) + (conteos.EN_ATENCION || 0);
  // El menú lateral muestra la misma cifra; con fecha o búsqueda esta es solo una parte.
  useEffect(() => { if (data && !cifraParcial.current) publicarConteo({ servicio: sinResolver }); }, [data, sinResolver]);
  const abiertosAhora = filtros.estado === "ABIERTOS";
  const enAtrasados = filtros.estado === "ATRASADOS";
  const enResueltos = filtros.estado === "RESUELTO";
  const conFiltro = Boolean(filtros.fecha || filtros.q || filtros.tipo);
  // Al buscar a alguien, o en lo atrasado, la lista de personas; lo demás, por barrio.
  const porBarrio = !filtros.q && !enAtrasados;
  // Sin ningún reclamo todavía: ni filtros ni ceros, solo cómo empezar.
  const estrenando = listo && !conFiltro && !sinResolver && !conteos.RESUELTO;
  const puede = Boolean(data?.permisos?.anotar);
  const tiempos = Object.fromEntries((data?.tiempos || []).map((fila) => [fila.tipo, fila]));
  const atrasados = data?.atrasados || 0;
  const vistas = [["ABIERTOS", "Por barrio", "pin", sinResolver], ...(atrasados || enAtrasados ? [["ATRASADOS", "Atrasados", "warning", atrasados]] : []), ["RESUELTO", "Resueltos", "check", conteos.RESUELTO || 0]];
  const quitar = () => { setBusqueda(""); cambiar({ fecha: "", q: "", tipo: "" }); };
  const abrir = (codigo, tipo = "") => setAbierto((actual) => (actual?.barrio === codigo && actual.tipo === tipo ? null : { barrio: codigo, tipo }));
  const impresoPor = session?.user?.full_name || session?.user?.username || "";
  const lista = { api, version, tipos, elegidas, onElegir: elegir, onLeidos: alDia, onAbrir: setPersona };
  const cuantos = (fila) => (filtros.tipo ? fila.celdas[filtros.tipo].total : fila.total);
  const total = filtros.tipo ? tabla.totales[filtros.tipo] || 0 : tabla.total;
  const visible = paginaDe(tabla.filas.length, pagina);
  const barriosEnPagina = tabla.filas.slice((visible - 1) * FILAS, visible * FILAS);
  useEffect(() => {
    if (!esReclamos || !porBarrio || !tabla.filas.length) setResumen(null);
  }, [esReclamos, porBarrio, tabla.filas.length]);
  const mostrarResumen = (fila, origen) => {
    clearTimeout(clicFila.current);
    setResumen({ codigo: fila.codigo, origen: origen.getBoundingClientRect() });
  };
  const seleccionar = (evento, accion) => {
    if (!esReclamos || !evento.detail || evento.nativeEvent.pointerType === "touch") return accion();
    clearTimeout(clicFila.current);
    if (evento.detail === 1) clicFila.current = setTimeout(accion, 260);
  };
  const irAPagina = (numero) => { setAbierto(null); setPagina(numero); };
  const marco = useSubir(visible);
  // Con fecha se ve solo una parte: no se cierra lo que no está a la vista.
  const resuelveBarrio = puede && abiertosAhora && !filtros.fecha;
  const franja = aviso ? <div className="rcm-aviso" role="status" key={aviso.numero}><Icon name="check" /><span>{aviso.texto}</span>{aviso.correr ? <button type="button" onClick={correrAviso}>Deshacer</button> : null}</div> : null;

  return <section className={esReclamos ? "rc rcm sv sv-supervision" : "rc rcm sv"} aria-labelledby="sv-titulo" aria-busy={cargando}>
    <header className="rcm-cabeza">
      <div>
        <h1 id="sv-titulo">Reclamos de servicio</h1>
        <p>{!listo ? "Cargando…" : !total ? (conFiltro ? "Nada con estos filtros." : enResueltos ? "Todavía no hay resueltos." : "No hay nada sin resolver.") : <>
          {plural(total, enResueltos ? "problema resuelto" : "problema", enResueltos ? "problemas resueltos" : "problemas")}{filtros.tipo ? "" : ` de ${plural(data.personas, "persona", "personas")}`} en {plural(tabla.filas.length, "barrio", "barrios")}.
          {abiertosAhora && !conFiltro && atrasados ? <> <button type="button" className="rc-enlace is-rojo" onClick={() => cambiar({ estado: "ATRASADOS" })}>{atrasados === 1 ? "1 lleva" : `${atrasados} llevan`} más de {DIAS_LARGO} días</button></> : null}</>}</p>
      </div>
      {tipos.length ? <AnotarServicio apiFetch={apiFetch} tipos={tipos} previa={!puede} mando={registro} onAvisar={avisar} onAnotado={(item) => enVista((actual) => sumarReclamo(actual, item))}
        onFallo={(envio) => { setAviso(null); setFallidos((actual) => [...actual, envio]); }} onGuardado={recargar} /> : null}
      <div className="rcm-cabeza-acciones">
        <button type="button" className="rc-icono-boton" onClick={recargar} disabled={cargando} aria-label="Actualizar" title="Actualizar"><Icon name="refresh" /></button>
        <button type="button" className="rc-icono-boton" disabled={!data} onClick={() => setInforme(true)} aria-label="Informe para imprimir o guardar en PDF" title="Informe: imprimir o PDF"><Icon name="print" /></button>
      </div>
    </header>
    {fallidos.map((envio) => <p key={envio.id} className="rc-aviso is-error sv-fallido" role="alert"><span><strong>No se guardó el reclamo de {envio.persona}.</strong> {envio.motivo}</span>
      <button type="button" className="rc-boton" onClick={() => { setFallidos((actual) => actual.filter((otro) => otro.id !== envio.id)); registro.current?.abrir({ cuenta: envio.cuenta, datos: envio.datos }); }}>Volver a intentarlo</button></p>)}

    {/* Los problemas: cuántos hay de cada uno y, al tocarlo, solo ese. */}
    {tipos.length && !estrenando ? <div className="sv-cifras" role="group" aria-label="Ver un solo problema">
      {tipos.map((tipo) => {
        const cantidad = tabla.totales[tipo.codigo] || 0;
        const elegido = filtros.tipo === tipo.codigo;
        return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} disabled={!cantidad && !elegido} aria-pressed={elegido} title={elegido ? "Ver todos los problemas" : `Ver solo: ${tipo.etiqueta}`} onClick={() => cambiar({ tipo: elegido ? "" : tipo.codigo })}>
          <span><strong>{listo ? cantidad : "–"}</strong><Icon name={ICONO[tipo.codigo]} /></span>{tipo.corto}
          {listo && enResueltos && tiempos[tipo.codigo] ? <small>tarda {promedio(tiempos[tipo.codigo].dias)}</small> : null}
        </button>;
      })}
    </div> : null}

    {!estrenando ? <div className="rcm-barra">
      <div className="rcm-vistas" role="group" aria-label="Vista">
        {vistas.map(([valor, rotulo, icono, cantidad]) => <button type="button" key={valor} className={valor === "ATRASADOS" ? "is-rojo" : ""} title={valor === "ATRASADOS" ? `Más de ${DIAS_LARGO} días sin resolver` : undefined} aria-pressed={filtros.estado === valor} onClick={() => cambiar({ estado: valor })}><Icon name={icono} />{rotulo}<span>{data ? cantidad : "–"}</span></button>)}
      </div>
      {esReclamos && porBarrio && barriosEnPagina.length > 0 && <button type="button" className="rc-enlace" aria-haspopup="dialog" onClick={e => mostrarResumen(barriosEnPagina[0], e.currentTarget)}>Resumen por barrio</button>}
      <div className="rcm-filtros">
        {conFiltro ? <button type="button" className="rc-enlace" onClick={quitar}>Quitar filtros</button> : null}
        <label className="rc-filtro-texto"><span className="rc-sr">Buscar en la lista</span><Icon name="search" /><input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Nombre, clave o barrio" autoComplete="off" />{busqueda ? <button type="button" className="rc-buscar-limpiar" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda"><Icon name="close" /></button> : null}</label>
        <FiltroFecha valor={filtros.fecha} primero={data?.primero} porDia={listo ? data.por_dia : undefined} onCambiar={(fecha) => cambiar({ fecha })} />
      </div>
    </div> : null}

    {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={recargar}>Reintentar</button></p> : null}
    {!listo && !error ? <div className="sv-lista"><ol className="rc-lista is-cargando" aria-hidden="true">{[0, 1, 2, 3].map((n) => <li key={n}><span /><span /><span /></li>)}</ol></div> : null}
    {listo && !tabla.filas.length ? <div className="sv-lista rc-vacio">
      <strong>{filtros.q ? `Nadie coincide con “${filtros.q}”` : conFiltro ? "Nada con estos filtros" : enAtrasados ? "Nada atrasado" : enResueltos ? "Todavía no hay reclamos resueltos" : estrenando ? "Todavía no hay reclamos" : "Nada pendiente"}</strong>
      <span>{filtros.q ? `Revisa cómo está escrito o mira en ${enResueltos ? "Por barrio" : "Resueltos"}.` : conFiltro ? "Prueba con otra fecha u otro problema." : enAtrasados ? `Ningún reclamo lleva más de ${DIAS_LARGO} días sin resolver.` : enResueltos ? "Cuando cierres uno, aquí verás cuánto tardó y cómo se solucionó." : estrenando ? "Cuando alguien llame, escribe arriba su nombre, abonado o clave. Aquí verás en qué barrios reclaman más." : "Todos los reclamos están resueltos."}</span>
    </div> : null}

    {tabla.filas.length ? <div className="sv-lista">
      {porBarrio ? <><div ref={marco}>{barriosEnPagina.map((fila) => {
        const espera = diasEntre(fila.mas_antiguo);
        const activo = abierto?.barrio === fila.codigo;
        const suTipo = activo && fila.celdas[abierto.tipo] ? abierto.tipo : filtros.tipo; // si ya se resolvió, se ven los demás
        return <section key={fila.codigo} className={`sv-barrio${activo ? " is-abierto" : ""}`} aria-label={fila.nombre}>
          <div className="sv-fila" title={esReclamos ? "Doble clic para ver el resumen por barrio" : undefined}
            onDoubleClick={esReclamos ? e => {
              if (!e.target.closest(".rc-boton")) mostrarResumen(fila, e.currentTarget);
            } : undefined}>
            <button type="button" className="sv-nombre" onPointerEnter={() => adelantarLista(api.current, personasDe(filtros, fila.codigo))} aria-expanded={activo} onClick={e => seleccionar(e, () => activo ? setAbierto(null) : abrir(fila.codigo, filtros.tipo))}><Icon name="chevronRight" /><strong>{fila.nombre}</strong></button>
            <div className="sv-cuales">{tipos.filter((tipo) => fila.celdas[tipo.codigo] && (!filtros.tipo || filtros.tipo === tipo.codigo)).sort((a, b) => fila.celdas[b.codigo].total - fila.celdas[a.codigo].total).map((tipo) => {
              const celda = fila.celdas[tipo.codigo];
              return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} aria-expanded={activo && suTipo === tipo.codigo} onPointerEnter={() => adelantarLista(api.current, personasDe({ ...filtros, tipo: tipo.codigo }, fila.codigo))}
                title={`Ver solo: ${tipo.etiqueta}${celda.en_atencion ? `. ${celda.en_atencion} en atención` : ""}`} onClick={e => seleccionar(e, () => abrir(fila.codigo, tipo.codigo))}><Icon name={ICONO[tipo.codigo]} />{celda.total} {tipo.corto.toLowerCase()}</button>;
            })}</div>
            <span className={`sv-dias${espera > DIAS_LARGO ? " is-rojo" : ""}`}>{enResueltos ? cuantos(fila) : espera ? textoDias(espera) : "Hoy"}</span>
            {resuelveBarrio ? <button type="button" className="rc-boton" aria-label={`Resolver reclamos de ${fila.nombre}`} onClick={() => setBarrio({ fila, tipo: suTipo })}><Icon name="check" />Resolver</button> : null}
          </div>
          {activo ? <div className="sv-dentro"><Personas {...lista} filtros={{ ...filtros, tipo: suTipo }} barrio={fila.codigo} /></div> : null}
        </section>;
      })}</div>
      {tabla.filas.length > FILAS ? <IndicePaginas pagina={visible} porPagina={FILAS} total={tabla.filas.length} uno="barrio" varios="barrios" onPagina={irAPagina} /> : null}</> : <Personas {...lista} filtros={filtros} />}
    </div> : null}

    {elegidas.size ? <div className="rc-seleccion rcm-elegidos" role="region" aria-label="Fichas elegidas">
      <strong role="status">{plural(elegidas.size, "ficha elegida", "fichas elegidas")}</strong>
      <button type="button" className="rc-enlace" onClick={() => setElegidas(new Map())}>Quitar todas</button>
      <span>{paso}</span>
      <button type="button" className="rc-boton" disabled={Boolean(paso)} onClick={() => imprimirElegidas("pdf")}><Icon name="download" />Guardar PDF</button>
      <button type="button" className="rc-boton is-primario" disabled={Boolean(paso)} onClick={() => imprimirElegidas("imprimir")}><Icon name="print" />Imprimir</button>
    </div> : null}

    {persona ? null : franja}
    {esReclamos && resumen && porBarrio && tabla.filas.length > 0 &&
      <ResumenBarrios inicio={resumen} filas={tabla.filas} tipos={tipos} filtros={filtros} onCerrar={() => setResumen(null)} />}
    {persona ? <FichaReclamo key={persona[0].id} items={persona} apiFetch={apiFetch} tipos={tipos} soluciones={data?.soluciones || []} puede={puede} quienSoy={impresoPor} aviso={franja} onAplicar={aplicar} onBorrar={borrar} onAvisar={avisar} onCerrar={() => setPersona(null)} /> : null}
    {barrio ? <ResolverBarrio {...barrio} tipos={tipos} soluciones={data?.soluciones || []} onAplicar={aplicar} onCerrar={() => setBarrio(null)} /> : null}
    {informe ? <InformeServicios apiFetch={apiFetch} filtros={filtros} primero={data?.primero} impresoPor={impresoPor} onCerrar={() => setInforme(false)} /> : null}
  </section>;
}

// Al pasar de página desde abajo, la lista vuelve a su inicio.
function useSubir(pagina) {
  const marco = useRef(null);
  const anterior = useRef(pagina);
  useEffect(() => {
    if (anterior.current === pagina) return;
    anterior.current = pagina;
    if (marco.current?.getBoundingClientRect().top < 0) marco.current.scrollIntoView({ block: "start" });
  }, [pagina]);
  return marco;
}

// Las personas de un barrio, o de toda la lista. Un renglón por persona con sus problemas.
function Personas({ api, version, filtros, barrio = "", tipos, elegidas, onElegir, onLeidos, onAbrir }) {
  const { estado, fecha, q, tipo } = filtros;
  const llave = [estado, fecha, q, tipo, barrio].join("|");
  const [puesta, setPuesta] = useState({ llave, pagina: 1 });
  const pagina = puesta.llave === llave ? puesta.pagina : 1;
  const [leido, setLeido] = useState(null);
  const [error, setError] = useState("");
  const filas = filasDe(barrio);
  const pedida = personasDe(filtros, barrio, pagina);
  const guardada = listaGuardada(pedida);
  useEffect(() => {
    let vigente = true;
    const mostrar = (cuerpo) => {
      if (!vigente) return;
      setLeido({ ...cuerpo, llave }); setError("");
      const ultima = paginaDe(cuerpo.total, pagina, filas);
      if (ultima < pagina) setPuesta({ llave, pagina: ultima }); // se resolvió la última página
      else if (pagina * filas < cuerpo.total) adelantarLista(api.current, personasDe(filtros, barrio, pagina + 1)); // la siguiente, lista
    };
    const lista = listaGuardada(pedida);
    if (lista) mostrar(lista);
    else traerLista(api.current, pedida).then(mostrar).catch((reason) => { if (vigente) setError(textoError(reason)); });
    return () => { vigente = false; };
  // `pedida` y los filtros salen de la llave y la página.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, version, llave, pagina]);
  // La página pedida o, mientras llega, lo último leído de esta misma lista.
  const cuerpo = guardada || (leido?.llave === llave ? leido : null);
  const marco = useSubir(pagina);
  useEffect(() => { if (cuerpo) onLeidos(cuerpo.items); }, [cuerpo, onLeidos]);
  if (!cuerpo) return error ? <p className="rc-aviso is-error" role="alert">{error}</p> : <p className="sv-cargando">Cargando…</p>;
  const grupos = juntarPersonas(cuerpo.items);
  const marcada = (items) => elegidas.has(llaveDe(items[0]));
  const todas = grupos.length > 0 && grupos.every(marcada);
  return <>
    {grupos.length > 1 ? <label className="sv-todas"><input type="checkbox" checked={todas} onChange={() => onElegir(grupos, !todas)} />Marcar las {grupos.length} de esta página para imprimir</label> : null}
    <ul ref={marco} className={`sv-personas${cuerpo.pagina !== pagina ? " is-vieja" : ""}`}>{grupos.map((items) => <Persona key={items[0].id} items={items} conBarrio={!barrio} tipos={tipos} elegida={marcada(items)} onElegir={(si) => onElegir([items], si)} onAbrir={() => onAbrir(items)} />)}</ul>
    {cuerpo.pagina !== pagina && error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    {barrio && cuerpo.total <= filas ? null : <IndicePaginas pagina={pagina} porPagina={filas} total={cuerpo.total} onPagina={(numero) => setPuesta({ llave, pagina: numero })} />}
  </>;
}

function Persona({ items, conBarrio, tipos, elegida, onElegir, onAbrir }) {
  const [primero] = items;
  const resuelto = primero.estado === "RESUELTO";
  const dias = Math.max(...items.map((item) => diasEntre(item.created_at)));
  const llamadas = Math.max(...items.map((item) => item.llamadas));
  const atendido = items.find((item) => item.estado === "EN_ATENCION");
  const nombre = nombrePropio(personaDe(primero));
  const numeros = [primero.clave_catastral, primero.numero_abonado && `ab. ${primero.numero_abonado}`].filter(Boolean).join(", ");
  return <li className={elegida ? "is-elegida" : ""}>
    <label title="Marcar para imprimir"><input type="checkbox" checked={elegida} aria-label={`Marcar para imprimir: ${nombre}`} onChange={(event) => onElegir(event.target.checked)} /></label>
    <button type="button" aria-haspopup="dialog" onClick={onAbrir}>
      <span className="sv-quien"><strong>{nombre}</strong><small>{[numeros || "Solo dio el barrio", conBarrio && primero.barrio_nombre].filter(Boolean).join(", ")}</small></span>
      <span className="sv-suyos">
        <span>{items.map((item) => <span key={item.id} data-tipo={item.tipo}><Icon name={ICONO[item.tipo]} />{tipos.find((tipo) => tipo.codigo === item.tipo)?.corto || item.tipo_etiqueta}</span>)}</span>
        {resuelto && primero.nota ? <small>{primero.nota}</small> : null}
        {atendido || (!resuelto && llamadas > 1) ? <small>{atendido ? <em className="is-azul">En atención desde el {fechaBreve(atendido.atendido_en)}</em> : null}{!resuelto && llamadas > 1 ? <em className="is-ocre">Ha llamado {llamadas} veces</em> : null}</small> : null}
      </span>
      <span className={`sv-dias${!resuelto && dias > DIAS_LARGO ? " is-rojo" : ""}`}>{resuelto ? <>{fechaBreve(primero.resuelto_en)}<small>{tardo(primero)}</small></> : dias ? textoDias(dias) : "Hoy"}</span>
      <Icon name="chevronRight" />
    </button>
  </li>;
}
