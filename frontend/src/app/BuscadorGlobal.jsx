import { Suspense, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../components/Icon";
import { lazyWithRetry, prefetchModule } from "./lazyModules";
import { opcionesBusqueda } from "./opcionesBusqueda";
import "./buscadorGlobal.css";

const Detalle = lazyWithRetry(() => import("./DetalleBusqueda"));

export default function BuscadorGlobal({ onBuscar, model }) {
  const { apiFetch, workspaceView, session, setWorkspaceView, navigateWithFocus } = model;
  const [texto, escribir] = useState("");
  const [abierto, mostrar] = useState(false);
  const [indice, marcar] = useState(-1);
  const [respuesta, recibir] = useState({});
  const [detalle, abrir] = useState(null);
  const [recientes, recordar] = useState([]);
  const input = useRef(null);
  const panel = useRef(null);
  const lista = useRef(null);
  const pedir = useRef(apiFetch);
  pedir.current = apiFetch;
  const modulos = (model.sidebarNavigationSections || []).flatMap(s => s.items);
  const fichas = modulos.some(m => m.key === "records");
  const inspecciones = modulos.some(m => m.key === "inspecciones");
  const historial = ["admin", "gerente"].includes(session?.user?.role);
  const q = texto.trim();
  const datos = respuesta.q === q ? respuesta : {};
  const opciones = opcionesBusqueda({ texto, modulos, recientes: recientes.filter(k => k !== workspaceView), datos, historial });
  const activo = opciones[indice];

  useLayoutEffect(() => {
    if (!abierto) return;
    const colocar = () => {
      const rect = input.current.form.getBoundingClientRect();
      const viewport = window.visualViewport;
      const ancho = Math.min(510, document.documentElement.clientWidth - 24);
      const borde = (viewport?.height ?? window.innerHeight) + (viewport?.offsetTop ?? 0);
      if (rect.bottom < 0 || rect.top >= borde) { mostrar(false); return; }
      Object.assign(panel.current.style, {
        width: ancho + "px", top: rect.bottom + 5 + "px",
        left: Math.max(12, Math.min(rect.left, document.documentElement.clientWidth - ancho - 12)) + "px",
        maxHeight: Math.max(60, Math.min(520, borde - rect.bottom - 18)) + "px"
      });
    };
    colocar();
    const mover = e => { if (!(e.target instanceof Node && panel.current?.contains(e.target))) colocar(); };
    window.addEventListener("scroll", mover, true);
    window.addEventListener("resize", colocar);
    window.visualViewport?.addEventListener("resize", colocar);
    return () => {
      window.removeEventListener("scroll", mover, true);
      window.removeEventListener("resize", colocar);
      window.visualViewport?.removeEventListener("resize", colocar);
    };
  }, [abierto]);

  useEffect(() => {
    recordar(prev => [workspaceView, ...prev.filter(k => k !== workspaceView)].slice(0, 5));
    mostrar(false);
    marcar(-1);
    escribir("");
    recibir({});
    abrir(null);
  }, [workspaceView]);
  useEffect(() => {
    const enfocar = e => {
      if (e.defaultPrevented || e.isComposing || input.current?.closest("[inert]") ||
          document.querySelector("dialog[open], [aria-modal=true]")) return;
      const campo = /^(input|textarea|select)$/i.test(e.target.tagName) || e.target.isContentEditable;
      if ((e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !campo)) {
        e.preventDefault();
        input.current.focus();
        input.current.select();
        mostrar(true);
      }
    };
    document.addEventListener("keydown", enfocar);
    return () => document.removeEventListener("keydown", enfocar);
  }, []);
  useEffect(() => {
    if (!abierto || q.length < 3) return;
    const control = new AbortController();
    const timer = setTimeout(async () => {
      const valor = encodeURIComponent(q);
      const fuentes = [["padron", "/claves/sugerencias?q=" + valor]];
      if (fichas) fuentes.push(["fichas", "/clandestinos/fichas?limit=3&q=" + valor]);
      if (inspecciones) fuentes.push(["inspecciones", "/inspecciones?limit=3&q=" + valor]);
      const resultado = { q };
      await Promise.all(fuentes.map(async ([campo, url]) => {
        try {
          const r = await pedir.current(url, { signal: control.signal });
          if (!r.ok) throw new Error();
          resultado[campo] = await r.json();
          if (campo === "padron" && !control.signal.aborted) {
            marcar(-1);
            recibir({ ...resultado, pendiente: true });
          }
        } catch { resultado.error = true; }
      }));
      if (!control.signal.aborted) {
        if (!resultado.padron) marcar(-1);
        recibir(resultado);
      }
    }, 260);
    return () => { clearTimeout(timer); control.abort(); };
  }, [abierto, q, fichas, inspecciones]);
  useEffect(() => {
    if (abierto && activo) lista.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: "nearest" });
  }, [abierto, indice]);

  function cerrar() {
    mostrar(false);
    marcar(-1);
    input.current.blur();
  }
  function elegir(opcion) {
    if (!opcion) return;
    const { accion, valor } = opcion;
    cerrar();
    escribir("");
    recibir({});
    if (accion === "ficha") abrir({ id: valor });
    if (accion === "documento") abrir({ id: valor, documento: true });
    if (accion === "barrio") abrir({ barrio: valor });
    if (accion === "buscar") onBuscar(valor);
    if (accion === "modulo") setWorkspaceView(valor);
    if (accion === "mapa") navigateWithFocus("sigTerritorial", { buscarClave: valor });
    if (accion === "registro") navigateWithFocus("records", { fichaId: valor.id, clave_catastral: valor.clave_catastral });
    if (accion === "inspeccion") {
      window.location.hash = "inspecciones/resumen?inspeccion=" + Number(valor);
      setWorkspaceView("inspecciones");
    }
  }
  function tecla(e) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      cerrar();
      escribir("");
    } else if (["ArrowDown", "ArrowUp"].includes(e.key) && opciones.length) {
      e.preventDefault();
      mostrar(true);
      marcar(e.key === "ArrowDown" ? (indice + 1) % opciones.length : indice <= 0 ? opciones.length - 1 : indice - 1);
    }
  }
  return <>
    <form className="app-search" role="search" onSubmit={e => {
      e.preventDefault();
      elegir(activo || (q ? opciones[0] : null));
    }}>
      <label htmlFor="app-search-input" className="app-search-label"><Icon name="search" />
        <span className="app-search-sr">Buscar abonado, clave, nombre, barrio o módulo</span>
      </label>
      <input id="app-search-input" ref={input} type="search" role="combobox" aria-expanded={abierto}
        aria-controls="busqueda-opciones" aria-autocomplete="list" aria-activedescendant={abierto && activo ? "opcion-" + indice : undefined}
        value={texto} maxLength={90} placeholder="Abonado, clave, barrio o módulo" autoComplete="off" spellCheck={false}
        onFocus={() => mostrar(true)} onBlur={() => { mostrar(false); marcar(-1); }} onKeyDown={tecla}
        onChange={e => { escribir(e.target.value); marcar(-1); mostrar(true); recibir({}); }} />
      <kbd aria-hidden="true">Ctrl K</kbd>
      {abierto && createPortal(<div ref={panel} className="bg-panel" onMouseDown={e => e.preventDefault()}>
        {q.length >= 3 && !datos.q && <div role="status">Buscando…</div>}
        {datos.error && <div role="status">Algunas fuentes no respondieron.</div>}
        {datos.q && !datos.pendiente && !datos.error && opciones.length === 1 && opciones[0].grupo === "Padrón" && <div role="status">Sin coincidencias</div>}
        <div id="busqueda-opciones" ref={lista} role="listbox" aria-label="Resultados">
          {opciones.map((o, i) => <div key={o.accion + i} role="presentation">
            {o.grupo !== opciones[i - 1]?.grupo && <div className="bg-grupo">{o.grupo}</div>}
            <div role="option" id={"opcion-" + i} aria-selected={indice === i}
              onPointerEnter={() => { if (o.accion === "modulo") prefetchModule(o.valor); }}
              onClick={() => elegir(o)}>
              <Icon name={o.icono || "search"} />
              <span><b>{o.titulo}</b>{o.info && <small>{o.info}</small>}</span>
            </div>
          </div>)}
        </div>
      </div>, document.body)}
    </form>
    {detalle && createPortal(<Suspense fallback={<span role="status">Cargando…</span>}>
      <Detalle detalle={detalle} model={model} cerrar={() => abrir(null)} />
    </Suspense>, document.body)}
  </>;
}
