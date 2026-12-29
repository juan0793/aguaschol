import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "./FiltroFecha";
import InformeReclamos from "./InformeReclamos";
import ReclamoPasos from "./ReclamoPasos";
import RegistrarReclamo from "./RegistrarReclamo";
import ReporteReclamos from "./ReporteReclamos";
import TableroReclamos from "./TableroReclamos";
import { atrasado, diasDe, diasEnResolver, filtrosEnPalabras, gruposPorTramo, nombreDe, tecnicoDe, unDecimal } from "./reclamosMesa";
import { DIAS_ATRASO, documentos, fechaBreve, fechaHora, periodoHn, plural, textoError, textoLegible, tituloPeriodo } from "./reclamosFormato";
import "./reclamosOficina.css";

const VISTAS = [["tablero", "Tablero", "dashboard"], ["lista", "Lista", "menu"], ["archivo", "Archivo", "archive"]];
const AVISO_MS = 8000;
const json = (cuerpo) => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });

// La mesa de la oficina: el tablero dice qué le falta a cada reclamo, la lista sirve para
// despachar varios y el archivo guarda lo resuelto. Los datos los trae ReclamosWorkspace.
export default function ReclamosOficina({ apiFetch, user, showAlert, data, error, cargando, filtros, busqueda, onBuscar, onCambiar, onLimpiar, onRecargar, onAccion, onRegistrado, seleccion, onSeleccion, paginas, focoId, onFocoUsado }) {
  const [vista, setVista] = useState("tablero");
  const [abierto, setAbierto] = useState(null);
  const [reporte, setReporte] = useState(null);
  const [paso, setPaso] = useState("");
  const [errorReporte, setErrorReporte] = useState("");
  const [enviando, setEnviando] = useState("");
  const [aviso, setAviso] = useState(null); // { texto, rotulo, correr }
  const numeroAviso = useRef(0);

  const permisos = data?.permisos || {};
  const puedeSolucionar = user?.role === "reclamos" && !user.preview && permisos.cerrar;
  const soluciones = data?.soluciones || [];
  const cifras = data?.cifras || {};
  const items = data?.items || [];
  const total = data?.total || 0;
  const enArchivo = vista === "archivo";
  // Al cambiar de vista no se muestra la lista de la otra mientras llega la nueva.
  const listo = Boolean(data) && (vista === "tablero" || (data.estado === "CERRADO") === enArchivo);
  const tecnicos = data?.por_tecnico || [];
  const registran = data?.por_registro || [];
  const hoy = periodoHn(new Date().toISOString());
  const mes = hoy.slice(0, 7);
  // Al cambiar de fecha, el técnico elegido puede no tener reclamos: su nombre se conserva.
  const hallado = tecnicos.find((fila) => String(fila.id ?? "sin") === filtros.responsable)?.nombre;
  const nombreElegido = useRef("");
  if (hallado) nombreElegido.current = hallado;
  const tecnico = filtros.responsable ? hallado || nombreElegido.current || "Técnico elegido" : undefined;
  const conFiltro = Boolean(filtros.q || filtros.responsable || filtros.registro || filtros.fecha || filtros.atrasados);
  const buscarEn = [items, data?.abiertos, data?.cerrados_hoy];
  const vigente = (reclamo) => buscarEn.map((lista) => lista?.find((item) => item.id === reclamo.id)).find(Boolean) || reclamo;
  const elegidos = [...seleccion.values()].map(vigente);
  const porArchivar = elegidos.filter((item) => item.estado === "RESPONDIDO");
  const porRecordar = elegidos.filter((item) => item.estado === "SIN_RESPUESTA" && item.responsable);

  const avisar = useCallback((texto, correr = null, rotulo = "Deshacer") => { numeroAviso.current += 1; setAviso({ texto, correr, rotulo, numero: numeroAviso.current }); }, []);
  useEffect(() => {
    if (!aviso) return undefined;
    const espera = window.setTimeout(() => setAviso(null), AVISO_MS);
    return () => window.clearTimeout(espera);
  }, [aviso]);

  // El aviso de la campana abre su reclamo; si ya no está abierto, lo dice.
  useEffect(() => {
    if (!focoId || !data) return;
    const hallazgo = buscarEn.map((lista) => lista?.find((item) => item.id === focoId)).find(Boolean);
    if (hallazgo) setAbierto(hallazgo);
    else showAlert?.(`El reclamo #${focoId} ya se archivó. Búscalo en Archivo.`);
    onFocoUsado?.();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focoId, data]);

  const irA = (nueva, nuevos = {}) => {
    setVista(nueva);
    onSeleccion(new Map());
    onLimpiar({ estado: nueva === "archivo" ? "CERRADO" : "ABIERTOS", ...nuevos });
  };
  // Las cifras son atajos: la que ya está puesta se quita al tocarla otra vez.
  const atajo = (puesto, nuevos) => (puesto ? onLimpiar({ estado: "ABIERTOS" }) : enArchivo ? irA("tablero", nuevos) : onLimpiar({ estado: "ABIERTOS", ...nuevos }));
  const enHoy = !enArchivo && filtros.fecha === hoy;
  const enMes = enArchivo && filtros.fecha === mes;

  const alternar = (lista, si) => onSeleccion((actual) => {
    const mapa = new Map(actual);
    lista.forEach((item) => (si ? mapa.set(item.id, item) : mapa.delete(item.id)));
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
      const mensaje = textoError(reason, "Sin conexión: la hoja necesita señal.");
      if (lista) showAlert?.(mensaje, "error"); else setErrorReporte(mensaje);
    } finally { setPaso(""); }
  };
  // Uno por uno: si algo falla a medias, se dice cuántos quedaron y los demás siguen elegidos.
  const enSerie = async (lista, ruta, cuerpo, mensaje) => {
    const hechos = [];
    let fallo = null;
    try { for (const item of lista) { await onAccion(`/entregas/reclamos/${item.id}/${ruta}`, json(cuerpo), mensaje, { sinRecargar: true }); hechos.push(item); } }
    catch (reason) { fallo = reason; }
    onRecargar({ silencioso: true });
    return { hechos, fallo };
  };
  const archivarElegidos = async (solucion) => {
    setEnviando("archivar");
    const { hechos, fallo } = await enSerie(porArchivar, "cerrar", { solucion }, "No se pudo archivar el reclamo.");
    setEnviando("");
    alternar(hechos, false);
    if (fallo) showAlert?.(`${textoError(fallo)} ${hechos.length ? `Se archivaron ${hechos.length} de ${porArchivar.length}.` : "No se archivó ninguno."}`, "error");
    if (hechos.length) avisar(`${plural(hechos.length, "reclamo archivado", "reclamos archivados")}.`, async () => { const vuelta = await enSerie(hechos, "reabrir", { deshacer: true }, "No se pudo deshacer."); if (vuelta.fallo) throw vuelta.fallo; });
  };
  const recordarElegidos = async () => {
    setEnviando("recordar");
    try {
      const { recordados, tecnicos: avisados, sin_usuario: sinUsuario } = await onAccion("/entregas/reclamos/recordar", json({ ids: porRecordar.map((item) => item.id) }), "No se pudo enviar el recordatorio.");
      avisar(`Recordatorio enviado a ${avisados.length === 1 ? avisados[0] : plural(avisados.length, "técnico", "técnicos")} por ${plural(recordados, "reclamo", "reclamos")}.${sinUsuario?.length ? ` ${sinUsuario.join(", ")} no usa la app.` : ""}${!sinUsuario?.length && recordados < porRecordar.length ? " A los demás ya se les recordó hace poco." : ""}`);
      onSeleccion(new Map());
    } catch (reason) { showAlert?.(textoError(reason), "error"); }
    setEnviando("");
  };
  const correrAviso = async () => {
    const { correr } = aviso;
    setAviso(null);
    try { await correr(); } catch (reason) { showAlert?.(textoError(reason), "error"); }
  };
  const franja = aviso ? <div className="rcm-aviso" role="status" key={aviso.numero}><Icon name="check" /><span>{aviso.texto}</span>{aviso.correr ? <button type="button" onClick={correrAviso}>{aviso.rotulo}</button> : null}</div> : null;

  const fila = (reclamo) => {
    const cerrado = reclamo.estado === "CERRADO";
    const dias = cerrado ? diasEnResolver(reclamo) : diasDe(reclamo);
    const marcado = seleccion.has(reclamo.id);
    return <li key={reclamo.id} className={`rcm-fila${marcado ? " is-elegida" : ""}`}>
      <input type="checkbox" checked={marcado} onChange={() => alternar([reclamo], !marcado)} aria-label={`Elegir el reclamo de ${nombreDe(reclamo)}`} />
      <button type="button" data-reclamo={reclamo.id} aria-haspopup="dialog" onClick={() => setAbierto(reclamo)}>
        <span className={`rcm-fila-dias${atrasado(reclamo) ? " is-rojo" : ""}`} title={cerrado ? "Lo que tardó en resolverse" : "Lo que lleva esperando"}><strong>{dias || (cerrado ? "0" : "Hoy")}</strong>{dias || cerrado ? (dias === 1 ? "día" : "días") : ""}</span>
        <span className="rcm-fila-quien"><strong>{nombreDe(reclamo)}</strong><small>{[reclamo.clave_catastral || `Abonado ${reclamo.numero_abonado}`, reclamo.barrio_nombre].filter(Boolean).join(", ")}</small></span>
        <span className="rcm-fila-queja"><strong>{reclamo.motivo_etiqueta}{reclamo.cantidad > 1 ? `, ${documentos(reclamo.cantidad, reclamo.tipo_documento)}` : ""}</strong><small className={reclamo.veces > 1 ? "is-rojo" : ""}>{reclamo.veces > 1 ? `Ha reclamado ${reclamo.veces} veces` : textoLegible(reclamo.detalle) || documentos(reclamo.cantidad, reclamo.tipo_documento)}</small></span>
        <span className="rcm-fila-tecnico"><strong>{tecnicoDe(reclamo)}</strong>{cerrado ? <small className="is-verde">{reclamo.solucion?.etiqueta || "Archivado"}</small> : reclamo.respuesta ? <small className="is-azul">Respondió: {textoLegible(reclamo.respuesta)}</small> : <small className={atrasado(reclamo) ? "is-rojo" : ""}>{reclamo.devuelto ? "Devuelto, sin respuesta" : "Sin respuesta"}</small>}</span>
        <span className="rcm-fila-registro"><small title={cerrado ? "Quién lo archivó" : "Quién lo registró"}>{cerrado ? `Archivó ${reclamo.cerrado_por_nombre || "la oficina"}` : `Registró ${reclamo.created_by_nombre || "la oficina"}`}</small><small title={fechaHora(cerrado ? reclamo.cerrado_en : reclamo.created_at)}>{fechaBreve(cerrado ? reclamo.cerrado_en : reclamo.created_at)}</small></span>
        <Icon name="chevronRight" />
      </button>
    </li>;
  };
  const grupos = !listo || vista === "tablero" ? [] : enArchivo && data.periodos ? agruparPorPeriodo(items, data.periodos, data.agrupar || filtros.agrupar)
    : filtros.estado === "TODOS" || filtros.orden === "RECIENTES" ? [{ llave: "todos", titulo: filtros.orden === "RECIENTES" ? "Del más nuevo al más viejo" : "Del más viejo al más nuevo", items, total }]
      : gruposPorTramo(items, data.tramos);
  const contar = { lista: (data?.resumen?.sin_respuesta || 0) + (data?.resumen?.respondido || 0), archivo: cifras.archivados };
  const abiertosTotal = contar.lista;

  if (vista === "informes") return <section className="rc rcm" aria-labelledby="rc-titulo">
    <InformeReclamos apiFetch={apiFetch} primero={data?.primero} hoy={hoy} impresoPor={user?.full_name || user?.username || ""} onVolver={() => irA("tablero")} />
  </section>;

  return <section className="rc rcm" aria-labelledby="rc-titulo" aria-busy={cargando}>
    <header className="rcm-cabeza">
      <div><h1 id="rc-titulo">Reclamos de entrega</h1><p>{!data ? "Cargando…" : abiertosTotal ? plural(abiertosTotal, "reclamo abierto", "reclamos abiertos") : "Ningún reclamo abierto"}</p></div>
      <RegistrarReclamo apiFetch={apiFetch} puedeRegistrar={Boolean(permisos.registrar)} motivos={data?.motivos || []}
        onVerReclamo={(texto) => irA("lista", { q: texto })}
        onRegistrado={(reclamo) => { onRegistrado(reclamo); avisar(`Reclamo #${reclamo.id} registrado${reclamo.responsable ? ` para ${reclamo.responsable.nombre}` : ", sin técnico"}.`, () => setAbierto(reclamo), "Abrir"); }} />
      <div className="rcm-cabeza-acciones">
        <button type="button" className="rc-boton" onClick={() => setVista("informes")}><Icon name="barChart" />Reportes</button>
        <button type="button" className="rc-icono-boton" onClick={() => onRecargar()} disabled={cargando} aria-label="Actualizar" title="Actualizar"><Icon name="refresh" /></button>
      </div>
    </header>

    <div className="rcm-cifras" role="group" aria-label="Cómo van los reclamos">
      <Cifra tono="rojo" icono="warning" valor={cifras.atrasados} texto="Atrasados sin respuesta" ayuda={`Más de ${DIAS_ATRASO} días esperando al técnico`} puesta={filtros.atrasados} onClick={() => atajo(filtros.atrasados, { atrasados: true })} />
      <Cifra tono="azul" icono="download" valor={cifras.hoy} texto="Entraron hoy" puesta={enHoy} onClick={() => atajo(enHoy, { fecha: hoy })} />
      <Cifra tono="verde" icono="check" valor={cifras.archivados_mes} texto="Archivados este mes" puesta={enMes} onClick={() => (enMes ? irA("archivo") : irA("archivo", { fecha: mes }))} />
      <Cifra tono="ocre" icono="history" valor={cifras.dias_promedio == null ? undefined : unDecimal(cifras.dias_promedio)} vacio="–" texto="Días en promedio para resolver" ayuda="De los archivados este mes. Abre los reportes." onClick={() => setVista("informes")} />
    </div>

    <div className="rcm-barra">
      <div className="rcm-vistas" role="group" aria-label="Cómo verlos">{VISTAS.map(([llave, rotulo, icono]) => <button type="button" key={llave} aria-pressed={vista === llave} onClick={() => vista !== llave && irA(llave)}><Icon name={icono} />{rotulo}{data && contar[llave] != null ? <span>{contar[llave]}</span> : null}</button>)}</div>
      <div className="rcm-filtros">
        <label className="rc-filtro-texto"><span className="rc-sr">Buscar en los reclamos</span><Icon name="search" /><input value={busqueda} onChange={(event) => onBuscar(event.target.value)} placeholder="Nombre, clave o barrio" /></label>
        <FiltroFecha valor={filtros.fecha} primero={data?.primero} etiqueta={enArchivo ? "Fecha en que se archivó" : "Fecha en que entró"} onCambiar={(fecha) => onCambiar({ fecha })} />
        <select value={filtros.responsable} onChange={(event) => onCambiar({ responsable: event.target.value })} aria-label="Técnico">
          <option value="">Técnico: todos</option>
          {filtros.responsable && !hallado ? <option value={filtros.responsable}>{tecnico}</option> : null}
          {tecnicos.map((item) => <option key={item.id ?? "sin"} value={String(item.id ?? "sin")}>{item.nombre}</option>)}
        </select>
        {vista === "lista" ? <select value={filtros.estado} onChange={(event) => onCambiar({ estado: event.target.value, atrasados: false })} aria-label="Estado">
          <option value="ABIERTOS">Abiertos</option><option value="SIN_RESPUESTA">Sin respuesta</option><option value="RESPONDIDO">Respondidos</option><option value="TODOS">Con archivados</option>
        </select> : null}
        <select value={filtros.registro} onChange={(event) => onCambiar({ registro: event.target.value })} aria-label="Quién lo registró">
          <option value="">Registró: todos</option>
          {filtros.registro && !registran.some((item) => item.nombre === filtros.registro) ? <option value={filtros.registro}>{filtros.registro}</option> : null}
          {registran.map((item) => <option key={item.nombre} value={item.nombre}>{item.nombre}</option>)}
        </select>
        {vista === "lista" ? <select value={filtros.orden} onChange={(event) => onCambiar({ orden: event.target.value })} aria-label="Orden"><option value="ANTIGUOS">Más antiguos</option><option value="RECIENTES">Más recientes</option></select> : null}
        {enArchivo ? <select value={filtros.agrupar} onChange={(event) => onCambiar({ agrupar: event.target.value })} aria-label="Agrupar el archivo"><option value="dia">Por día</option><option value="mes">Por mes</option><option value="anio">Por año</option></select> : null}
        {conFiltro ? <button type="button" className="rc-enlace" onClick={() => onLimpiar({ estado: enArchivo ? "CERRADO" : "ABIERTOS" })}>Quitar filtros</button> : null}
      </div>
    </div>

    {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={() => onRecargar()}>Reintentar</button></p> : null}

    {vista === "tablero" ? <>
      <TableroReclamos onSolucionar={puedeSolucionar ? reclamo => setAbierto({ ...reclamo, resolverDirecto: true }) : null} data={data} filtros={filtros} onAbrir={setAbierto} onVerLista={({ estado, ...otros }) => irA(estado === "CERRADO" ? "archivo" : "lista", { responsable: filtros.responsable, registro: filtros.registro, q: filtros.q, fecha: filtros.fecha, atrasados: filtros.atrasados && estado === "SIN_RESPUESTA", estado, ...otros })} />
      {data?.abiertos && abiertosTotal > data.abiertos.length ? <p className="rc-nota">El tablero muestra los {data.abiertos.length} más antiguos de {abiertosTotal}. Los demás están en Lista.</p> : null}
    </> : <div className="rcm-mesa">
      <div className="rcm-lista">
        {!listo && !error ? <ol className="rc-lista is-cargando" aria-hidden="true">{[0, 1, 2, 3, 4].map((n) => <li key={n}><span /><span /><span /></li>)}</ol> : null}
        {listo && !items.length && !error ? <div className="rc-vacio">
          <strong>{conFiltro ? "No hay reclamos con esos filtros" : enArchivo ? "Todavía no hay reclamos archivados" : "Nadie está esperando"}</strong>
          <span>{conFiltro ? "Prueba con otra fecha, otro técnico u otro nombre." : enArchivo ? "Cuando archives un reclamo, se guarda aquí por fecha." : "Cuando un abonado reclame, escribe arriba su clave, abonado o nombre."}</span>
        </div> : null}
        {items.length ? grupos.map((grupo) => {
          const todos = grupo.items.every((item) => seleccion.has(item.id));
          return <section key={grupo.llave} aria-label={grupo.titulo}>
            <h2 className={grupo.rojo ? "is-rojo" : ""}><label><input type="checkbox" checked={todos} ref={(nodo) => { if (nodo) nodo.indeterminate = !todos && grupo.items.some((item) => seleccion.has(item.id)); }} onChange={() => alternar(grupo.items, !todos)} aria-label={`Elegir: ${grupo.titulo}`} />{grupo.titulo}</label><span>{grupo.items.length < grupo.total ? `${grupo.items.length} de ${grupo.total}` : grupo.total}</span></h2>
            <ol>{grupo.items.map(fila)}</ol>
          </section>;
        }) : null}
        {listo && items.length ? <div className="rcm-lista-pie">{paginas}<button type="button" className="rc-boton" onClick={() => { setErrorReporte(""); setReporte("lista"); }}><Icon name="print" />Imprimir la lista</button></div> : null}
        {seleccion.size ? <Elegidos cantidad={seleccion.size} porArchivar={permisos.cerrar ? porArchivar.length : 0} porRecordar={permisos.cerrar ? porRecordar.length : 0} soluciones={soluciones} enviando={enviando}
          onQuitar={() => onSeleccion(new Map())} onImprimir={() => { setErrorReporte(""); setReporte("elegidos"); }} onRecordar={recordarElegidos} onArchivar={archivarElegidos} /> : null}
      </div>
      <PorTecnico filas={data?.por_tecnico} enArchivo={enArchivo} activo={filtros.responsable} onElegir={(id) => onCambiar({ responsable: filtros.responsable === id ? "" : id })} />
    </div>}

    {!abierto ? franja : null}
    {abierto ? <ReclamoPasos desdeOficina={puedeSolucionar} directo={puedeSolucionar && abierto.resolverDirecto} key={abierto.id} reclamo={vigente(abierto)} apiFetch={apiFetch} userId={user?.id} permisos={permisos} soluciones={soluciones} sacando={paso} aviso={franja}
      onAccion={async (...datos) => { const nuevo = await onAccion(...datos); if (nuevo?.id === abierto.id) setAbierto((actual) => actual && { ...actual, ...nuevo }); return nuevo; }}
      onAvisar={avisar} onSacar={(modo) => generar({ lista: [vigente(abierto)], formato: "fichas", modo })} onCerrar={() => setAbierto(null)} /> : null}
    {reporte ? <ReporteReclamos elegidos={seleccion.size} enLista={total} filtros={filtrosEnPalabras(filtros, tecnico)} inicial={reporte} paso={paso} error={errorReporte} onGenerar={generar} onCerrar={() => setReporte(null)} /> : null}
  </section>;
}

function Cifra({ tono, icono, valor, vacio = "–", texto, ayuda, puesta = false, onClick }) {
  return <button type="button" className={`is-${tono}`} aria-pressed={puesta} title={ayuda} onClick={onClick}><span><strong>{valor ?? vacio}</strong><Icon name={icono} /></span>{texto}</button>;
}

function Elegidos({ cantidad, porArchivar, porRecordar, soluciones, enviando, onQuitar, onImprimir, onRecordar, onArchivar }) {
  const [solucion, setSolucion] = useState("ENTREGADA");
  // «No procedía» pide su explicación: se archiva abriendo cada reclamo.
  const sinNota = soluciones.filter((opcion) => !opcion.pide_nota);
  return <div className="rc-seleccion rcm-elegidos" role="region" aria-label="Reclamos elegidos">
    <strong role="status">{plural(cantidad, "elegido", "elegidos")}</strong>
    <button type="button" className="rc-enlace" onClick={onQuitar}>Quitar</button><span />
    <button type="button" className="rc-boton" onClick={onImprimir}><Icon name="print" />Imprimir</button>
    {porRecordar ? <button type="button" className="rc-boton" disabled={Boolean(enviando)} onClick={onRecordar}><Icon name="send" />{enviando === "recordar" ? "Enviando…" : porRecordar === cantidad ? "Recordar al técnico" : `Recordar ${porRecordar} sin respuesta`}</button> : null}
    {porArchivar ? <span className="rcm-elegidos-archivar">
      <select value={solucion} onChange={(event) => setSolucion(event.target.value)} aria-label="Cómo se solucionaron">{sinNota.map((opcion) => <option key={opcion.codigo} value={opcion.codigo}>{opcion.etiqueta}</option>)}</select>
      <button type="button" className="rc-boton is-primario" disabled={Boolean(enviando)} onClick={() => onArchivar(solucion)}><Icon name="archive" />{enviando === "archivar" ? "Archivando…" : porArchivar === cantidad ? "Archivar" : `Archivar ${porArchivar} ${porArchivar === 1 ? "respondido" : "respondidos"}`}</button>
    </span> : null}
  </div>;
}

// Junta las filas de la página bajo su periodo de archivo, con el total de cada periodo.
const agruparPorPeriodo = (items, periodos, agrupar) => {
  const totales = new Map(periodos.map((item) => [item.periodo, item.total]));
  const grupos = new Map();
  for (const item of items) {
    const periodo = periodoHn(item.cerrado_en, agrupar);
    if (!grupos.has(periodo)) grupos.set(periodo, { llave: periodo, titulo: tituloPeriodo(periodo, agrupar).replace(" · ", ", "), total: totales.get(periodo) || 0, items: [] });
    grupos.get(periodo).items.push(item);
  }
  return [...grupos.values()].map((grupo) => ({ ...grupo, total: Math.max(grupo.total, grupo.items.length) }));
};

// Lo abierto de cada técnico, todos en la misma escala; en el archivo, lo ya cerrado. Tocar uno
// deja solo los suyos.
function PorTecnico({ filas, enArchivo, activo, onElegir }) {
  const cuenta = (fila) => (enArchivo ? fila.cerrado : fila.sin_respuesta + fila.respondido);
  const lista = (filas || []).filter((fila) => cuenta(fila) || activo === String(fila.id ?? "sin"));
  if (enArchivo) lista.sort((a, b) => b.cerrado - a.cerrado);
  const maximo = Math.max(1, ...lista.map(cuenta));
  return <aside className="rcm-equipo" aria-labelledby="rcm-equipo-t">
    <h2 id="rcm-equipo-t">{enArchivo ? "Archivados por técnico" : "Abiertos por técnico"}</h2>
    {filas && !lista.length ? <p className="rc-nota">Nadie tiene reclamos en estas fechas.</p> : null}
    <ul>{lista.map((fila) => {
      const id = String(fila.id ?? "sin");
      return <li key={id}><button type="button" aria-pressed={activo === id} onClick={() => onElegir(id)}>
        <strong>{fila.nombre}</strong><b>{cuenta(fila)}</b>
        <span className="rcm-equipo-barra" aria-hidden="true" style={{ "--escala": cuenta(fila) / maximo }}>
          {enArchivo ? <i className="is-verde" style={{ flexGrow: 1 }} /> : <>{fila.sin_respuesta ? <i className="is-rojo" style={{ flexGrow: fila.sin_respuesta }} /> : null}{fila.respondido ? <i className="is-azul" style={{ flexGrow: fila.respondido }} /> : null}</>}
        </span>
        {enArchivo ? null : <small>{[fila.sin_respuesta ? `${fila.sin_respuesta} sin respuesta` : "", fila.respondido ? plural(fila.respondido, "respondido", "respondidos") : ""].filter(Boolean).join(", ")}</small>}
      </button></li>;
    })}</ul>
  </aside>;
}
