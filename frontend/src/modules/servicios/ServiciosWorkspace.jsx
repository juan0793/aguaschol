import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "../reclamos/FiltroFecha";
import IndicePaginas from "../reclamos/IndicePaginas";
import { fechaBreve, nombrePropio, plural, textoError, textoLegible } from "../reclamos/reclamosFormato";
import AnotarServicio from "./AnotarServicio";
import FichaReclamo from "./FichaReclamo";
import InformeServicios from "./InformeServicios";
import { adelantarLista, borrarReclamo, cambiarReclamos, huboCambios, listaGuardada, olvidar, prepararServicios, traerLista, usarMemoriaDe } from "./serviciosApi";
import { DIAS_LARGO, ICONO, actualizarElegidas, armarTabla, diasEntre, juntarPersonas, llaveDe, numerosDe, ordenarElegidas, personaDe, promedio, restarResueltos, sumarReclamo, tardo, textoDias } from "./serviciosDatos";
import "../reclamos/reclamos.css";
import "./servicios.css";

const INICIO = { estado: "ABIERTOS", fecha: "", q: "" };
const FILAS = 8; // barrios por página
const filasDe = (barrio) => (barrio ? 6 : 12); // fichas: llenan filas de dos y de tres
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

  const recargar = useCallback(() => { olvidar(); setVersion((n) => n + 1); }, []);
  // Las cifras cambian de una vez; la recarga que sigue trae las del servidor, también si falló.
  const enVista = (cambio) => { turno.current += 1; setData((actual) => (actual && !conFiltro && abiertosAhora ? cambio(actual) : actual)); };
  const cambiarEstado = async (cuerpo, mensaje, item) => {
    if (cuerpo.estado === "RESUELTO") enVista((actual) => restarResueltos(actual, cuerpo.grupo || item));
    try {
      const { cambiados } = await cambiarReclamos(api.current, cuerpo);
      const { estado, grupo, id } = cuerpo;
      const suyo = (otro) => (grupo ? otro.tipo === grupo.tipo && otro.barrio_codigo === grupo.barrio_codigo && otro.id <= grupo.hasta_id : otro.id === id);
      setElegidas((actual) => actualizarElegidas(actual, (otro) => (!suyo(otro) ? otro : estado === "EN_ATENCION" ? { ...otro, estado, atendido_en: otro.atendido_en || new Date().toISOString() } : null)));
      showAlert?.(cambiados ? mensaje(cambiados) : "Ya estaba así: otra persona lo cambió antes.");
      return true;
    } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: no se guardó el cambio."), "error"); return false; }
    finally { recargar(); }
  };
  const borrar = async (item) => {
    try {
      await borrarReclamo(api.current, item.id);
      setElegidas((actual) => actualizarElegidas(actual, (otro) => (otro.id === item.id ? null : otro)));
      showAlert?.("Reclamo borrado.");
    } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: no se borró."), "error"); }
    finally { recargar(); }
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
  const abiertosAhora = filtros.estado === "ABIERTOS";
  const conFiltro = Boolean(filtros.fecha || filtros.q || filtros.tipo);
  // Lo pendiente se ve por barrio; al buscar a alguien o en lo resuelto, la lista de personas.
  const porBarrio = abiertosAhora && !filtros.q;
  // Sin ningún reclamo todavía: ni filtros ni ceros, solo cómo empezar.
  const estrenando = listo && !conFiltro && !sinResolver && !conteos.RESUELTO;
  const puede = Boolean(data?.permisos?.anotar);
  const tiempos = Object.fromEntries((data?.tiempos || []).map((fila) => [fila.tipo, fila]));
  const atrasados = data?.atrasados || 0;
  const enAtrasados = filtros.estado === "ATRASADOS";
  const pestanas = [["ABIERTOS", "Sin resolver", sinResolver], ...(atrasados || enAtrasados ? [["ATRASADOS", "Atrasados", atrasados]] : []), ["RESUELTO", "Resueltos", conteos.RESUELTO || 0]];
  const quitar = () => { setBusqueda(""); cambiar({ fecha: "", q: "", tipo: "" }); };
  const abrir = (barrio, tipo = "") => setAbierto((actual) => (actual?.barrio === barrio && actual.tipo === tipo ? null : { barrio, tipo }));
  const impresoPor = session?.user?.full_name || session?.user?.username || "";
  const lista = { api, version, puede, tipos, impresoPor, elegidas, onElegir: elegir, onLeidos: alDia, onEstado: cambiarEstado, onBorrar: borrar };
  const dias = diasEntre(tabla.mas_antiguo);
  const cuantos = (fila) => (filtros.tipo ? fila.celdas[filtros.tipo].total : fila.total);
  const visible = paginaDe(tabla.filas.length, pagina);
  const barriosEnPagina = tabla.filas.slice((visible - 1) * FILAS, visible * FILAS);
  const irAPagina = (numero) => { setAbierto(null); setPagina(numero); };
  const marco = useSubir(visible);
  const mayorBarrio = Math.max(1, ...tabla.filas.map(cuantos));
  const mayorProblema = Math.max(1, ...Object.values(tabla.totales));

  return <section className="rc sv" aria-labelledby="sv-titulo" aria-busy={cargando}>
    <header className="rc-head">
      <div>
        <h1 id="sv-titulo">Reclamos de servicio</h1>
        <p>{!listo ? "Cargando…" : !abiertosAhora || conFiltro ? `${plural(filtros.tipo ? tabla.totales[filtros.tipo] || 0 : tabla.total, "reclamo", "reclamos")}${filtros.tipo ? "" : ` de ${plural(data.personas, "persona", "personas")}`} en ${plural(tabla.filas.length, "barrio", "barrios")}.`
          : sinResolver ? <><strong className={dias > DIAS_LARGO ? "is-rojo" : ""}>{sinResolver} sin resolver</strong> en {plural(tabla.filas.length, "barrio", "barrios")}. El más antiguo {dias ? `lleva ${textoDias(dias)}` : "entró hoy"}.</>
          : "No hay nada sin resolver."}</p>
      </div>
      <div className="rc-head-acciones">
        <button type="button" className="rc-icono-boton" onClick={recargar} disabled={cargando} aria-label="Actualizar" title="Actualizar"><Icon name="refresh" /></button>
        <button type="button" className="rc-boton" disabled={!data} onClick={() => setInforme(true)} aria-label="Imprimir o PDF"><Icon name="print" />Imprimir o PDF</button>
      </div>
    </header>

    {tipos.length ? <AnotarServicio apiFetch={apiFetch} tipos={tipos} previa={!puede} showAlert={showAlert} onAnotado={(item) => enVista((actual) => sumarReclamo(actual, item))} onGuardado={recargar} /> : null}

    <div className="rc-mesa"><div className="rc-bandeja">
      {!estrenando ? <div className="sv-cima">
        <div className="rc-pestanas" role="group" aria-label="Estado">
          {pestanas.map(([valor, rotulo, cantidad]) => <button type="button" key={valor} className={`${filtros.estado === valor ? "is-activo" : ""}${valor === "ATRASADOS" ? " is-rojo" : ""}`} title={valor === "ATRASADOS" ? `Más de ${DIAS_LARGO} días sin resolver` : undefined} aria-pressed={filtros.estado === valor} onClick={() => cambiar({ estado: valor })}>{rotulo}<span>{data ? cantidad : "–"}</span></button>)}
        </div>
      <div className="rc-filtros sv-filtros"><div className="rc-filtros-campos">
        <label className="rc-filtro-texto"><span className="rc-sr">Buscar</span><Icon name="search" /><input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar nombre, abonado o barrio" autoComplete="off" />{busqueda ? <button type="button" className="rc-buscar-limpiar" onClick={() => setBusqueda("")} aria-label="Borrar búsqueda"><Icon name="close" /></button> : null}</label>
        <FiltroFecha valor={filtros.fecha} primero={data?.primero} porDia={listo ? data.por_dia : undefined} onCambiar={(fecha) => cambiar({ fecha })} />
      </div></div>
      </div> : null}

      {/* Los problemas: cuántos hay de cada uno y, al tocarlo, solo ese. */}
      {tipos.length && !estrenando ? <div className={`sv-franja${filtros.tipo ? " is-filtrada" : ""}`} role="group" aria-label="Ver un solo problema">
        {tipos.map((tipo) => {
          const total = tabla.totales[tipo.codigo] || 0;
          const elegido = filtros.tipo === tipo.codigo;
          return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} disabled={!total && !elegido} aria-pressed={elegido} aria-label={`${tipo.etiqueta}: ${total}`} title={elegido ? "Ver todos los problemas" : `Ver solo: ${tipo.etiqueta}`} style={{ "--nivel": total / mayorProblema }} onClick={() => cambiar({ tipo: elegido ? "" : tipo.codigo })}>
            <Icon name={ICONO[tipo.codigo]} /><strong>{listo ? total : "–"}</strong><span>{tipo.corto}</span>
            {listo && filtros.estado === "RESUELTO" && tiempos[tipo.codigo] ? <small>tarda {promedio(tiempos[tipo.codigo].dias)}</small> : null}
          </button>;
        })}
      </div> : null}

      {listo && abiertosAhora && !conFiltro && atrasados ? <button type="button" className="sv-alerta" onClick={() => cambiar({ estado: "ATRASADOS" })}>
        <Icon name="warning" /><span><strong>{plural(atrasados, "reclamo lleva", "reclamos llevan")} más de {DIAS_LARGO} días</strong> sin resolver</span><b>Ver cuáles<Icon name="chevronRight" /></b>
      </button> : null}

      {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={recargar}>Reintentar</button></p> : null}
      {!listo && !error ? <ol className="rc-lista is-cargando" aria-hidden="true">{[0, 1, 2, 3].map((n) => <li key={n}><span /><span /><span /></li>)}</ol> : null}
      {listo && !tabla.filas.length ? <div className="rc-vacio">
        <strong>{filtros.q ? `Nadie coincide con “${filtros.q}”` : conFiltro ? "Nada con estos filtros" : enAtrasados ? "Nada atrasado" : filtros.estado === "RESUELTO" ? "Todavía no hay reclamos resueltos" : estrenando ? "Todavía no hay reclamos" : "Nada pendiente"}</strong>
        <span>{filtros.q ? `Revisa cómo está escrito o mira en ${abiertosAhora ? "Resueltos" : "Sin resolver"}.` : conFiltro ? "Prueba con otra fecha u otro problema, o toca «Ver todo otra vez»." : enAtrasados ? `Ningún reclamo lleva más de ${DIAS_LARGO} días sin resolver.` : filtros.estado === "RESUELTO" ? "Cuando marques uno como resuelto, aquí verás cuánto tardó." : estrenando ? "Cuando alguien llame, escribe arriba su nombre, abonado o clave. Aquí verás en qué barrios reclaman más." : "Todos los reclamos están resueltos."}</span>
        {conFiltro ? <button type="button" className="rc-boton" onClick={quitar}>Ver todo otra vez</button> : null}
      </div> : null}

      {tabla.filas.length && (porBarrio || conFiltro) ? <p className="sv-guia">{conFiltro ? <button type="button" className="rc-enlace" onClick={quitar}>Ver todo otra vez</button> : "Toca un color para ver quiénes reclamaron."}</p> : null}
      {tabla.filas.length && porBarrio ? <><div className="sv-barrios" ref={marco}>
        {barriosEnPagina.map((fila, indice) => {
          const espera = diasEntre(fila.mas_antiguo);
          const activo = abierto?.barrio === fila.codigo;
          return <div key={fila.codigo} className={`sv-barrio${activo ? " is-abierto" : ""}`}>
            <div className="sv-fila" style={{ "--orden": Math.min(indice, 12) }}>
              <button type="button" className="sv-nombre" onPointerEnter={() => adelantarLista(api.current, personasDe(filtros, fila.codigo))} aria-expanded={activo && abierto.tipo === filtros.tipo} onClick={() => abrir(fila.codigo, filtros.tipo)}><Icon name="chevronRight" /><strong>{fila.nombre}</strong></button>
              <div className="sv-barra">{tipos.filter((tipo) => fila.celdas[tipo.codigo] && (!filtros.tipo || filtros.tipo === tipo.codigo)).map((tipo) => {
                const celda = fila.celdas[tipo.codigo];
                const marcada = activo && abierto.tipo === tipo.codigo;
                return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} className="sv-tramo" style={{ "--parte": celda.total / mayorBarrio }} aria-expanded={marcada}
                  onPointerEnter={() => adelantarLista(api.current, personasDe({ ...filtros, tipo: tipo.codigo }, fila.codigo))} aria-label={`${fila.nombre}, ${tipo.etiqueta}: ${celda.total}`} title={`${tipo.etiqueta}: ${celda.total}${celda.en_atencion ? `, ${celda.en_atencion} en atención` : ""}`} onClick={() => abrir(fila.codigo, tipo.codigo)}>
                  <Icon name={ICONO[tipo.codigo]} /><b>{celda.total}</b><span>{tipo.corto}</span>
                </button>;
              })}</div>
              <b className="sv-total">{cuantos(fila)}</b>
              <span className={`sv-espera${espera > DIAS_LARGO ? " is-larga" : ""}`}>{espera ? <>{textoDias(espera)}<small>esperando</small></> : "Desde hoy"}</span>
            </div>
            {activo ? <Panel key={`${abierto.tipo}`} {...lista} filtros={filtros} fila={fila} tipo={abierto.tipo} onCerrar={() => setAbierto(null)} /> : null}
          </div>;
        })}
      </div>
      <IndicePaginas pagina={visible} porPagina={FILAS} total={tabla.filas.length} uno="barrio" varios="barrios" onPagina={irAPagina} /></> : null}
      {tabla.filas.length && !porBarrio ? <Reclamos {...lista} filtros={filtros} /> : null}
      {elegidas.size ? <div className="rc-seleccion" role="region" aria-label="Fichas elegidas">
        <strong role="status">{plural(elegidas.size, "ficha elegida", "fichas elegidas")}</strong>
        <button type="button" className="rc-enlace" onClick={() => setElegidas(new Map())}>Quitar todas</button>
        <span>{paso}</span>
        <button type="button" className="rc-boton" disabled={Boolean(paso)} onClick={() => imprimirElegidas("pdf")}><Icon name="download" />Guardar PDF</button>
        <button type="button" className="rc-boton is-primario" disabled={Boolean(paso)} onClick={() => imprimirElegidas("imprimir")}><Icon name="print" />Imprimir</button>
      </div> : null}
    </div></div>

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

// Los abonados de un barrio. Con un solo problema se resuelven todos juntos: cuando vuelve el
// agua, vuelve para todos.
function Panel({ filtros, fila, tipo, onCerrar, ...lista }) {
  const [nota, setNota] = useState("");
  const [resolviendo, setResolviendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const celda = tipo ? fila.celdas[tipo] : null;
  const nombreTipo = lista.tipos.find((item) => item.codigo === tipo)?.etiqueta;
  // Con fecha o búsqueda se ve solo una parte: no se resuelve lo que no está a la vista.
  const enGrupo = lista.puede && celda && filtros.estado === "ABIERTOS" && !filtros.fecha && !filtros.q && celda.abiertos > 1;
  const aplicar = async (estado) => {
    setGuardando(true);
    if (estado === "RESUELTO") onCerrar();
    const listo = await lista.onEstado(
      { grupo: { tipo, barrio_codigo: fila.codigo, hasta_id: celda.hasta_id }, estado, nota },
      (n) => `${plural(n, "reclamo", "reclamos")} de ${fila.nombre}: ${estado === "RESUELTO" ? (n === 1 ? "resuelto" : "resueltos") : "en atención"}.`
    );
    setGuardando(false);
    if (listo) setResolviendo(false);
  };
  return <div className="sv-panel">
    {nombreTipo ? <div className="sv-panel-head">
      <h2 className="sv-tipo" data-tipo={tipo}><Icon name={ICONO[tipo]} />{nombreTipo}</h2>
      {enGrupo && !resolviendo ? <div>
        {celda.en_atencion < celda.abiertos ? <button type="button" className="rc-boton" disabled={guardando} onClick={() => aplicar("EN_ATENCION")}>Ya lo están atendiendo</button> : null}
        <button type="button" className="rc-boton is-primario" disabled={guardando} onClick={() => setResolviendo(true)}><Icon name="checkCircle" />Ya se resolvió para los {celda.abiertos}</button>
      </div> : null}
    </div> : null}
    {resolviendo ? <form className="sv-resolver" onSubmit={(event) => { event.preventDefault(); aplicar("RESUELTO"); }}>
      <label><span className="rc-label">Qué se hizo (opcional)</span><input value={nota} onChange={(event) => setNota(event.target.value)} maxLength={500} autoFocus autoComplete="off" /></label>
      <button type="button" className="rc-boton" disabled={guardando} onClick={() => setResolviendo(false)}>Cancelar</button>
      <button type="submit" className="rc-boton is-primario" disabled={guardando}>{guardando ? "Guardando…" : `Marcar ${celda.abiertos} como resueltos`}</button>
    </form> : null}
    <Reclamos {...lista} filtros={{ ...filtros, tipo }} barrio={fila.codigo} />
  </div>;
}

function Reclamos({ api, version, filtros, barrio = "", tipos, puede, impresoPor, elegidas, onElegir, onLeidos, onEstado, onBorrar }) {
  const { estado, fecha, q, tipo } = filtros;
  const llave = [estado, fecha, q, tipo, barrio].join("|");
  const [puesta, setPuesta] = useState({ llave, pagina: 1 });
  const pagina = puesta.llave === llave ? puesta.pagina : 1;
  const [idos, setIdos] = useState({ llave, ids: [] }); // resueltos aquí: salen sin esperar
  const fuera = idos.llave === llave ? idos.ids : [];
  const onIr = (id, va) => setIdos({ llave, ids: va ? [...fuera, id] : fuera.filter((otro) => otro !== id) });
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
  if (!cuerpo) return error ? <p className="rc-aviso is-error" role="alert">{error}</p> : <p className="rc-nota sv-cargando">Cargando…</p>;
  const grupos = juntarPersonas(cuerpo.items.filter((item) => !fuera.includes(item.id)));
  const marcada = (items) => elegidas.has(llaveDe(items[0]));
  const todas = grupos.length > 0 && grupos.every(marcada);
  return <>
    {grupos.length > 1 ? <label className="sv-todas"><input type="checkbox" checked={todas} onChange={() => onElegir(grupos, !todas)} />Marcar las {grupos.length} de esta página para imprimir</label> : null}
    <ul ref={marco} className={`sv-lista${cuerpo.pagina !== pagina ? " is-vieja" : ""}`}>{grupos.map((items) => <Ficha key={items[0].id} items={items} elegida={marcada(items)} onElegir={(si) => onElegir([items], si)} conBarrio={!barrio} tipos={tipos} onIr={onIr} puede={puede} impresoPor={impresoPor} onEstado={onEstado} onBorrar={onBorrar} />)}</ul>
    {cuerpo.pagina !== pagina && error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    {barrio && cuerpo.total <= filas ? null : <IndicePaginas pagina={pagina} porPagina={filas} total={cuerpo.total} onPagina={(numero) => setPuesta({ llave, pagina: numero })} />}
  </>;
}

// La ficha de una persona: quién, dónde, cuánto lleva y qué problema. Con un clic (o doble
// clic) en cualquier parte se abre su ventana con lo demás y la hoja para imprimir.
function Ficha({ items, elegida, onElegir, conBarrio, tipos, puede, impresoPor, onIr, onEstado, onBorrar }) {
  const [abierta, setAbierta] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [primero] = items;
  const resuelto = primero.estado === "RESUELTO";
  const dias = Math.max(...items.map((item) => diasEntre(item.created_at)));
  const llamadas = Math.max(...items.map((item) => item.llamadas));
  const persona = nombrePropio(personaDe(primero));
  const desde = items.map((item) => item.created_at).sort()[0];
  const lugar = conBarrio ? primero.barrio_nombre : primero.numero_abonado && `Abonado ${primero.numero_abonado}`;
  const pasar = async (item, estado, texto) => {
    setOcupado(true);
    if (estado === "RESUELTO") onIr(item.id, true);
    if (!await onEstado({ id: item.id, estado }, () => `${persona}: ${texto}.`, item) && estado === "RESUELTO") onIr(item.id, false);
    setOcupado(false);
  };
  return <li className={`sv-ficha${!resuelto && dias > DIAS_LARGO ? " is-atrasada" : ""}${elegida ? " is-elegida" : ""}`}>
    <button type="button" className="sv-ficha-cabeza" aria-haspopup="dialog" title="Ver la información e imprimir" onClick={() => setAbierta(true)}>
      <strong>{persona}</strong><span>{numerosDe(items)}</span>
      <small>{lugar || "Sin cuenta"}</small>
    </button>
    <label className="sv-marca" title="Marcar para imprimir"><input type="checkbox" checked={elegida} aria-label={`Marcar para imprimir: ${persona}`} onChange={(event) => onElegir(event.target.checked)} /></label>
    {items.map((item, n) => {
      const nombre = tipos.find((tipo) => tipo.codigo === item.tipo)?.corto || item.tipo_etiqueta;
      const suyos = diasEntre(item.created_at);
      const repetido = n > 0 && item.created_at === items[n - 1].created_at && item.detalle === items[n - 1].detalle;
      const texto = resuelto ? item.nota : !repetido && textoLegible(item.detalle); // lo que se hizo o lo que contó
      return <div key={item.id} className="sv-problema">
        <div className="sv-problema-linea">
          <p className="sv-tipo" data-tipo={item.tipo}><Icon name={ICONO[item.tipo]} />{nombre}{suyos === dias ? null : <small>{suyos ? textoDias(suyos) : "Hoy"}</small>}</p>
          {puede && !resuelto ? <button type="button" className="rc-boton is-listo" disabled={ocupado} aria-label={`Ya se resolvió: ${nombre}, ${persona}`} onClick={() => pasar(item, "RESUELTO", "resuelto")}><Icon name="checkCircle" />Ya se resolvió</button> : null}
        </div>
        {item.estado === "EN_ATENCION" ? <p className="sv-en-atencion">En atención desde el {fechaBreve(item.atendido_en)}</p> : null}
        {texto ? <p className="sv-detalle">{texto}</p> : null}
      </div>;
    })}
    <p className="sv-ficha-pie">
      <span>{fechaBreve(desde)}{resuelto && tardo(primero) !== "El mismo día" ? ` – ${fechaBreve(primero.resuelto_en)}` : ""}{llamadas > 1 ? <em>{llamadas} llamadas</em> : null}</span>
      <b className={resuelto ? "is-lista" : dias > DIAS_LARGO ? "is-larga" : ""}>{resuelto ? <><Icon name="checkCircle" />{tardo(primero)}</> : dias ? `${textoDias(dias)} esperando` : "De hoy"}</b>
    </p>
    {abierta ? <FichaReclamo items={items} puede={puede} impresoPor={impresoPor} onPasar={pasar} onBorrar={onBorrar} onCerrar={() => setAbierta(false)} /> : null}
  </li>;
}
