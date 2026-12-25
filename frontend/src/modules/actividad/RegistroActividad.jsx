import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { getSharedProfileWebSocketManager, releaseSharedProfileWebSocketManager } from "../../utils/profileWebSocket.js";
import { agruparActividad, resumenTrabajo } from "./agruparActividad";
import { columnaDe, columnasDe, isoDia, mayorColumna, nombrePropio, repartir, sumarDias, sumarEnVivo } from "./jornadas";
import TableroPersonas, { Avatar } from "./TableroPersonas";

// Lo que hizo el equipo, leído de la bitácora: llega en vivo, se filtra por persona y área,
// se pagina con números y un índice por día salta a la página donde empieza cada día.
const PAGINA = 50;
const TZ = new Date().getTimezoneOffset();
// Cada área conserva su color y su icono en las pestañas, el tablero y el registro. El orden
// evita que dos colores vecinos se confundan con daltonismo; el verde queda para lo cerrado.
const AREAS = [
  { clave: "fichas", nombre: "Fichas y banco", color: "#1465d9", icono: "records" },
  { clave: "inspecciones", nombre: "Inspecciones", color: "#c77700", icono: "clipboard" },
  { clave: "entregas", nombre: "Entregas", color: "#0e93ad", icono: "mail" },
  { clave: "campo", nombre: "GPS y planos", color: "#6a4ce2", icono: "pin" },
  { clave: "padron", nombre: "Padrón y barrios", color: "#b8479b", icono: "home" },
  { clave: "otros", nombre: "Otros", color: "#8494a5", icono: "activity" }
];
const areaDe = (clave) => AREAS.find((area) => area.clave === clave) || AREAS.at(-1);

const hora = (value) => new Date(value).toLocaleTimeString("es-HN", { hour: "2-digit", minute: "2-digit" });
const tituloDia = (dia) => {
  const hoy = isoDia();
  const texto = new Date(`${dia}T12:00:00`).toLocaleDateString("es-HN", { weekday: "long", day: "numeric", month: "long" });
  return dia === hoy ? `Hoy · ${texto}` : dia === sumarDias(hoy, -1) ? `Ayer · ${texto}` : texto.charAt(0).toUpperCase() + texto.slice(1);
};
// Etiqueta corta del índice: "Hoy", "Ayer" o "sáb 3 oct".
const diaCorto = (dia) => {
  const hoy = isoDia();
  if (dia === hoy) return "Hoy";
  if (dia === sumarDias(hoy, -1)) return "Ayer";
  return new Date(`${dia}T12:00:00`).toLocaleDateString("es-HN", { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "").replace(",", "");
};
const numero = (n) => n.toLocaleString("es-HN");
const plural = (n, uno, varios) => `${numero(n)} ${n === 1 ? uno : varios}`;
const acciones = (n) => plural(n, "acción", "acciones");
const suave = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
// Páginas a mostrar: la primera, la última y las vecinas de la actual; lo demás es "…".
const paginasVisibles = (actual, total) => {
  const orden = [...new Set([1, total, actual - 1, actual, actual + 1].filter((n) => n >= 1 && n <= total))].sort((a, b) => a - b);
  return orden.flatMap((n, i) => (i && n - orden[i - 1] > 1 ? ["…", n] : [n]));
};
const relativo = (value) => {
  if (!value) return "";
  const minutos = Math.floor((Date.now() - new Date(value).getTime()) / 60000);
  if (minutos < 1) return "Justo ahora";
  if (minutos < 60) return `Hace ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `Hace ${horas} h`;
  return `Última: ${new Date(value).toLocaleDateString("es-HN", { day: "numeric", month: "short" }).replace(".", "")}`;
};
const rangoHora = (trabajo) => (trabajo.items.length > 1 && hora(trabajo.desde) !== hora(trabajo.hasta) ? `${hora(trabajo.desde).replace(/\s?[ap]\.\s?m\./i, "")}–${hora(trabajo.hasta)}` : hora(trabajo.hasta));
const VACIO = { items: [], tecnicos: [], dias: [], total: 0 };
const sumaDe = (celdas, campo) => celdas.reduce((suma, celda) => suma + celda[campo], 0);

export default function RegistroActividad({ apiFetch, session, onOpen, desde, hasta, recarga, onCargando }) {
  const [actor, setActor] = useState("");
  const [categoria, setCategoria] = useState("");
  const [data, setData] = useState(VACIO);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [recientes, setRecientes] = useState(() => new Set());

  // La página va atada a los filtros: otro filtro, otra lista, y se vuelve a la primera.
  const claveFiltros = [desde, hasta, actor, categoria].join("|");
  const [paginaElegida, setPaginaElegida] = useState({ clave: claveFiltros, numero: 1 });
  const pagina = paginaElegida.clave === claveFiltros ? paginaElegida.numero : 1;
  const setPagina = (n) => setPaginaElegida({ clave: claveFiltros, numero: n });
  const pedido = `${claveFiltros}|${pagina}`;

  // Solo cuenta la última respuesta pedida: un clic rápido entre páginas no mezcla listas.
  const turno = useRef(0);
  const esGerencia = session?.user?.role === "gerente";
  const cargar = useCallback(async () => {
    const mio = ++turno.current;
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams(Object.entries({ desde, hasta, actor, categoria, tz: TZ, pagina, limit: PAGINA }).filter(([, value]) => value !== ""));
      const response = await apiFetch(`/admin/team-activity?${params}`);
      const body = await response.json();
      if (!response.ok) throw new Error(body.message || "No se pudo cargar la actividad del equipo.");
      if (mio !== turno.current) return;
      setData({ ...VACIO, ...body, pedido });
      // Ver la pantalla cuenta como haber visto la actividad: la campana vuelve a cero.
      if (body.unread && !esGerencia) apiFetch("/admin/team-activity/seen", { method: "POST" }).catch(() => {});
    } catch (reason) { if (mio === turno.current) setError(reason.message); } finally { if (mio === turno.current) setLoading(false); }
  }, [actor, apiFetch, categoria, desde, esGerencia, hasta, pagina, pedido]);
  useEffect(() => { cargar(); }, [cargar, recarga]);
  useEffect(() => { onCargando(loading); }, [loading, onCargando]);

  // En vivo: lo nuevo entra arriba (si cabe en los filtros y se está en la primera página) y se marca unos segundos.
  const filtrosRef = useRef({});
  useEffect(() => { filtrosRef.current = { hasta, actor, categoria, pagina }; });
  const sessionToken = session?.token || session?.sessionToken || "";
  useEffect(() => {
    if (!sessionToken || esGerencia || session?.user?.preview) return undefined;
    const manager = getSharedProfileWebSocketManager(sessionToken);
    if (!manager) return undefined;
    const entra = (activity) => {
      const actual = filtrosRef.current;
      if (actual.hasta < isoDia()) return;
      const cuadra = (!actual.actor || String(activity.actor_id) === String(actual.actor)) && (!actual.categoria || activity.categoria === actual.categoria);
      setData((prev) => {
        if (prev.items.some((item) => item.id === activity.id)) return prev;
        const tecnicos = [...prev.tecnicos];
        const index = tecnicos.findIndex((item) => item.id === activity.actor_id);
        const nuevo = { ...(tecnicos[index] || { id: activity.actor_id, nombre: activity.actor_name }), ultima: activity.created_at };
        if (index >= 0) tecnicos[index] = nuevo; else tecnicos.push(nuevo);
        const tablero = prev.tablero && sumarEnVivo(prev.tablero, activity);
        if (!cuadra) return { ...prev, tecnicos, tablero };
        // Cuenta en el índice siempre; la línea solo entra si se está mirando la primera página.
        const dia = isoDia(new Date(activity.created_at));
        const dias = prev.dias?.[0]?.dia === dia ? [{ ...prev.dias[0], acciones: prev.dias[0].acciones + 1 }, ...prev.dias.slice(1)] : [{ dia, acciones: 1 }, ...(prev.dias || [])];
        return { ...prev, items: actual.pagina === 1 ? [activity, ...prev.items] : prev.items, tecnicos, tablero, dias, total: (prev.total || 0) + 1 };
      });
      if (cuadra && actual.pagina === 1) {
        setRecientes((prev) => new Set(prev).add(activity.id));
        setTimeout(() => setRecientes((prev) => { const next = new Set(prev); next.delete(activity.id); return next; }), 6000);
      }
    };
    manager.on("team_activity", entra);
    manager.connect().catch(() => {});
    return () => { manager.off("team_activity", entra); releaseSharedProfileWebSocketManager(sessionToken); };
  }, [sessionToken, esGerencia, session?.user?.preview]);

  // Tablero y cifras: el servidor manda todo el periodo y aquí se filtra por persona y área.
  const areas = AREAS.map((area) => ({ ...area, nombre: data.categorias?.[area.clave] || area.nombre }));
  const celdas = data.tablero?.celdas;
  const columnas = useMemo(() => columnasDe({ desde, hasta, celdas }), [celdas, desde, hasta]);
  const porHora = desde === hasta;
  const conHoy = !porHora && hasta === isoDia();
  const { filas, maximo, vistas, porArea } = useMemo(() => {
    const todas = celdas || [];
    const deArea = todas.filter((celda) => !categoria || celda.area === categoria);
    const dePersona = todas.filter((celda) => !actor || String(celda.id) === actor);
    const reglas = { filaDe: (celda) => celda.id, parteDe: (celda) => celda.area };
    const reparto = repartir(deArea, columnas, { ...reglas, valorDe: (celda) => celda.n });
    const cierres = repartir(deArea, columnas, { ...reglas, valorDe: (celda) => celda.cerrados });
    const hoy = isoDia();
    return {
      maximo: mayorColumna(reparto.values()),
      vistas: deArea.filter((celda) => !actor || String(celda.id) === actor),
      porArea: new Map([["", sumaDe(dePersona, "n")], ...AREAS.map(({ clave }) => [clave, sumaDe(dePersona.filter((celda) => celda.area === clave), "n")])]),
      filas: [...reparto].sort((a, b) => b[1].total - a[1].total).map(([id, fila]) => ({ id, reparto: fila, cierres: cierres.get(id), hoy: sumaDe(deArea.filter((celda) => celda.id === id && celda.t === hoy), "n") }))
    };
  }, [actor, categoria, celdas, columnas]);
  const persona = (id) => data.tecnicos.find((item) => String(item.id) === String(id));
  const cerrados = sumaDe(vistas, "cerrados");
  const cierre = (n) => <strong className={n ? "ta-done" : "ta-cero"}>{n}</strong>;

  // Por día y, dentro de cada día, por trabajo: lo que una persona hizo sobre el mismo
  // registro en pocos minutos va en una línea que se despliega con cada acción.
  const porDia = useMemo(() => {
    const grupos = new Map();
    for (const item of data.items) {
      const dia = isoDia(new Date(item.created_at));
      grupos.set(dia, [...(grupos.get(dia) || []), item]);
    }
    return [...grupos].map(([dia, items]) => ({ dia, total: items.length, trabajos: agruparActividad(items) }));
  }, [data.items]);
  const [desplegados, setDesplegados] = useState(() => new Set());
  const alternar = (id) => setDesplegados((actual) => { const next = new Set(actual); if (!next.delete(id)) next.add(id); return next; });

  // Índice por día: en qué página empieza cada día y cuáles se ven en esta.
  const total = data.total || 0;
  const totalPaginas = Math.max(1, Math.ceil(total / PAGINA));
  const indice = useMemo(() => {
    let antes = 0;
    return (data.dias || []).map(({ dia, acciones: n }) => {
      const item = { dia, acciones: n, pagina: Math.floor(antes / PAGINA) + 1 };
      antes += n;
      return item;
    });
  }, [data.dias]);
  const maxDia = Math.max(1, ...indice.map((item) => item.acciones));
  const diasEnPagina = new Set(porDia.map(({ dia }) => dia));

  // Al cambiar de página se sube al inicio del registro; desde el índice o el tablero, al día
  // elegido. Si ese día está en otra página se pide y se llega cuando cargó.
  const feedRef = useRef(null);
  const destino = useRef(null);
  const llegar = () => {
    const dia = destino.current;
    if (!dia || data.pedido !== pedido) return;
    const enIndice = indice.find((item) => item.dia === dia);
    if (enIndice && enIndice.pagina !== pagina) { setPagina(enIndice.pagina); return; }
    destino.current = null;
    (document.getElementById(`ta-dia-${dia}`) || feedRef.current)?.scrollIntoView({ block: "start", behavior: suave() });
  };
  useEffect(llegar);
  const irAPagina = (n) => { destino.current = "inicio"; setPagina(n); };
  const irADia = (dia) => { destino.current = dia; llegar(); };
  const irAColumna = (columna) => irADia(indice.find(({ dia }) => columnaDe(dia, columnas) === columna.clave)?.dia || "inicio");
  const elegir = (id) => setActor((actual) => (actual === String(id) ? "" : String(id)));

  const primero = total ? (pagina - 1) * PAGINA + 1 : 0;
  const ultimo = Math.min(total, (pagina - 1) * PAGINA + data.items.length);
  // Arriba, compacto (rango y flechas); abajo, con los números de página.
  const paginador = (abajo) => (totalPaginas > 1 ? <nav className={`ta-pager${abajo ? " is-bottom" : ""}`} aria-label={abajo ? "Páginas del registro, abajo" : "Páginas del registro"}>
    <p>{numero(primero)}–{numero(ultimo)} <span>de {acciones(total)}</span></p>
    <div>
      <button type="button" className="ta-step" disabled={pagina <= 1 || loading} onClick={() => irAPagina(pagina - 1)} aria-label="Página anterior"><Icon name="arrowLeft" />{abajo ? <span className="ta-step-label">Anterior</span> : null}</button>
      {abajo
        ? paginasVisibles(pagina, totalPaginas).map((n, i) => (n === "…" ? <span key={`gap-${i}`} className="ta-gap" aria-hidden="true">…</span> : <button type="button" key={n} aria-current={n === pagina ? "page" : undefined} aria-label={`Página ${n}`} disabled={loading && n !== pagina} onClick={() => n !== pagina && irAPagina(n)}>{n}</button>))
        : <span className="ta-of">Página {pagina} de {totalPaginas}</span>}
      <button type="button" className="ta-step" disabled={pagina >= totalPaginas || loading} onClick={() => irAPagina(pagina + 1)} aria-label="Página siguiente">{abajo ? <span className="ta-step-label">Siguiente</span> : null}<Icon name="arrowRight" /></button>
    </div>
  </nav> : null);

  return <>
    <dl className="ta-cifras">
      <div><dt>Acciones</dt><dd>{numero(sumaDe(vistas, "n"))}</dd></div>
      <div><dt>Trabajos cerrados</dt><dd className={cerrados ? "ta-done" : ""}>{numero(cerrados)}</dd></div>
      <div><dt>Personas</dt><dd>{new Set(vistas.map(({ id }) => id)).size}</dd></div>
      <div><dt>{porHora ? "Horas con actividad" : "Días con actividad"}</dt><dd>{new Set(vistas.map(({ t }) => t)).size}{porHora || columnas[0]?.semana ? null : <small> de {columnas.length}</small>}</dd></div>
    </dl>
    <div className="ta-barra">
      <div className="ta-areas" role="group" aria-label="Área del sistema">
        {[{ clave: "", nombre: "Todas" }, ...areas].map(({ clave, nombre, color, icono }) => <button type="button" key={clave} aria-pressed={categoria === clave} className={porArea.get(clave) ? undefined : "is-cero"} onClick={() => setCategoria(clave)}>{icono ? <span style={{ color }}><Icon name={icono} /></span> : null}{nombre}<b>{numero(porArea.get(clave) || 0)}</b></button>)}
      </div>
      <label className="ta-select"><span>Persona</span><select value={actor} onChange={(event) => setActor(event.target.value)}><option value="">Todo el equipo</option>{data.tecnicos.map((item) => <option key={item.id} value={item.id}>{nombrePropio(item.nombre)}</option>)}</select></label>
    </div>
    {error ? <p className="ta-error" role="alert">{error} <button type="button" onClick={cargar}>Reintentar</button></p> : null}

    <div className={loading ? "ta-cuerpo is-loading" : "ta-cuerpo"} aria-busy={loading}>
      {filas.length ? <TableroPersonas titulo="Quién y cuándo"
        nota={porHora ? "Toca un nombre para ver solo lo suyo." : "Toca un nombre para ver solo lo suyo, o un día para ir a lo que se hizo."}
        columnas={columnas} partes={areas} maximo={maximo} texto={acciones}
        cifras={[...(conHoy ? [{ titulo: "Hoy", clase: "is-hoy-cifra" }] : []), { titulo: "Total" }, { titulo: "Cerrados" }]}
        filas={filas.map(({ id, reparto, cierres, hoy }) => ({
          llave: String(id), nombre: nombrePropio(persona(id)?.nombre) || "Usuario", detalle: relativo(persona(id)?.ultima), reparto, cierres,
          activa: String(id) === actor, apagada: Boolean(actor) && String(id) !== actor,
          cifras: [...(conHoy ? [hoy || <span className="ta-cero">0</span>] : []), numero(reparto.total), cierre(cierres?.total || 0)]
        }))}
        pie={{ texto: numero, cifras: [...(conHoy ? [numero(filas.reduce((suma, { hoy }) => suma + hoy, 0))] : []), numero(filas.reduce((suma, { reparto }) => suma + reparto.total, 0)), cierre(filas.reduce((suma, { cierres }) => suma + (cierres?.total || 0), 0))] }}
        notaCelda={(fila, columna) => { const n = fila.cierres?.columnas.get(columna.clave)?.total; return n ? <em><Icon name="checkCircle" />{plural(n, "trabajo cerrado", "trabajos cerrados")}</em> : null; }}
        tituloColumna={(columna, n) => `${columna.titulo}: ${acciones(n)}. Ir al registro`} onColumna={porHora ? null : irAColumna}
        onFila={(fila) => elegir(fila.llave)} onCelda={(fila, columna) => { setActor(fila.llave); if (porHora) return; destino.current = columna.semana ? "inicio" : columna.clave; if (fila.llave === actor) llegar(); }} />
        : loading && !data.pedido ? <div className="ta-espera" aria-label="Cargando">{Array.from({ length: 6 }, (_, i) => <i key={i} />)}</div> : null}

      <div className="ta-split">
        {indice.length > 1 ? <nav className="ta-days" aria-labelledby="ta-days-title">
          <h2 id="ta-days-title">Por día</h2>
          <ol>{indice.map((item) => {
            const aqui = diasEnPagina.has(item.dia);
            return <li key={item.dia}><button type="button" className={aqui ? "is-here" : ""} aria-current={aqui ? "true" : undefined} onClick={() => irADia(item.dia)} title={`${tituloDia(item.dia)} · página ${item.pagina}`}>
              <span className="ta-day-name">{diaCorto(item.dia)}</span>
              <i className="ta-bar" aria-hidden="true"><b style={{ width: `${(item.acciones / maxDia) * 100}%` }} /></i>
              <span className="ta-day-count">{numero(item.acciones)}</span>
              {totalPaginas > 1 ? <span className="ta-day-page">p. {item.pagina}</span> : null}
            </button></li>;
          })}</ol>
        </nav> : null}

        <section className={`ta-feed${actor ? " is-one-person" : ""}${categoria ? " is-one-area" : ""}`} ref={feedRef} aria-labelledby="ta-feed-title">
          <header className="ta-feed-head">
            <div><h2 id="ta-feed-title">{actor && persona(actor) ? `Lo que hizo ${nombrePropio(persona(actor).nombre)}` : "Lo que hizo el equipo"}</h2><p>Lo más reciente primero. <Icon name="checkCircle" /> cierra un trabajo.</p></div>
            {paginador(false)}
          </header>
          {porDia.length ? porDia.map(({ dia, total: enPagina, trabajos }) => {
            const delDia = indice.find((item) => item.dia === dia)?.acciones || enPagina;
            return <div className="ta-day" key={dia} id={`ta-dia-${dia}`}>
              <h3>{tituloDia(dia)}<span>{delDia > enPagina ? `${acciones(delDia)} · ${enPagina} en esta página` : `${plural(trabajos.length, "trabajo", "trabajos")} · ${acciones(enPagina)}`}</span></h3>
              <ol>
                {trabajos.map((trabajo) => {
                  const varias = trabajo.items.length > 1;
                  const abierto = desplegados.has(trabajo.id);
                  const nuevo = trabajo.items.some((item) => recientes.has(item.id));
                  const area = areas.find(({ clave }) => clave === areaDe(trabajo.categoria).clave);
                  return <li key={trabajo.id} className={`${trabajo.final ? "is-final" : ""} ${varias ? "is-group" : ""} ${nuevo ? "is-new" : ""} ${abierto ? "is-open" : ""}`.trim()}>
                    <div className="ta-row">
                      <time dateTime={trabajo.hasta}>{rangoHora(trabajo)}</time>
                      <span className="ta-nodo" style={{ color: area.color }} title={area.nombre}><Icon name={area.icono} /></span>
                      {actor ? null : <span className="ta-who"><Avatar nombre={trabajo.actor_name} /><span>{nombrePropio(trabajo.actor_name)}</span></span>}
                      <span className="ta-what">
                        <span className="ta-texto">{varias && trabajo.titulo ? <><b>{trabajo.titulo}</b> · </> : null}{resumenTrabajo(trabajo)}</span>
                        {trabajo.final ? <Icon name="checkCircle" /> : null}
                        {varias ? <button type="button" className="ta-count" aria-expanded={abierto} onClick={() => alternar(trabajo.id)} title={abierto ? "Ocultar el detalle" : "Ver cada acción"}>{trabajo.items.length} acciones<Icon name="chevronDown" /></button> : null}
                      </span>
                      {categoria ? null : <span className="ta-area">{area.nombre}</span>}
                      {trabajo.enlace ? <button type="button" className="ta-open" onClick={() => onOpen?.({ ...trabajo.items[0], enlace: trabajo.enlace })}>Abrir<Icon name="arrowRight" /></button> : <span />}
                    </div>
                    {varias && abierto ? <ol className="ta-steps">
                      {[...trabajo.items].reverse().map((item) => <li key={item.id} className={item.final ? "is-final" : ""}><time dateTime={item.created_at}>{hora(item.created_at)}</time><span>{item.summary}</span></li>)}
                    </ol> : null}
                  </li>;
                })}
              </ol>
            </div>;
          }) : <p className="ta-empty">{loading ? "Cargando…" : actor || categoria ? "No hay actividad con estos filtros." : "Nadie del equipo registró actividad en este periodo."}</p>}
          {paginador(true)}
        </section>
      </div>
    </div>
  </>;
}
