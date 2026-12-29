import { useCallback, useEffect, useRef, useState } from "react";
import IndicePaginas from "./IndicePaginas";
import ReclamosCampo from "./ReclamosCampo";
import ReclamosOficina from "./ReclamosOficina";
import { leerTecnicoVisto } from "../midia/miDiaMemoria";
import { parametrosDe } from "./reclamosMesa";
import { leerJson, textoError } from "./reclamosFormato";
import { publicarConteo } from "../../utils/conteoReclamos";
import "./reclamos.css";

const REFRESCO_MS = 60000;
const FILTRO_INICIAL = { estado: "ABIERTOS", responsable: "", q: "", pagina: 1, agrupar: "dia", orden: "ANTIGUOS", registro: "", fecha: "", atrasados: false };
// El técnico entra directo a lo que falta responder.
const FILTRO_CAMPO = { ...FILTRO_INICIAL, estado: "SIN_RESPUESTA" };

// Reclamos de entrega. Todo el equipo ve todos los reclamos; el técnico escribe qué pasó
// (ReclamosCampo) y la oficina los registra y los cierra.
export default function ReclamosWorkspace({ apiFetch, session, showAlert, focusRequest, onFocusConsumed }) {
  const user = session?.user;
  // La oficina se sabe por la sesión, para que el técnico nunca vea el tablero mientras carga.
  // El supervisor de entregas (perfil Reclamos) también lleva la bandeja de la oficina.
  // "Probar como otro rol" muestra esa misma bandeja; los permisos del servidor la dejan solo para leer.
  const oficina = ["admin", "reclamos"].includes(user?.role);
  const [filtros, setFiltros] = useState(oficina ? FILTRO_INICIAL : FILTRO_CAMPO);
  const [busqueda, setBusqueda] = useState("");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  // Reclamos elegidos para imprimir o sacar en PDF varios a la vez. Se guardan completos para
  // poder imprimirlos aunque ya no estén en la página o el filtro actual.
  const [seleccion, setSeleccion] = useState(() => new Map());
  const pedido = useRef(0);

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    const numero = ++pedido.current;
    if (!silencioso) setCargando(true);
    try {
      const params = parametrosDe(filtros);
      // En la vista previa, lo "suyo" es lo del técnico elegido en Mi día.
      if (user?.preview && !oficina && leerTecnicoVisto()) params.set("tecnico", leerTecnicoVisto());
      const cuerpo = await leerJson(await apiFetch(`/entregas/reclamos?${params}`), "No se pudieron cargar los reclamos.");
      if (numero !== pedido.current) return;
      setData(cuerpo);
      setError("");
    } catch (reason) {
      if (numero === pedido.current && !silencioso) setError(textoError(reason));
    } finally {
      if (numero === pedido.current) setCargando(false);
    }
  }, [apiFetch, filtros, oficina, user?.preview]);

  useEffect(() => { cargar(); }, [cargar]);
  // El menú lateral muestra la misma cifra que esta pantalla.
  const { sin_respuesta: sinRespuesta, respondido } = data?.resumen || {};
  useEffect(() => { if (oficina && sinRespuesta != null) publicarConteo({ entrega: sinRespuesta + respondido }); }, [oficina, sinRespuesta, respondido]);
  // Una acción que termina después de cambiar de pestaña recarga la lista de ahora, no la de antes.
  const cargarVigente = useRef(cargar);
  cargarVigente.current = cargar;
  const recargar = useCallback((opciones) => cargarVigente.current(opciones), []);
  // Los reclamos nuevos llegan solos mientras la pestaña está a la vista.
  useEffect(() => {
    const tick = () => { if (document.visibilityState === "visible") cargar({ silencioso: true }); };
    const intervalo = window.setInterval(tick, REFRESCO_MS);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(intervalo); document.removeEventListener("visibilitychange", tick); };
  }, [cargar]);

  // La búsqueda de la lista espera a que se deje de escribir.
  useEffect(() => {
    const espera = window.setTimeout(() => setFiltros((actual) => (actual.q === busqueda.trim() ? actual : { ...actual, q: busqueda.trim(), pagina: 1 })), 320);
    return () => window.clearTimeout(espera);
  }, [busqueda]);

  const alternar = (reclamo) => setSeleccion((actual) => {
    const siguiente = new Map(actual);
    if (siguiente.has(reclamo.id)) siguiente.delete(reclamo.id);
    else siguiente.set(reclamo.id, reclamo);
    return siguiente;
  });
  const imprimiendo = useRef(false);
  const imprimir = async (lista) => {
    if (imprimiendo.current) return;
    imprimiendo.current = true;
    const vigentes = new Map((data?.items || []).map((item) => [item.id, item]));
    try {
      const { generarReporteReclamos } = await import("./reclamosReporte");
      await generarReporteReclamos({ apiFetch, lista: lista.map((item) => vigentes.get(item.id) || item), formato: "fichas", impresoPor: user?.full_name || user?.username || "" });
    } catch (fallo) {
      showAlert?.(textoError(fallo, "Sin conexión: la hoja necesita señal la primera vez."), "error");
    } finally {
      imprimiendo.current = false;
    }
  };

  const cambiar = (cambio) => setFiltros((actual) => ({ ...actual, ...cambio, pagina: cambio.pagina ?? 1 }));
  // El reclamo cambiado pasa de una vez a la columna o lista que le toca; la recarga lo confirma.
  const reemplazar = (reclamo) => setData((actual) => {
    if (!actual) return actual;
    const listas = [actual.items, actual.abiertos, actual.cerrados_hoy];
    const nuevo = { ...listas.map((lista) => lista?.find((item) => item.id === reclamo.id)).find(Boolean), ...reclamo };
    const poner = (lista, va) => {
      if (!lista) return lista;
      if (!va) return lista.filter((item) => item.id !== nuevo.id);
      return lista.some((item) => item.id === nuevo.id) ? lista.map((item) => (item.id === nuevo.id ? nuevo : item)) : [nuevo, ...lista];
    };
    const cerrado = nuevo.estado === "CERRADO";
    const porEntrada = (lista) => lista && [...lista].sort((a, b) => a.created_at.localeCompare(b.created_at) || a.id - b.id);
    return {
      ...actual,
      items: actual.items.map((item) => (item.id === nuevo.id ? nuevo : item)),
      abiertos: porEntrada(poner(actual.abiertos, !cerrado)),
      cerrados_hoy: poner(actual.cerrados_hoy, cerrado)
    };
  });

  const accion = async (ruta, opciones, mensaje, { sinRecargar = false } = {}) => {
    const reclamo = await leerJson(await apiFetch(ruta, opciones), mensaje);
    if (reclamo?.id) reemplazar(reclamo);
    if (!sinRecargar) recargar({ silencioso: true });
    return reclamo;
  };

  // Quita los filtros y deja solo los que se piden.
  const limpiar = (nuevos = {}) => { setBusqueda(nuevos.q || ""); setFiltros((actual) => ({ ...FILTRO_INICIAL, agrupar: actual.agrupar, orden: actual.orden, ...nuevos })); };

  const paginas = <IndicePaginas pagina={filtros.pagina} porPagina={data?.por_pagina || 30} total={data?.total || 0} onPagina={(pagina) => cambiar({ pagina })} />;
  if (!oficina) return (
    <ReclamosCampo
      apiFetch={apiFetch}
      userId={user?.id}
      vistaPrevia={Boolean(user?.preview)}
      data={data}
      error={error}
      cargando={cargando}
      filtros={filtros}
      busqueda={busqueda}
      onBuscar={setBusqueda}
      onCambiar={cambiar}
      onRecargar={() => cargar()}
      onAccion={accion}
      seleccion={seleccion}
      onElegir={(reclamo) => (reclamo ? alternar(reclamo) : setSeleccion(new Map()))}
      onImprimir={imprimir}
      paginas={paginas}
      focoId={focusRequest?.reclamoId || null}
      onFocoUsado={onFocusConsumed}
    />
  );

  return <ReclamosOficina
    apiFetch={apiFetch}
    user={user}
    showAlert={showAlert}
    data={data}
    error={error}
    cargando={cargando}
    filtros={filtros}
    busqueda={busqueda}
    onBuscar={setBusqueda}
    onCambiar={cambiar}
    onLimpiar={limpiar}
    onRecargar={recargar}
    onAccion={accion}
    onRegistrado={(reclamo) => { reemplazar(reclamo); recargar({ silencioso: true }); }}
    seleccion={seleccion}
    onSeleccion={setSeleccion}
    paginas={paginas}
    focoId={focusRequest?.reclamoId || null}
    onFocoUsado={onFocusConsumed}
  />;
}
