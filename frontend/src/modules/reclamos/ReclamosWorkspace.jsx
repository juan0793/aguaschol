import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import ReclamosCampo from "./ReclamosCampo";
import ReclamosOficina from "./ReclamosOficina";
import ReclamosImpresion from "./ReclamosImpresion";
import { leerTecnicoVisto } from "../midia/miDiaMemoria";
import { fechaHora, leerJson, textoError } from "./reclamosFormato";
import "./reclamos.css";

const REFRESCO_MS = 60000;
const FILTRO_INICIAL = { estado: "ABIERTOS", responsable: "", q: "", pagina: 1, agrupar: "dia", orden: "ANTIGUOS", registro: "", fecha: "" };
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
  const [impresion, setImpresion] = useState(null);
  const pedido = useRef(0);

  const cargar = useCallback(async ({ silencioso = false } = {}) => {
    const numero = ++pedido.current;
    if (!silencioso) setCargando(true);
    try {
      const params = new URLSearchParams({ estado: filtros.estado, pagina: String(filtros.pagina) });
      if (filtros.responsable) params.set("responsable", filtros.responsable);
      if (filtros.q) params.set("q", filtros.q);
      if (filtros.registro) params.set("registro", filtros.registro);
      if (filtros.fecha) params.set("fecha", filtros.fecha);
      if (filtros.estado === "CERRADO") params.set("agrupar", filtros.agrupar);
      else if (filtros.orden === "RECIENTES") params.set("orden", filtros.orden);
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
  const imprimir = (lista) => {
    const vigentes = new Map((data?.items || []).map((item) => [item.id, item]));
    setImpresion({ reclamos: lista.map((item) => vigentes.get(item.id) || item), en: fechaHora(new Date().toISOString()) });
  };

  // Antes de armar la ficha se pide al SIG dónde queda cada clave y, a Entregas, si el
  // documento quedó como sobrante en algún lote. Si algo no responde, la ficha sale igual
  // (sin mapa o sin el sobrante).
  useEffect(() => {
    if (!impresion || impresion.ubicaciones) return undefined;
    let vivo = true;
    const claves = [...new Set(impresion.reclamos.map((reclamo) => reclamo.clave_catastral).filter(Boolean))];
    const pedir = (ruta, campo) => apiFetch(ruta)
      .then((respuesta) => leerJson(respuesta, ""))
      .then((cuerpo) => cuerpo[campo] || {})
      .catch(() => ({}));
    Promise.all([
      claves.length ? pedir(`/entregas/reclamos/ubicaciones?${new URLSearchParams({ claves: claves.join(",") })}`, "ubicaciones") : {},
      pedir(`/entregas/reclamos/sobrantes?${new URLSearchParams({ ids: impresion.reclamos.map((reclamo) => reclamo.id).join(",") })}`, "sobrantes")
    ]).then(([ubicaciones, sobrantes]) => {
      if (vivo) setImpresion((actual) => actual && { ...actual, ubicaciones, sobrantes });
    });
    return () => { vivo = false; };
  }, [apiFetch, impresion]);
  const fichaLista = useCallback(() => setImpresion((actual) => (actual && !actual.lista ? { ...actual, lista: true } : actual)), []);

  // La ficha se monta fuera de pantalla; cuando sus mapas y su logo están listos se marca
  // <body> (saca la app del flujo) y se imprime. Al terminar se desmonta.
  const fichaImprimible = Boolean(impresion?.lista);
  useEffect(() => {
    if (!fichaImprimible) return undefined;
    let vivo = true;
    const limpiar = () => {
      document.body.classList.remove("rc-imprimiendo");
      if (vivo) setImpresion(null);
    };
    // Safari no siempre avisa "afterprint": también se limpia al salir del modo impresión.
    const modoImpresion = window.matchMedia?.("print");
    const alSalirDeImpresion = (evento) => { if (!evento.matches) limpiar(); };
    const imagenes = [...document.querySelectorAll(".rc-imp-portal img")];
    Promise.all(imagenes.map((imagen) => imagen.decode?.().catch(() => {}))).then(() => {
      if (!vivo) return;
      document.body.classList.add("rc-imprimiendo");
      window.addEventListener("afterprint", limpiar, { once: true });
      modoImpresion?.addEventListener?.("change", alSalirDeImpresion);
      window.print();
    });
    return () => {
      vivo = false;
      window.removeEventListener("afterprint", limpiar);
      modoImpresion?.removeEventListener?.("change", alSalirDeImpresion);
      document.body.classList.remove("rc-imprimiendo");
    };
  }, [fichaImprimible]);

  const cambiar = (cambio) => setFiltros((actual) => ({ ...actual, ...cambio, pagina: cambio.pagina ?? 1 }));
  const reemplazar = (reclamo) => setData((actual) => {
    if (!actual) return actual;
    const cambiar = (lista) => lista?.map((item) => (item.id === reclamo.id ? reclamo : item));
    return { ...actual, items: cambiar(actual.items), abiertos: cambiar(actual.abiertos)?.filter((item) => item.estado !== "CERRADO") };
  });

  const accion = async (ruta, opciones, mensaje, { sinRecargar = false } = {}) => {
    const reclamo = await leerJson(await apiFetch(ruta, opciones), mensaje);
    if (reclamo?.id) reemplazar(reclamo);
    if (!sinRecargar) recargar({ silencioso: true });
    return reclamo;
  };

  // Quita los filtros; con `texto`, deja solo esa búsqueda.
  const limpiar = (texto = "", estado = "ABIERTOS") => { setBusqueda(texto); setFiltros((actual) => ({ ...FILTRO_INICIAL, agrupar: actual.agrupar, orden: actual.orden, estado, q: texto })); };

  const total = data?.total || 0;
  const desde = total ? (filtros.pagina - 1) * (data?.por_pagina || 30) + 1 : 0;
  const hasta = Math.min(filtros.pagina * (data?.por_pagina || 30), total);
  const paginas = total > (data?.por_pagina || 30) ? <nav className="rc-paginas" aria-label="Páginas">
      <span>{desde}–{hasta} de {total}</span>
      <button type="button" onClick={() => cambiar({ pagina: filtros.pagina - 1 })} disabled={filtros.pagina === 1} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
      <button type="button" onClick={() => cambiar({ pagina: filtros.pagina + 1 })} disabled={hasta >= total} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
    </nav> : null;
  const portalImpresion = impresion?.ubicaciones ? createPortal(
    <div className="rc-imp-portal">
      <ReclamosImpresion reclamos={impresion.reclamos} ubicaciones={impresion.ubicaciones} sobrantes={impresion.sobrantes} onListo={fichaLista}
        impresoEn={impresion.en} impresoPor={user?.full_name || user?.username || ""} />
    </div>,
    document.body
  ) : null;

  if (!oficina) return <>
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
    {portalImpresion}
  </>;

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
    onRegistrado={(reclamo) => {
      showAlert?.(`Reclamo #${reclamo.id} registrado${reclamo.responsable ? ` para ${reclamo.responsable.nombre}` : ""}.`);
      limpiar();
      cargar({ silencioso: true });
    }}
    seleccion={seleccion}
    onSeleccion={setSeleccion}
    paginas={paginas}
    focoId={focusRequest?.reclamoId || null}
    onFocoUsado={onFocusConsumed}
  />;
}
