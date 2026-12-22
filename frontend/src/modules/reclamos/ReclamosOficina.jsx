import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import BuscarEntrega from "./BuscarEntrega";
import ExpedienteReclamo from "./ExpedienteReclamo";
import FiltroFecha from "./FiltroFecha";
import LineaEspera from "./LineaEspera";
import ReporteReclamos from "./ReporteReclamos";
import { diasDe, filtrosEnPalabras, nombreDe, tecnicoDe, tonoDe } from "./reclamosMesa";
import { documentos, fechaBreve, fechaHora, haceCuanto, periodoHn, plural, textoError, textoLegible, tituloPeriodo } from "./reclamosFormato";

const ANCHO_LADO = "(min-width: 1180px)";

// Mesa de trabajo de la oficina: buscar quién entregó, ver quién lleva más tiempo esperando
// y despachar los reclamos con su expediente al lado. Los datos los trae ReclamosWorkspace.
export default function ReclamosOficina({ apiFetch, user, showAlert, data, error, cargando, filtros, busqueda, onBuscar, onCambiar, onLimpiar, onRecargar, onAccion, onRegistrado, seleccion, onSeleccion, paginas, focoId, onFocoUsado }) {
  const [abiertoId, setAbiertoId] = useState(null);
  const [resaltado, setResaltado] = useState(null);
  const [reporte, setReporte] = useState(null);
  const [paso, setPaso] = useState("");
  const [errorReporte, setErrorReporte] = useState("");
  const [archivando, setArchivando] = useState(false);
  const alLado = useMedia(ANCHO_LADO);
  const listaRef = useRef(null);
  const ladoRef = useAltoVisible(alLado);

  const permisos = data?.permisos || {};
  const resumen = data?.resumen || {};
  const items = data?.items || [];
  const abiertos = data?.abiertos || items.filter((item) => item.estado !== "CERRADO");
  const total = data?.total || 0;
  const enArchivo = filtros.estado === "CERRADO";
  const tecnicos = data?.por_tecnico || [];
  const registran = data?.por_registro || [];
  // Al cambiar de fecha, el técnico elegido puede no tener reclamos: su nombre se conserva.
  const hallado = tecnicos.find((fila) => String(fila.id ?? "sin") === filtros.responsable)?.nombre;
  const nombreElegido = useRef("");
  if (hallado) nombreElegido.current = hallado;
  const tecnico = filtros.responsable ? hallado || nombreElegido.current : undefined;
  const conFiltro = Boolean(filtros.q || filtros.responsable || filtros.registro || filtros.fecha);
  const expediente = abiertoId ? items.find((item) => item.id === abiertoId) || abiertos.find((item) => item.id === abiertoId) || null : null;
  const enPagina = items.some((item) => item.id === abiertoId);
  const elegidos = [...seleccion.values()].map((item) => items.find((otro) => otro.id === item.id) || abiertos.find((otro) => otro.id === item.id) || item);
  const porArchivar = elegidos.filter((item) => item.estado === "RESPONDIDO");
  const todosEnPagina = items.length > 0 && items.every((item) => seleccion.has(item.id));

  const cerrarExpediente = useCallback(() => {
    const id = abiertoId;
    setAbiertoId(null);
    window.requestAnimationFrame(() => listaRef.current?.querySelector(`[data-reclamo="${id}"]`)?.focus({ preventScroll: true }));
  }, [abiertoId]);
  useEffect(() => {
    if (!abiertoId || reporte) return undefined;
    const tecla = (event) => { if (event.key === "Escape" && !/^(INPUT|TEXTAREA|SELECT)$/.test(event.target.tagName)) cerrarExpediente(); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [abiertoId, cerrarExpediente, reporte]);

  // El aviso de la campana abre su reclamo; si ya no está abierto, lo dice.
  useEffect(() => {
    if (!focoId || !data) return;
    if (items.some((item) => item.id === focoId) || abiertos.some((item) => item.id === focoId)) {
      setAbiertoId(focoId);
      window.requestAnimationFrame(() => (listaRef.current?.querySelector(`[data-reclamo="${focoId}"]`) || ladoRef.current)?.scrollIntoView({ block: "center" }));
    } else showAlert?.(`El reclamo #${focoId} ya se archivó. Búscalo en Archivo.`);
    onFocoUsado?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoId, data]);

  const abrir = (reclamo) => setAbiertoId((actual) => (actual === reclamo.id ? null : reclamo.id));
  const abrirPunto = (reclamo) => {
    setAbiertoId(reclamo.id);
    window.requestAnimationFrame(() => listaRef.current?.querySelector(`[data-reclamo="${reclamo.id}"]`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }));
  };
  const siguiente = () => {
    const lugar = items.findIndex((item) => item.id === abiertoId);
    const otro = lugar < 0 ? null : items[lugar + 1] || items[lugar - 1];
    setAbiertoId(alLado && otro ? otro.id : null);
  };
  const recorrer = (event) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    if (!event.target.matches("[data-reclamo]")) return;
    const filas = [...listaRef.current.querySelectorAll("[data-reclamo]")];
    const otra = filas[filas.indexOf(event.target) + (event.key === "ArrowDown" ? 1 : -1)];
    if (!otra) return;
    event.preventDefault();
    otra.focus();
    if (alLado && abiertoId) setAbiertoId(Number(otra.dataset.reclamo));
  };

  const alternar = (reclamo) => onSeleccion((actual) => {
    const mapa = new Map(actual);
    if (mapa.has(reclamo.id)) mapa.delete(reclamo.id); else mapa.set(reclamo.id, reclamo);
    return mapa;
  });
  const alternarPagina = () => onSeleccion((actual) => {
    const mapa = new Map(actual);
    items.forEach((item) => (todosEnPagina ? mapa.delete(item.id) : mapa.set(item.id, item)));
    return mapa;
  });

  const generar = async ({ lista, cuales, formato, porTecnico = false, modo }) => {
    setErrorReporte(""); setPaso("Preparando…");
    try {
      const { generarReporteReclamos, leerTodos } = await import("./reclamosReporte");
      const reclamos = lista || (cuales === "elegidos" ? elegidos : await leerTodos(apiFetch, filtros));
      if (!reclamos.length) throw new Error("Ya no hay reclamos con estos filtros.");
      await generarReporteReclamos({
        apiFetch, lista: reclamos, formato, porTecnico, modo, onPaso: setPaso, impresoPor: user?.full_name || user?.username || "",
        filtros: lista || cuales === "elegidos" ? plural(reclamos.length, "reclamo elegido", "reclamos elegidos") : filtrosEnPalabras(filtros, tecnico)
      });
      setReporte(null);
    } catch (reason) {
      const mensaje = textoError(reason, "Sin conexión: el reporte necesita señal.");
      if (lista) showAlert?.(mensaje, "error"); else setErrorReporte(mensaje);
    } finally { setPaso(""); }
  };
  const archivarElegidos = async () => {
    setArchivando(true);
    const hechos = [];
    try {
      for (const item of porArchivar) { await onAccion(`/entregas/reclamos/${item.id}/cerrar`, { method: "POST" }, "No se pudo archivar el reclamo.", { sinRecargar: true }); hechos.push(item.id); }
      showAlert?.(`${plural(hechos.length, "reclamo archivado", "reclamos archivados")}.`);
    } catch (reason) {
      showAlert?.(`${textoError(reason)} ${hechos.length ? `Se archivaron ${hechos.length} de ${porArchivar.length}.` : "No se archivó ninguno."}`, "error");
    } finally {
      onSeleccion((actual) => new Map([...actual].filter(([id]) => !hechos.includes(id))));
      if (hechos.includes(abiertoId)) setAbiertoId(null);
      setArchivando(false);
      onRecargar({ silencioso: true });
    }
  };

  const panel = (reclamo) => <ExpedienteReclamo
    key={reclamo.id} reclamo={reclamo} userId={user?.id} permisos={permisos} elegido={seleccion.has(reclamo.id)} sacando={paso}
    onElegir={() => alternar(reclamo)} onSacar={(modo) => generar({ lista: [reclamo], formato: "fichas", modo })}
    onAccion={onAccion} onSiguiente={siguiente} onCerrarPanel={cerrarExpediente} />;

  // Con una fecha elegida, las pestañas cuentan solo lo que entró en ella.
  const cuenta = (...estados) => estados.reduce((suma, estado) => suma + (data?.conteos?.[estado] || 0), 0);
  const pestanas = [
    ["ABIERTOS", "Abiertos", cuenta("SIN_RESPUESTA", "RESPONDIDO")],
    ["SIN_RESPUESTA", "Sin respuesta", cuenta("SIN_RESPUESTA")],
    ["RESPONDIDO", "Respondidos", cuenta("RESPONDIDO")],
    ["CERRADO", "Archivo", cuenta("CERRADO")],
    ["TODOS", "Todos", cuenta("SIN_RESPUESTA", "RESPONDIDO", "CERRADO")]
  ];

  const filas = (lista) => lista.map((reclamo) => {
    const activo = abiertoId === reclamo.id;
    const dias = diasDe(reclamo);
    const marcado = seleccion.has(reclamo.id);
    return <li key={reclamo.id} className={`rc-fila is-${tonoDe(reclamo)}${activo ? " is-activo" : ""}${marcado ? " is-elegido" : ""}${resaltado === reclamo.id ? " is-nuevo" : ""}`}>
      <label className="rc-fila-casilla" title="Elegir para el reporte"><input type="checkbox" checked={marcado} onChange={() => alternar(reclamo)} aria-label={`Elegir el reclamo #${reclamo.id} de ${nombreDe(reclamo)}`} /></label>
      <button type="button" className="rc-fila-abrir" data-reclamo={reclamo.id} aria-expanded={activo} onClick={() => abrir(reclamo)}>
        <span className="rc-fila-dias">{reclamo.estado === "CERRADO" ? <Icon name="archive" /> : <><strong>{dias || "Hoy"}</strong>{dias ? <small>{dias === 1 ? "día" : "días"}</small> : null}</>}</span>
        <span className="rc-fila-quien"><strong>{nombreDe(reclamo)}</strong><small><b>{reclamo.clave_catastral || `Abonado ${reclamo.numero_abonado}`}</b>{reclamo.barrio_nombre ? ` ${reclamo.barrio_nombre}` : ""}</small></span>
        <span className="rc-fila-queja"><strong>{reclamo.motivo_etiqueta}{reclamo.cantidad > 1 ? ` · ${documentos(reclamo.cantidad, reclamo.tipo_documento)}` : ""}</strong><small>{textoLegible(reclamo.detalle) || documentos(reclamo.cantidad, reclamo.tipo_documento)}</small><small className="rc-fila-registro"><span title={reclamo.created_by_nombre}>Registró {reclamo.created_by_nombre || "la oficina"}</span><time dateTime={reclamo.created_at} title={fechaHora(reclamo.created_at)}>{fechaBreve(reclamo.created_at)}</time></small></span>
        <span className="rc-fila-tecnico"><strong>{tecnicoDe(reclamo)}</strong><small className={`rc-estado is-${tonoDe(reclamo)}`}>{reclamo.estado === "CERRADO" ? "Archivado" : reclamo.estado === "RESPONDIDO" ? `Respondió ${haceCuanto(reclamo.respondido_en)}` : "Sin respuesta"}</small></span>
      </button>
      {activo && !alLado ? <div className="rc-fila-exp">{panel(reclamo)}</div> : null}
    </li>;
  });

  const grupos = enArchivo && data?.periodos ? agruparPorPeriodo(items, data.periodos, data.agrupar || filtros.agrupar) : null;

  return <section className="rc" aria-labelledby="rc-titulo" aria-busy={cargando}>
    <header className="rc-head">
      <div>
        <h1 id="rc-titulo">Reclamos de entrega</h1>
        <p>{!data ? "Cargando…" : resumen.sin_respuesta
          ? <><strong className={abiertos.some((item) => tonoDe(item) === "rojo") ? "is-rojo" : ""}>{plural(resumen.sin_respuesta, "reclamo espera", "reclamos esperan")} respuesta</strong>. El más antiguo entró {haceCuanto(resumen.mas_antiguo_sin_respuesta)}.</>
          : resumen.respondido ? `Todos tienen respuesta. Falta archivar ${resumen.respondido}.` : "Nadie espera respuesta."}</p>
      </div>
      <div className="rc-head-acciones">
        <button type="button" className="rc-icono-boton" onClick={() => onRecargar()} disabled={cargando} aria-label="Actualizar" title="Actualizar"><Icon name="refresh" /></button>
        <button type="button" className="rc-boton" disabled={!data || (!total && !seleccion.size)} onClick={() => { setErrorReporte(""); setReporte(seleccion.size ? "elegidos" : "lista"); }}><Icon name="print" />Imprimir o PDF</button>
      </div>
    </header>

    <BuscarEntrega apiFetch={apiFetch} puedeRegistrar={Boolean(permisos.registrar)} motivos={data?.motivos || []}
      onVerReclamo={(texto) => { onLimpiar(texto); listaRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }}
      onRegistrado={(reclamo) => { setResaltado(reclamo.id); setAbiertoId(alLado ? reclamo.id : null); onRegistrado(reclamo); }} />

    <LineaEspera abiertos={abiertos} abiertoId={abiertoId} responsable={filtros.responsable} onAbrir={abrirPunto} />

    <div className="rc-mesa">
      <section className="rc-bandeja" aria-label="Lista de reclamos">
        <div className="rc-pestanas" role="group" aria-label="Estado">
          {pestanas.map(([valor, rotulo, cantidad]) => <button type="button" key={valor} className={filtros.estado === valor ? "is-activo" : ""} aria-pressed={filtros.estado === valor} onClick={() => onCambiar({ estado: valor })}>
            {rotulo}<span>{data ? cantidad : "–"}</span>
          </button>)}
        </div>
        <div className="rc-filtros">
          <label className="rc-fila-casilla" title="Elegir toda la página"><input type="checkbox" checked={todosEnPagina} disabled={!items.length} ref={(nodo) => { if (nodo) nodo.indeterminate = !todosEnPagina && items.some((item) => seleccion.has(item.id)); }} onChange={alternarPagina} aria-label="Elegir todos los de esta página" /></label>
          <div className="rc-filtros-campos">
          <label className="rc-filtro-texto"><span className="rc-sr">Buscar en la lista</span><Icon name="search" /><input value={busqueda} onChange={(event) => onBuscar(event.target.value)} placeholder="Nombre, clave o barrio" /></label>
          <FiltroFecha valor={filtros.fecha} primero={data?.primero} onCambiar={(fecha) => onCambiar({ fecha })} />
          <select value={filtros.responsable} onChange={(event) => onCambiar({ responsable: event.target.value })} aria-label="Técnico">
            <option value="">Técnico: todos</option>
            {filtros.responsable && !hallado ? <option value={filtros.responsable}>{tecnico || "Técnico elegido"}</option> : null}
            {tecnicos.map((fila) => <option key={fila.id ?? "sin"} value={String(fila.id ?? "sin")}>{fila.nombre}</option>)}
          </select>
          <select value={filtros.registro} onChange={(event) => onCambiar({ registro: event.target.value })} aria-label="Quién lo registró">
            <option value="">Registró: todos</option>
            {filtros.registro && !registran.some((fila) => fila.nombre === filtros.registro) ? <option value={filtros.registro}>{filtros.registro}</option> : null}
            {registran.map((fila) => <option key={fila.nombre} value={fila.nombre}>{fila.nombre} ({fila.total})</option>)}
          </select>
          {enArchivo ? <select value={filtros.agrupar} onChange={(event) => onCambiar({ agrupar: event.target.value })} aria-label="Agrupar el archivo"><option value="dia">Por día</option><option value="mes">Por mes</option><option value="anio">Por año</option></select>
            : <select value={filtros.orden} onChange={(event) => onCambiar({ orden: event.target.value })} aria-label="Orden"><option value="ANTIGUOS">Más antiguos primero</option><option value="RECIENTES">Más recientes primero</option></select>}
          {conFiltro ? <button type="button" className="rc-enlace" onClick={() => onLimpiar("", filtros.estado)}>Quitar filtros</button> : null}
          </div>
        </div>

        {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={() => onRecargar()}>Reintentar</button></p> : null}
        <div ref={listaRef} className="rc-lista-marco" onKeyDown={recorrer}>
          {!data && !error ? <ol className="rc-lista is-cargando" aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => <li key={n}><span /><span /><span /></li>)}</ol> : null}
          {data && !items.length && !error ? <div className="rc-vacio">
            <strong>{conFiltro ? "Nada con estos filtros" : enArchivo ? "Todavía no hay reclamos archivados" : filtros.estado === "RESPONDIDO" ? "Nada por archivar" : "Nadie está esperando"}</strong>
            <span>{conFiltro ? "Prueba con otra fecha, otro técnico u otra clave, o quita los filtros." : enArchivo ? "Cuando archives un reclamo, se guarda aquí por día, mes y año." : filtros.estado === "RESPONDIDO" ? "Cuando un técnico responda, su reclamo llega aquí." : "Cuando un abonado reclame, busca su clave arriba y registra el reclamo."}</span>
          </div> : null}
          {grupos ? grupos.map((grupo) => <section key={grupo.periodo} aria-label={grupo.titulo}>
            <h3 className="rc-grupo-head"><span>{grupo.titulo}</span><small>{plural(grupo.total, "reclamo", "reclamos")}{grupo.items.length < grupo.total ? ` · ${grupo.items.length} en esta página` : ""}</small></h3>
            <ol className="rc-lista">{filas(grupo.items)}</ol>
          </section>) : items.length ? <ol className="rc-lista">{filas(items)}</ol> : null}
        </div>
        {paginas}

        {seleccion.size ? <div className="rc-seleccion" role="region" aria-label="Reclamos elegidos">
          <strong>{plural(seleccion.size, "elegido", "elegidos")}</strong>
          <button type="button" className="rc-enlace" onClick={() => onSeleccion(new Map())}>Quitar todos</button>
          <span />
          {permisos.cerrar && porArchivar.length ? <button type="button" className="rc-boton" disabled={archivando} onClick={archivarElegidos}><Icon name="archive" />{archivando ? "Archivando…" : porArchivar.length === seleccion.size ? `Archivar ${porArchivar.length}` : porArchivar.length === 1 ? "Archivar el respondido" : `Archivar los ${porArchivar.length} respondidos`}</button> : null}
          <button type="button" className="rc-boton is-primario" onClick={() => { setErrorReporte(""); setReporte("elegidos"); }}><Icon name="print" />Imprimir o PDF</button>
        </div> : null}
      </section>

      {alLado || (expediente && !enPagina) ? <aside ref={ladoRef} className="rc-lado" aria-label={expediente ? "Expediente" : "Por técnico"}>
        {expediente ? panel(expediente) : <PorTecnico filas={data?.por_tecnico} activo={filtros.responsable} onElegir={(id) => onCambiar({ responsable: filtros.responsable === id ? "" : id })} />}
      </aside> : null}
    </div>

    {reporte ? <ReporteReclamos elegidos={seleccion.size} enLista={total} filtros={filtrosEnPalabras(filtros, tecnico)} inicial={reporte} paso={paso} error={errorReporte} onGenerar={generar} onCerrar={() => setReporte(null)} /> : null}
  </section>;
}

function useMedia(consulta) {
  const [cumple, setCumple] = useState(() => window.matchMedia(consulta).matches);
  useEffect(() => {
    const media = window.matchMedia(consulta);
    const cambiar = () => setCumple(media.matches);
    cambiar();
    media.addEventListener("change", cambiar);
    return () => media.removeEventListener("change", cambiar);
  }, [consulta]);
  return cumple;
}

// El panel de al lado mide lo que queda a la vista, para que sus botones no caigan bajo el
// borde de la pantalla mientras no se ha bajado.
function useAltoVisible(activo) {
  const ref = useRef(null);
  useEffect(() => {
    if (!activo) return undefined;
    let cuadro = 0;
    const medir = () => {
      cuadro = 0;
      const lado = ref.current;
      if (lado) lado.style.setProperty("--alto", `${Math.max(340, window.innerHeight - Math.max(72, lado.getBoundingClientRect().top) - 14)}px`);
    };
    const pedir = () => { cuadro ||= window.requestAnimationFrame(medir); };
    medir();
    const observador = new ResizeObserver(pedir);
    observador.observe(document.body);
    window.addEventListener("scroll", pedir, { passive: true });
    window.addEventListener("resize", pedir);
    return () => { window.cancelAnimationFrame(cuadro); observador.disconnect(); window.removeEventListener("scroll", pedir); window.removeEventListener("resize", pedir); };
  }, [activo]);
  return ref;
}

// Junta las filas de la página bajo su periodo de archivo, con el total de cada periodo.
const agruparPorPeriodo = (items, periodos, agrupar) => {
  const totales = new Map(periodos.map((item) => [item.periodo, item.total]));
  const grupos = new Map();
  for (const item of items) {
    const periodo = periodoHn(item.cerrado_en, agrupar);
    if (!grupos.has(periodo)) grupos.set(periodo, { periodo, titulo: tituloPeriodo(periodo, agrupar), total: totales.get(periodo) || 0, items: [] });
    grupos.get(periodo).items.push(item);
  }
  return [...grupos.values()].map((grupo) => ({ ...grupo, total: Math.max(grupo.total, grupo.items.length) }));
};

// Mientras no hay un expediente abierto: cuánto lleva cada técnico, todos en la misma escala.
function PorTecnico({ filas, activo, onElegir }) {
  const lista = filas || [];
  const maximo = Math.max(1, ...lista.map((fila) => fila.sin_respuesta + fila.respondido));
  return <section className="rc-equipo">
    <h2>Por técnico</h2>
    <p className="rc-nota">{!filas ? "Cargando…" : lista.length ? "Toca uno para ver solo los suyos, o un reclamo para abrirlo." : "Nadie tiene reclamos en estas fechas."}</p>
    <ul>{lista.map((fila) => {
      const id = String(fila.id ?? "sin");
      const abiertos = fila.sin_respuesta + fila.respondido;
      const detalle = [fila.sin_respuesta ? `${fila.sin_respuesta} sin respuesta` : "", fila.respondido ? plural(fila.respondido, "respondido", "respondidos") : "", fila.cerrado ? plural(fila.cerrado, "archivado", "archivados") : ""].filter(Boolean).join(" · ");
      return <li key={id}><button type="button" className={activo === id ? "is-activo" : ""} aria-pressed={activo === id} onClick={() => onElegir(id)}>
        <strong>{fila.nombre}</strong><b>{abiertos || ""}</b>
        {abiertos ? <span className="rc-barra" aria-hidden="true" style={{ "--escala": abiertos / maximo }}>
          {fila.sin_respuesta ? <i className="is-rojo" style={{ flexGrow: fila.sin_respuesta }} /> : null}{fila.respondido ? <i className="is-azul" style={{ flexGrow: fila.respondido }} /> : null}
        </span> : null}
        <small>{detalle}</small>
      </button></li>;
    })}</ul>
  </section>;
}
