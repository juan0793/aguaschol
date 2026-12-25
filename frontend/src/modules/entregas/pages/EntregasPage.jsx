import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import { createEntregasApi } from "../services/entregasApi";
import { useLotes, LOTES_FILTROS_INICIALES } from "../hooks/useLotes";
import { useNoEntregadas } from "../hooks/useNoEntregadas";
import { useAvanceJornada } from "../hooks/useAvanceJornada";
import { useReparto } from "../hooks/useReparto";
import EntregasStats from "../components/EntregasStats";
import CalendarioEntregas from "../components/CalendarioEntregas";
import HoyJornada from "../components/HoyJornada";
import LoteForm from "../components/LoteForm";
import ActaSobrantesConsolidada from "../components/ActaSobrantesConsolidada";
import LotesAnteriores from "../components/LotesAnteriores";
import CierreLoteDialog from "../components/CierreLoteDialog";
import LoteCerradoAviso from "../components/LoteCerradoAviso";
import CuadreTecnicos from "../components/CuadreTecnicos";
import LoteDetalle from "../components/LoteDetalle";
import { NO_ENTREGADAS_FILTROS_INICIALES } from "../hooks/useNoEntregadas";
import NoEntregadasTable from "../components/NoEntregadasTable";
import NoEntregadaDetalle from "../components/NoEntregadaDetalle";
import ControlDescartes from "../components/ControlDescartes";
import ExclusionesEntrega from "../components/ExclusionesEntrega";
import SolaresBaldios from "../components/SolaresBaldios";
import PersonalCampoTable from "../components/PersonalCampoTable";
import RepartoBarrios from "../components/RepartoBarrios";
import ReportesSemanales from "../components/ReportesSemanales";
import PrioridadBarrios, { PrioridadResumen } from "../components/PrioridadBarrios";
import AvanceMes from "../components/AvanceMes";
import { EquipoHoy, MenuImprimir } from "../components/ResumenOficina";
import { PlanBarriosDialog, PlanMananaTarjeta } from "../components/PlanBarrios";
import { equipoHoy, sinPlanParaManana, rangoSemana, textoComparacion } from "../utils/resumenEntregas.js";
import { GraficoBarriosSobrantes, GraficoPorDia } from "../components/ReporteCharts";
import { formatNumber } from "../utils/entregasFormatters";
import { addDaysIso, toLocalIsoDate } from "../utils/entregasDate";
import LatticeLoader from "../../../components/micro/LatticeLoader";
import "../styles/entregas.css";
import "../styles/navegacion.css";

// "Nuevo lote" no vive aqui: es una accion, no una vista a la que se vuelve, asi
// que su unica entrada es el boton primario del header (ver mas abajo).
// Las de operación van a la vista; las de gestión, en el menú "Gestión".
const GRUPOS = [
  { nombre: "Organización del reparto", secciones: ["reparto", "prioridad", "personal", "reportes"] },
  { nombre: "Control de documentos", secciones: ["cuadre", "descartes", "exclusiones", "solares"] }
];
const GESTION = GRUPOS.flatMap(grupo => grupo.secciones);
const SUBVISTAS = [
  { key: "resumen", label: "Resumen", corto: "Resumen", hint: "Efectividad", icon: "dashboard" },
  { key: "lotes", label: "Lotes diarios", corto: "Hoy", hint: "Reparto y cierre", icon: "records" },
  { key: "historial", label: "Lotes anteriores", corto: "Anteriores", hint: "Historial", icon: "history" },
  { key: "pendientes", label: "No entregadas", corto: "Pendientes", cortoMovil: "Pend.", hint: "Seguimiento", icon: "warning" },
  { key: "cuadre", label: "Cuadre por técnico", corto: "Cuadre", hint: "Facturas del barrio contra los lotes", icon: "clipboard" },
  { key: "descartes", label: "Descartes", corto: "Descartes", hint: "Sin entregar y repetidos", icon: "inbox" },
  { key: "reparto", label: "Reparto por barrio", corto: "Reparto", hint: "Qué barrios le tocan a cada técnico", icon: "map" },
  { key: "prioridad", label: "Barrios por prioridad", corto: "Prioridad", hint: "Lo que falta, por urgencia", icon: "barChart" },
  { key: "personal", label: "Personal de campo", corto: "Personal", hint: "Quién reparte y su usuario en la app", icon: "users" },
  { key: "reportes", label: "Reportes semanales", corto: "Reportes", hint: "Informe de la semana para imprimir", icon: "archive" },
  { key: "exclusiones", label: "Exclusiones", corto: "Exclusiones", hint: "Cuentas que entrega otro departamento", icon: "flag" },
  { key: "solares", label: "Solares baldíos", corto: "Solares", hint: "Lotes sin casa y su mora", icon: "home" }
];

// Sin sección en el enlace, quien ve todo entra al Resumen y el técnico directo a
// "Hoy", donde están sus lotes por cerrar.
const vistaDelHash = () => window.location.hash.match(/^#entregas\/([\w-]+)/)?.[1] || "";
const vistaInicial = (config) => (config?.permissions?.can_view_all === false ? "lotes" : "resumen");

// Cifra sobre el icono de una pestaña; el nombre completo va para lectores de pantalla.
function Contador({ valor }) {
  if (!valor) return null;
  return <span className={`ent-tab-contador ${valor.tono ? `is-${valor.tono}` : ""}`.trim()}>
    <span aria-hidden="true">{valor.n > 99 ? "99+" : valor.n}</span>
    <span className="sr-only">{`${formatNumber(valor.n)} ${valor.etiqueta}`}</span>
  </span>;
}

// Menú "Gestión": las secciones que se abren de vez en cuando. Si una está abierta,
// el botón dice cuál.
function MenuGestion({ opciones, vista, onElegir }) {
  const [abierto, setAbierto] = useState(false);
  const raiz = useRef(null);
  const actual = opciones.find((item) => item.key === vista);
  useEffect(() => {
    if (!abierto) return undefined;
    const menu = raiz.current;
    (menu.querySelector('[aria-current="page"]') || menu.querySelector('[role="menuitem"]'))?.focus();
    const cerrar = (event) => {
      if (event.type === "keydown") {
        if (event.key === "Escape") { setAbierto(false); raiz.current?.querySelector(".ent-gestion-boton")?.focus(); }
        return;
      }
      if (!raiz.current?.contains(event.target)) setAbierto(false);
    };
    window.addEventListener("pointerdown", cerrar);
    window.addEventListener("keydown", cerrar);
    return () => {
      window.removeEventListener("pointerdown", cerrar);
      window.removeEventListener("keydown", cerrar);
    };
  }, [abierto]);
  const mover = (event) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = [...raiz.current.querySelectorAll('[role="menuitem"]')];
    const i = items.indexOf(document.activeElement);
    const siguiente = { ArrowDown: (i + 1) % items.length, ArrowUp: (i - 1 + items.length) % items.length, Home: 0, End: items.length - 1 }[event.key];
    items[siguiente]?.focus();
  };
  return (
    <div className="ent-gestion" ref={raiz} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setAbierto(false);
    }}>
      <button
        type="button"
        className={`ent-menu-card ent-gestion-boton ${actual ? "is-active" : ""}`}
        aria-haspopup="menu"
        aria-expanded={abierto}
        onClick={() => setAbierto((valor) => !valor)}
      >
        <Icon name={actual ? actual.icon : "settings"} />
        <span>{actual ? <>Gestión<b> · {actual.corto}</b></> : "Gestión"}</span>
        <Icon name="chevronDown" className="ent-gestion-flecha" />
      </button>
      {abierto ? (
        <div className="ent-gestion-menu" role="menu" aria-label="Gestión" onKeyDown={mover}>
          {GRUPOS.map(({ nombre, secciones }) => {
            const items = secciones.map(key => opciones.find(item => item.key === key)).filter(Boolean);
            if (!items.length) return null;
            return <div key={nombre} role="group" aria-label={nombre}>
              <h3>{nombre}</h3>
              {items.map(item => (
                <button key={item.key} type="button" role="menuitem" aria-current={item.key === vista ? "page" : undefined}
                  onClick={() => {
                    setAbierto(false);
                    raiz.current?.querySelector(".ent-gestion-boton")?.focus();
                    onElegir(item.key);
                  }}>
                  <Icon name={item.icon} />
                  <span><strong>{item.label}</strong><small>{item.hint}</small></span>
                </button>
              ))}
            </div>;
          })}
        </div>
      ) : null}
    </div>
  );
}

export default function EntregasPage({ apiFetch, session, showAlert, navigate }) {
  const api = useMemo(() => createEntregasApi(apiFetch), [apiFetch]);
  const notify = useCallback((mensaje) => showAlert?.(mensaje), [showAlert]);

  const [vistaPedida, setVista] = useState(vistaDelHash);
  // Pestañas del encabezado: si no caben junto a "Nuevo lote" se compactan (sin
  // icono y con menos relleno) y, solo si aun así no caben, se desvanece el borde
  // para que se note que la barra se desliza. Se mide con clases sobre el nodo
  // (no con estado) para no redibujar la página.
  const menuRef = useRef(null);
  const observadorMenu = useRef(null);
  const medirMenu = useCallback(() => {
    const nav = menuRef.current;
    if (!nav) return;
    nav.classList.remove("is-compacto", "is-desbordado");
    if (nav.scrollWidth <= nav.clientWidth + 1) return;
    nav.classList.add("is-compacto");
    if (nav.scrollWidth > nav.clientWidth + 1) nav.classList.add("is-desbordado");
  }, []);
  const refMenu = useCallback((nodo) => {
    observadorMenu.current?.disconnect();
    menuRef.current = nodo;
    if (!nodo || typeof ResizeObserver === "undefined") return;
    observadorMenu.current = new ResizeObserver(medirMenu);
    observadorMenu.current.observe(nodo);
  }, [medirMenu]);
  // Los contadores de las pestañas cambian el ancho sin cambiar el tamaño de la barra.
  useLayoutEffect(() => { medirMenu(); });
  // Respaldo por si el navegador no avisa del cambio de tamaño de la barra.
  useEffect(() => {
    window.addEventListener("resize", medirMenu);
    return () => window.removeEventListener("resize", medirMenu);
  }, [medirMenu]);
  const [masMovilAbierto, setMasMovilAbierto] = useState(false);
  useEffect(() => {
    if (!masMovilAbierto) return undefined;
    const cerrar = (event) => {
      if (event.type === "keydown" ? event.key === "Escape" : !event.target.closest?.(".ent-mobile-tabs")) setMasMovilAbierto(false);
    };
    window.addEventListener("pointerdown", cerrar);
    window.addEventListener("keydown", cerrar);
    return () => {
      window.removeEventListener("pointerdown", cerrar);
      window.removeEventListener("keydown", cerrar);
    };
  }, [masMovilAbierto]);
  const [config, setConfig] = useState(null);
  const [configError, setConfigError] = useState("");
  const [loteDetalle, setLoteDetalle] = useState(null);
  const [personal, setPersonal] = useState([]);
  const [usuarios, setUsuarios] = useState([]);
  const [resumen, setResumen] = useState(null);
  const [lotesAbiertosPrevios, setLotesAbiertosPrevios] = useState({ items: [], total: 0 });
  const [loteEnCierre, setLoteEnCierre] = useState(null);
  const [calendarioVisible, mostrarCalendario] = useState(false);
  const origenEdicion = useRef("lotes");
  const [loteEnEdicion, setLoteEnEdicion] = useState(null);
  const [documentoAbierto, setDocumentoAbierto] = useState(null);
  const [cargandoResumen, setCargandoResumen] = useState(false);
  // Contadores de las pestañas: lotes de hoy por cerrar y documentos pendientes.
  const [contadores, setContadores] = useState({ hoyAbiertos: 0, pendientes: 0 });
  const [loteCerrado, setLoteCerrado] = useState(null);
  // La oficina anota el plan de un técnico desde "El equipo hoy".
  const [planDe, setPlanDe] = useState(null);
  // Sube al guardar un plan: la tarjeta de Hoy se vuelve a leer.
  const [planVersion, setPlanVersion] = useState(0);
  const vista = vistaPedida || vistaInicial(config);

  // Hoy es solo la jornada de hoy; lo de otros días (con filtros y rangos) es Anteriores.
  const avance = useAvanceJornada(api, {
    activo: Boolean(config) && (vista === "lotes" || (vista === "resumen" && config.permissions.can_view_all)),
    fecha: config?.jornada?.fecha || toLocalIsoDate(),
    conMes: Boolean(config?.permissions?.can_view_all)
  });
  const historial = useLotes(api, Boolean(config) && vista === "historial", { historial: true });
  const pendientes = useNoEntregadas(api, Boolean(config) && vista === "pendientes");
  const reparto = useReparto(api, Boolean(config?.permissions?.can_manage_reparto) && vista === "reparto", personal);
  // Los primeros barrios por prioridad, para el Resumen de la oficina.
  const [prioridadTop, setPrioridadTop] = useState({ datos: null, error: "" });
  const resumenOficina = Boolean(config?.permissions?.can_view_all) && vista === "resumen";
  const cargarPrioridadTop = useCallback(() => {
    api.prioridad()
      .then((datos) => setPrioridadTop({ datos, error: "" }))
      .catch((error) => setPrioridadTop((actual) => ({ datos: actual.datos, error: error.message })));
  }, [api]);
  useEffect(() => { if (resumenOficina) cargarPrioridadTop(); }, [resumenOficina, cargarPrioridadTop]);

  const cargarPersonal = useCallback(async () => {
    try {
      setPersonal(await api.personal());
    } catch (error) {
      notify(error.message);
    }
  }, [api, notify]);

  const cargarResumen = useCallback(async () => {
    setCargandoResumen(true);
    try {
      setResumen(await api.resumen());
    } catch (error) {
      notify(error.message);
    } finally {
      setCargandoResumen(false);
    }
  }, [api, notify]);

  const cargarLotesAbiertosPrevios = useCallback(async () => {
    try {
      const hoy = toLocalIsoDate();
      const ayer = addDaysIso(hoy, -1);
      const [previos, abiertosHoy, pendientesDocs] = await Promise.all([
        api.lotes({ estado: "ABIERTO", fecha_hasta: ayer, limit: 6 }),
        api.lotes({ estado: "ABIERTO", fecha_desde: hoy, fecha_hasta: hoy, limit: 1 }),
        api.noEntregadas({ estado: "PENDIENTE", limit: 1 })
      ]);
      setLotesAbiertosPrevios(previos);
      setContadores({ hoyAbiertos: Number(abiertosHoy.total) || 0, pendientes: Number(pendientesDocs.total) || 0 });
    } catch (error) {
      notify(error.message);
    }
  }, [api, notify]);

  useEffect(() => {
    api.config().then(setConfig).catch((error) => setConfigError(error.message));
  }, [api, notify]);

  // Solo la primera configuración dispara estas cargas: el refresco de cada minuto
  // y el de volver a la ventana traen otro objeto y no deben recargarlo todo.
  const configLista = Boolean(config);
  useEffect(() => {
    if (!configLista) return;
    cargarPersonal();
    cargarResumen();
    cargarLotesAbiertosPrevios();
  }, [cargarLotesAbiertosPrevios, cargarPersonal, cargarResumen, configLista]);

  useEffect(() => {
    if (!config) return;
    const actualizar = () => {
      if (document.visibilityState !== "visible") return;
      cargarLotesAbiertosPrevios();
      // La barra de avance se mueve mientras los tecnicos cierran: entra al
      // mismo pulso (no hace nada si la vista Hoy no esta abierta).
      avance.reload();
      // Si nada cambió se conserva el mismo objeto y la pantalla no se redibuja.
      api.config()
        .then((nueva) => setConfig((actual) => (JSON.stringify(actual) === JSON.stringify(nueva) ? actual : nueva)))
        .catch(() => {});
    };
    const timer = setInterval(actualizar, 60_000);
    window.addEventListener("focus", actualizar);
    return () => { clearInterval(timer); window.removeEventListener("focus", actualizar); };
  }, [api, avance.reload, Boolean(config), cargarLotesAbiertosPrevios]);

  const abrirDetalle = useCallback(async (lote) => {
    try { setLoteDetalle(await api.lote(lote.id)); }
    catch (error) { notify(error.message); }
  }, [api, notify]);

  useEffect(() => {
    const abrirEnlace = () => {
      const parametros = new URLSearchParams(window.location.hash.split("?")[1]);
      const id = parametros.get("lote");
      if (config && /^\d+$/.test(id || "")) abrirDetalle({ id });
      // Aviso de la oficina en la campana del técnico: abre el documento.
      const documento = parametros.get("documento");
      if (config && /^\d+$/.test(documento || "")) setDocumentoAbierto(Number(documento));
    };
    abrirEnlace();
    window.addEventListener("hashchange", abrirEnlace);
    return () => window.removeEventListener("hashchange", abrirEnlace);
  }, [abrirDetalle, Boolean(config)]);

  const cerrarDetalle = () => {
    setLoteDetalle(null);
    if (window.location.hash.includes("?lote=")) window.history.replaceState(null, "", "#entregas/lotes");
  };

  // Los usuarios solo se piden cuando el administrador entra a Personal de campo.
  useEffect(() => {
    if (vista !== "personal" || !config?.permissions.can_manage_personal || usuarios.length) return;
    apiFetch("/users")
      .then((response) => (response.ok ? response.json() : []))
      .then((data) => setUsuarios(Array.isArray(data) ? data : data?.items || []))
      .catch(() => setUsuarios([]));
  }, [apiFetch, config, usuarios.length, vista]);

  useEffect(() => {
    const cambio = () => setVista(vistaDelHash());
    window.addEventListener("hashchange", cambio);
    return () => window.removeEventListener("hashchange", cambio);
  }, []);

  const ir = (key) => {
    window.history.replaceState(null, "", `#entregas/${key}`);
    setVista(key);
    setMasMovilAbierto(false);
  };

  const refrescar = () => {
    cargarResumen();
    cargarPersonal();
    cargarLotesAbiertosPrevios();
    historial.reload();
    avance.reload();
  };

  const crearLote = async (payload) => {
    const creado = await api.crearLote(payload);
    notify(`Lote #${creado.id} creado.`);
    refrescar();
    ir("lotes");
    return creado;
  };

  const editarLote = async (payload) => {
    const actualizado = await api.actualizarLote(loteEnEdicion.id, payload);
    notify(`Lote #${actualizado.id} actualizado.`);
    setLoteEnEdicion(null);
    refrescar();
    ir(origenEdicion.current);
    return actualizado;
  };

  const abrirEdicion = async (lote) => {
    try {
      cerrarDetalle();
      const actual = await api.lote(lote.id);
      if (actual.estado !== "ABIERTO" && !config.permissions.can_force_close) {
        notify("El lote ya está cerrado. Actualizá la lista para ver su estado.");
        return;
      }
      origenEdicion.current = vista;
      setLoteEnEdicion(actual);
      ir("editar");
    } catch (error) {
      notify(error.message);
    }
  };

  // El acta de sobrantes sigue al día elegido en la gráfica, si hay uno.
  const filtrosActa = historial.filters.dia_desde
    ? { ...historial.filters, fecha_desde: historial.filters.dia_desde, fecha_hasta: historial.filters.dia_hasta || historial.filters.dia_desde }
    : historial.filters;

  // Desde el Resumen, cada cifra abre los lotes de ese periodo en Anteriores.
  const verLotes = (filtros) => {
    historial.setFilters({ ...LOTES_FILTROS_INICIALES, fecha_desde: "", ...filtros });
    ir("historial");
  };

  const verAbiertosPrevios = () => {
    historial.setFilters({ q: "", responsable_id: "", barrio_codigo: "", tipo_documento: "", estado: "ABIERTO", dia_desde: "", dia_hasta: "", fecha_desde: "", fecha_hasta: addDaysIso(config.jornada?.fecha || toLocalIsoDate(), -1) });
    ir("historial");
  };

  // Cada renglon de "Requiere atencion" salta directo a Pendientes con su propio filtro
  // (dias_minimos, estado), en vez de solo mostrar el numero.
  const irAPendientes = (filtros) => {
    pendientes.setFilters({ ...NO_ENTREGADAS_FILTROS_INICIALES, ...filtros });
    ir("pendientes");
  };

  const abrirCierre = async (lote) => {
    try {
      const actual = await api.lote(lote.id);
      if (actual.estado !== "ABIERTO") { setLoteDetalle(actual); return; }
      cerrarDetalle();
      setLoteEnCierre(actual);
    } catch (error) {
      notify(error.message);
    }
  };

  const cerrarAviso = useCallback(() => setLoteCerrado(null), []);
  const cerrarPlanDe = useCallback(() => setPlanDe(null), []);
  // Desde "Mi día", #entregas/lotes?plan=1 abre de una vez el plan del técnico.
  useEffect(() => {
    if (!config || !/[?&]plan=1/.test(window.location.hash)) return;
    window.history.replaceState(null, "", "#entregas/lotes");
    if (config.permissions?.can_close_own_lote && config.personal_vinculado?.id) setPlanDe({ id: config.personal_vinculado.id });
  }, [config]);
  const planGuardado = useCallback(() => {
    setPlanVersion((valor) => valor + 1);
    avance.reload();
    if (config?.permissions?.can_view_all) cargarPrioridadTop();
  }, [avance.reload, cargarPrioridadTop, config?.permissions?.can_view_all]);

  const guardarPersonal = async (id, payload) => {
    if (id) await api.actualizarPersonal(id, payload);
    else await api.crearPersonal(payload);
    await cargarPersonal();
    notify(id ? "Persona actualizada." : "Persona registrada.");
  };

  if (!config) {
    return (
      <main className="cl-module ent-module">
        <div className="cl-module-loading">
          {configError ? (
            <>
              <Icon name="refresh" />
              {configError}
              <button type="button" onClick={() => { setConfigError(""); api.config().then(setConfig).catch((error) => setConfigError(error.message)); }}>Reintentar</button>
            </>
          ) : (
            <LatticeLoader label="Cargando Control de entregas…" showTimer />
          )}
        </div>
      </main>
    );
  }

  const subvistas = SUBVISTAS.filter((item) => {
    if (item.key === "reportes") return config.permissions.can_generate_report;
    if (item.key === "reparto") return config.permissions.can_manage_reparto;
    if (item.key === "prioridad") return Boolean(config.permissions.can_view_prioridad);
    if (item.key === "cuadre") return Boolean(config.permissions.can_view_cuadre);
    if (["descartes", "exclusiones", "solares"].includes(item.key)) return config.permissions.can_view_descartes;
    return true;
  });
  // En el escritorio, operación va a la vista y gestión en su menú (si solo hay una
  // sección de gestión, va como pestaña).
  const gestionTodas = subvistas.filter((item) => GESTION.includes(item.key));
  const operacion = gestionTodas.length > 1 ? subvistas.filter((item) => !GESTION.includes(item.key)) : subvistas;
  const gestion = gestionTodas.length > 1 ? gestionTodas : [];
  // En la barra inferior del celular caben 5 pestañas con su nombre completo; si hay
  // más, van 4 y "Más" abre el resto.
  const movilPrincipales = subvistas.length > 5 ? subvistas.slice(0, 4) : subvistas;
  const movilExtra = subvistas.length > 5 ? subvistas.slice(4) : [];
  const movilExtraActiva = movilExtra.some((item) => item.key === vista);
  // Cifra de cada pestaña: lo que espera acción en esa sección. Anteriores en rojo,
  // porque un lote de otro día abierto ya está atrasado.
  const contadorDe = (key) => ({
    lotes: contadores.hoyAbiertos ? { n: contadores.hoyAbiertos, etiqueta: contadores.hoyAbiertos === 1 ? "lote de hoy por cerrar" : "lotes de hoy por cerrar" } : null,
    historial: lotesAbiertosPrevios.total ? { n: lotesAbiertosPrevios.total, etiqueta: lotesAbiertosPrevios.total === 1 ? "lote anterior sin cerrar" : "lotes anteriores sin cerrar", tono: "critico" } : null,
    pendientes: contadores.pendientes ? { n: contadores.pendientes, etiqueta: contadores.pendientes === 1 ? "documento pendiente" : "documentos pendientes" } : null
  })[key] || null;
  const propioId = config.personal_vinculado?.id;

  return (
    <main className="cl-module ent-module">
      {/* El nombre del módulo ya está marcado en el menú lateral: aquí solo queda
          para lectores de pantalla, y las pestañas suben al lugar del título. */}
      <header className="cl-module-header ent-head">
        <h1 className="sr-only">Control de entregas</h1>
        <nav ref={refMenu} className="ent-menu" aria-label="Secciones de Control de entregas">
          {operacion.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`ent-menu-card ${vista === item.key ? "is-active" : ""}`}
              aria-current={vista === item.key ? "page" : undefined}
              onClick={() => ir(item.key)}
            >
              <Icon name={item.icon} />
              <span>{item.corto}</span>
              <Contador valor={contadorDe(item.key)} />
            </button>
          ))}
        </nav>
        <div className="cl-drawer-main-actions ent-header-action">
          {gestion.length ? <MenuGestion opciones={gestion} vista={vista} onElegir={ir} /> : null}
          {config.permissions.can_create_lote ? (
            <button type="button" className="cl-primary" onClick={() => ir("nuevo")}>
              <Icon name="plus" />
              Nuevo lote
            </button>
          ) : null}
        </div>
      </header>

      <nav className="ent-mobile-tabs" aria-label="Navegación móvil de Control de entregas">
        {movilPrincipales.map((item) => (
          <button key={item.key} type="button" className={vista === item.key ? "is-active" : ""} aria-label={item.label} aria-current={vista === item.key ? "page" : undefined} onClick={() => ir(item.key)}>
            <span className="ent-tab-icono"><Icon name={item.icon} /><Contador valor={contadorDe(item.key)} /></span>
            <span>{item.cortoMovil || item.corto}</span>
          </button>
        ))}
        {movilExtra.length ? (
          <button
            type="button"
            className={movilExtraActiva || masMovilAbierto ? "is-active" : ""}
            aria-expanded={masMovilAbierto}
            aria-controls="ent-mobile-mas"
            onClick={() => setMasMovilAbierto((abierto) => !abierto)}
          >
            <Icon name={movilExtraActiva ? movilExtra.find((item) => item.key === vista).icon : "more"} />
            <span>{movilExtraActiva ? movilExtra.find((item) => item.key === vista).corto : "Más"}</span>
          </button>
        ) : null}
        {masMovilAbierto ? (
          <div id="ent-mobile-mas" className="ent-mobile-mas">
            {movilExtra.map((item) => (
              <button key={item.key} type="button" className={vista === item.key ? "is-active" : ""} aria-current={vista === item.key ? "page" : undefined} onClick={() => ir(item.key)}>
                <Icon name={item.icon} />
                <span><strong>{item.label}</strong><small>{item.hint}</small></span>
              </button>
            ))}
          </div>
        ) : null}
      </nav>

      {vista === "lotes" || vista === "historial" ? (
        <CalendarioEntregas
          hoy={config.jornada?.fecha || toLocalIsoDate()}
          filtros={vista === "historial" ? historial.filters : null}
          onHoy={() => ir("lotes")}
          onPeriodo={(fechas) => {
            if (vista === "historial") historial.setFilters(fechas);
            else verLotes(fechas);
          }}
        />
      ) : null}

      {lotesAbiertosPrevios.total > 0 && (vista !== "lotes" || !config.permissions.can_view_all) ? <div className="ent-critical-banner" role="status"><Icon name="warning" /><div><strong>{formatNumber(lotesAbiertosPrevios.total)} {lotesAbiertosPrevios.total === 1 ? "lote de jornadas anteriores sigue abierto" : "lotes de jornadas anteriores siguen abiertos"}</strong><span>Prioridad de cierre · la justificación no elimina el pendiente.</span></div><button type="button" className="cl-secondary" onClick={verAbiertosPrevios}>Resolver cierres →</button></div> : null}

      {vista === "resumen" ? (() => {
        const oficina = Boolean(config.permissions.can_view_all);
        const filtrosSemana = { fecha_desde: resumen?.periodo.fecha_inicio || "", fecha_hasta: resumen?.periodo.fecha_fin || "" };
        const sinPlan = oficina ? sinPlanParaManana(avance.mes) : [];
        const equipo = oficina && avance.mes ? equipoHoy({ barrios: avance.mes.barrios, lotesHoy: avance.lotesHoy, proxima: avance.mes.proxima_jornada }) : [];
        const comparacion = textoComparacion(resumen?.periodo_anterior, resumen?.periodo);
        const actualizar = () => {
          cargarResumen();
          if (oficina) { avance.reload(); cargarPrioridadTop(); }
        };
        const atencion = (
          <div className="ent-card ent-atencion">
            <h3>Requiere atención</h3>
            <ul className="ent-lista-plana" onKeyDown={(event) => { if (["Enter", " "].includes(event.key) && event.target.getAttribute("role") === "button") { event.preventDefault(); event.target.click(); } }}>
              {oficina && sinPlan.length ? (
                <li className="is-atencion is-clickable" role="button" tabIndex={0} onClick={() => { const tarjeta = document.getElementById("ent-equipo-hoy"); tarjeta?.scrollIntoView({ behavior: "smooth", block: "center" }); tarjeta?.querySelector(".ent-equipo-manana-boton.is-sin-plan")?.focus({ preventScroll: true }); }} title="Cada técnico lo anota al cerrar su lote o desde Hoy; la oficina, en El equipo hoy.">
                  <div>
                    <span className="ent-fila-etiqueta"><i />Sin plan para la próxima jornada</span>
                    <small>{sinPlan.map((fila) => fila.nombre).join(" · ")}</small>
                  </div>
                  <strong>{formatNumber(sinPlan.length)}</strong>
                </li>
              ) : null}
              <li className="is-clickable" role="button" tabIndex={0} onClick={() => verLotes({ estado: "ABIERTO", ...filtrosSemana })}>
                <span className="ent-fila-etiqueta">
                  <i />
                  Lotes abiertos
                </span>
                <strong>{formatNumber(resumen?.lotes_abiertos)}</strong>
              </li>
              <li className="is-atencion is-clickable" role="button" tabIndex={0} onClick={() => irAPendientes({ dias_minimos: "3", ...filtrosSemana })}>
                <span className="ent-fila-etiqueta">
                  <i />
                  Pendientes con más de 3 días
                </span>
                <strong>{formatNumber(resumen?.pendientes_mas_3_dias)}</strong>
              </li>
              <li className="is-critico is-clickable" role="button" tabIndex={0} onClick={() => irAPendientes({ dias_minimos: "7", ...filtrosSemana })}>
                <span className="ent-fila-etiqueta">
                  <i />
                  Pendientes con más de 7 días
                </span>
                <strong>{formatNumber(resumen?.pendientes_mas_7_dias)}</strong>
              </li>
            </ul>
            <button type="button" className="cl-secondary" onClick={() => irAPendientes({ dias_minimos: "" })}>
              Ver documentos pendientes
            </button>
          </div>
        );
        const sobrantes = (
          <GraficoBarriosSobrantes
            rows={resumen?.por_barrio || []}
            onSelect={(fila) => verLotes({ barrio_codigo: fila.barrio_codigo, ...filtrosSemana })}
          />
        );
        return (
          <section className="cl-inbox ent-resumen">
            <div className="cl-inbox-head ent-head-compacta">
              <div className="ent-periodo-semanal">
                <h3>Semana del {rangoSemana(resumen?.periodo) || "…"}</h3>
                {comparacion && <p><Icon name="history" />{comparacion}</p>}
                {resumen?.lotes_abiertos > 0 && <p>La efectividad es parcial. {formatNumber(resumen.lotes_abiertos)} {resumen.lotes_abiertos === 1 ? "lote sigue abierto" : "lotes siguen abiertos"}.</p>}
              </div>
              <div className="ent-resumen-acciones">
                <button type="button" className="cl-secondary ent-dias-trabajo" aria-expanded={calendarioVisible}
                  aria-controls="ent-dias-trabajo" onClick={() => mostrarCalendario(valor => !valor)}>
                  <Icon name="calendar" />Días de trabajo<Icon name="chevronDown" />
                </button>
                <button type="button" className="cl-quiet ent-icon-only" onClick={actualizar} disabled={cargandoResumen} aria-label={cargandoResumen ? "Actualizando…" : "Actualizar el resumen"} title="Actualizar">
                  <Icon name="refresh" className={cargandoResumen ? "ent-refresh-icon is-spinning" : "ent-refresh-icon"} />
                </button>
                {oficina ? (
                  <MenuImprimir notify={notify}
                    mes={avance.mes}
                    onPrioridad={() => ir("prioridad")}
                    onReportes={config.permissions.can_generate_report ? () => ir("reportes") : null}
                  />
                ) : null}
              </div>
            </div>

            <div id="ent-dias-trabajo" hidden={!calendarioVisible}>
              {calendarioVisible && <CalendarioEntregas
                hoy={config.jornada?.fecha || toLocalIsoDate()}
                onHoy={() => { mostrarCalendario(false); ir("lotes"); }}
                onPeriodo={periodo => { mostrarCalendario(false); verLotes(periodo); }}
              />}
            </div>
            <EntregasStats
              resumen={resumen}
              onSelect={(clave) => {
                if (["pendientes", "reentregadas", "no_localizadas"].includes(clave)) {
                  irAPendientes({ estado: { pendientes: "PENDIENTE", reentregadas: "REENTREGADA", no_localizadas: "NO_LOCALIZADA" }[clave], ...filtrosSemana });
                  return;
                }
                verLotes(filtrosSemana);
              }}
            />

            {oficina ? (
              <div className="ent-resumen-oficina">
                <div className="ent-resumen-col">
                  {avance.mes?.total ? (
                    <div className="ent-card ent-resumen-avance">
                      <AvanceMes mes={avance.mes} api={api} onAbrirLote={abrirDetalle}
                        onDocumento={setDocumentoAbierto} onPlan={config.permissions.can_manage_reparto ? setPlanDe : null}
                        onTotal={config.permissions.can_edit_total_barrio ? refrescar : null} notify={notify} />
                    </div>
                  ) : null}
                  {config.permissions.can_view_prioridad ? (
                    <PrioridadResumen datos={prioridadTop.datos} error={prioridadTop.error} onVerTodo={() => ir("prioridad")} />
                  ) : null}
                  <div className="ent-resumen-pareja">
                    <GraficoPorDia rows={resumen?.por_dia || []} />
                    {sobrantes}
                  </div>
                </div>
                <div className="ent-resumen-col">
                  {atencion}
                  <EquipoHoy filas={equipo} proxima={avance.mes?.proxima_jornada} hoy={avance.mes?.hasta} onAnotar={config.permissions.can_manage_reparto ? setPlanDe : null} />
                </div>
              </div>
            ) : (
              <div className="ent-resumen-grid">
                <GraficoPorDia rows={resumen?.por_dia || []} />
                {atencion}
                <div className="ent-resumen-wide">{sobrantes}</div>
              </div>
            )}
          </section>
        );
      })() : null}

      {vista === "nuevo" && config.permissions.can_create_lote ? (
        <LoteForm
          key={`lote-${session?.user?.id}-nuevo`}
          config={config}
          personal={personal}
          sessionUserId={session?.user?.id}
          notify={notify}
          onSaved={crearLote}
          onCancel={() => ir("lotes")}
        />
      ) : null}

      {vista === "editar" && loteEnEdicion && config.permissions.can_edit_lote ? (
        <LoteForm
          key={`lote-${session?.user?.id}-${loteEnEdicion.id}`}
          config={config}
          personal={personal}
          sessionUserId={session?.user?.id}
          notify={notify}
          lote={loteEnEdicion}
          onSaved={editarLote}
          onCancel={() => {
            setLoteEnEdicion(null);
            ir(origenEdicion.current);
          }}
        />
      ) : null}

      {vista === "lotes" ? (
        <HoyJornada
          model={avance}
          fecha={config.jornada?.fecha || toLocalIsoDate()}
          oficina={Boolean(config.permissions.can_view_all)}
          propioId={propioId}
          puedeCerrar={Boolean(config.permissions.can_close_own_lote)}
          onAbrirLote={abrirDetalle}
          onEditar={config.permissions.can_edit_lote ? abrirEdicion : null}
          onCerrar={abrirCierre}
          plan={config.permissions.can_close_own_lote && propioId ? (
            <PlanMananaTarjeta key={`plan-${propioId}-${planVersion}`} api={api} responsableId={propioId} notify={notify} onGuardado={avance.reload} />
          ) : null}
        />
      ) : null}

      {vista === "pendientes" ? (
        <NoEntregadasTable
          model={pendientes}
          config={config}
          personal={personal}
          api={api}
          notify={notify}
          onOpen={(documento) => setDocumentoAbierto(documento.id)}
          onCicloCerrado={() => { api.config().then(setConfig).catch(() => {}); pendientes.reload(); refrescar(); }}
        />
      ) : null}

      {vista === "cuadre" && config.permissions.can_view_cuadre ? (
        <CuadreTecnicos api={api} notify={notify} puedeCorregir={Boolean(config.permissions.can_edit_total_barrio)} onAbrirLote={(id) => abrirDetalle({ id })} />
      ) : null}

      {vista === "exclusiones" && config.permissions.can_view_descartes ? (
        <ExclusionesEntrega
          api={api}
          config={config}
          notify={notify}
          onCambio={(lista) => setConfig((actual) => ({ ...actual, exclusiones: lista.map(({ id, tipo, valor, llave, nota }) => ({ id, tipo, valor, llave, nota })) }))}
        />
      ) : null}

      {vista === "solares" && config.permissions.can_view_descartes ? (
        <SolaresBaldios api={api} config={config} notify={notify} onOpenDocumento={(documento) => setDocumentoAbierto(documento.id)} onInspeccionar={navigate ? (datos) => navigate("inspecciones", datos) : null} />
      ) : null}

      {vista === "descartes" && config.permissions.can_view_descartes ? (
        <ControlDescartes api={api} config={config} notify={notify} onOpen={(documento) => setDocumentoAbierto(documento.id)} />
      ) : null}

      {vista === "historial" ? (
        <LotesAnteriores
          model={historial}
          config={config}
          personal={personal}
          permissions={config.permissions}
          acciones={<ActaSobrantesConsolidada api={api} filtros={filtrosActa} motivos={config.motivos} notify={notify} />}
          onOpen={abrirDetalle}
          onEditar={abrirEdicion}
          onCerrar={abrirCierre}
        />
      ) : null}

      {vista === "prioridad" && config.permissions.can_view_prioridad ? (
        <PrioridadBarrios api={api} config={config} notify={notify} />
      ) : null}

      {vista === "reparto" && config.permissions.can_manage_reparto ? (
        <RepartoBarrios model={reparto} personal={personal} permissions={config.permissions} notify={notify} />
      ) : null}

      {vista === "personal" ? (
        <PersonalCampoTable
          config={config}
          personal={personal}
          permissions={config.permissions}
          usuarios={usuarios}
          notify={notify}
          onSubmit={guardarPersonal}
          onToggle={(persona) => guardarPersonal(persona.id, { activo: !persona.activo })}
        />
      ) : null}

      {vista === "reportes" && config.permissions.can_generate_report ? (
        <ReportesSemanales api={api} config={config} permissions={config.permissions} notify={notify} />
      ) : null}

      {loteEnCierre ? (
        <CierreLoteDialog
          key={`cierre-${session?.user?.id}-${loteEnCierre.id}`}
          api={api}
          config={config}
          lote={loteEnCierre}
          sessionUserId={session?.user?.id}
          notify={notify}
          onClose={() => setLoteEnCierre(null)}
          onSaved={(actualizado) => {
            setLoteEnCierre(null);
            refrescar();
            setLoteCerrado(actualizado || loteEnCierre);
          }}
        />
      ) : null}

      {loteCerrado ? (
        <LoteCerradoAviso
          lote={loteCerrado}
          api={api}
          notify={notify}
          onListo={cerrarAviso}
          onVerLote={() => { const lote = loteCerrado; setLoteCerrado(null); abrirDetalle(lote); }}
          onPlanGuardado={planGuardado}
        />
      ) : null}
      {planDe ? (
        <PlanBarriosDialog api={api} responsableId={planDe.id} notify={notify} onCerrar={cerrarPlanDe} onGuardado={planGuardado} />
      ) : null}

      {loteDetalle ? <LoteDetalle key={loteDetalle.id} lote={loteDetalle} usuarioId={session?.user?.id} permissions={config.permissions} motivos={config.motivos} plantillas={config.plantillas_aviso} api={api} notify={notify} onClose={cerrarDetalle} onEdit={abrirEdicion} onCerrar={abrirCierre} onChanged={() => { abrirDetalle(loteDetalle); refrescar(); }} onDeleted={() => { cerrarDetalle(); refrescar(); }} /> : null}

      {documentoAbierto ? (
        <NoEntregadaDetalle
          api={api}
          config={config}
          id={documentoAbierto}
          personal={personal}
          permissions={config.permissions}
          notify={notify}
          onClose={() => {
            setDocumentoAbierto(null);
            if (window.location.hash.includes("?documento=")) window.history.replaceState(null, "", "#entregas/pendientes");
          }}
          onChanged={() => {
            pendientes.reload();
            if (vista === "resumen") avance.reload();
            cargarResumen();
          }}
        />
      ) : null}
    </main>
  );
}

export { SUBVISTAS as ENTREGAS_SUBVISTAS };
