import { BadgeCheck, ChartNoAxesColumn, ChevronDown, ChevronRight, ChevronUp, CircleCheck, Clock3, Download, MapPin, Printer, Search, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import TarjetaTiempos from "../../midia/TarjetaTiempos";
import { filaDeTecnico } from "../../midia/miDiaDatos.js";
import FichaTecnico from "./FichaTecnico";
import TotalBarrioDialog, { BotonTotal } from "./TotalBarrioDialog";
import { totalDesdeAvance } from "../utils/totalBarrio.js";
import BarriosEntregaPrint from "../print/BarriosEntregaPrint";
import { formatCount, formatNumber, formatPercent } from "../utils/entregasFormatters";
import { textoFechaPlan } from "../utils/planBarrios.js";
import { anotadosPara, cargaDe, cargaMaxima, cargaPendiente, diaTermino, gruposPorTecnico, jornadasNecesarias, listaAvance, ritmoPorTecnico, textoJornadas, textoLugar } from "../utils/avanceMes.js";

const ESTADOS = { entregado: "Entregado", en_curso: "Lote abierto", pendiente: "Pendiente" };
// Barra de carga de un barrio: documentos por ciclo (promedio de los últimos ciclos,
// o las claves del padrón si todavía no hay historial) y cuánto de una jornada del
// técnico representa.
function CargaBarrio({ barrio, maxima, ritmo }) {
  const documentos = cargaDe(barrio);
  if (!documentos) return null;
  const estimada = barrio.carga?.fuente === "padron";
  const jornadas = textoJornadas(jornadasNecesarias(documentos, ritmo));
  const detalle = barrio.carga?.fuente === "corregido"
    ? `${barrio.nombre}: unos ${formatNumber(documentos)} documentos por ciclo, con el total de facturas corregido a mano.`
    : estimada
    ? `${barrio.nombre}: sin entregas en los ciclos anteriores; se estima con ${formatNumber(documentos)} claves del padrón.`
    : `${barrio.nombre}: ${formatNumber(documentos)} documentos por ciclo en promedio (${barrio.carga.ciclos} ${barrio.carga.ciclos === 1 ? "ciclo" : "ciclos"}; el último, ${formatNumber(barrio.carga.ultimo)}).`
      + (barrio.carga.jornadas ? ` Se repartió en ${String(barrio.carga.jornadas).replace(".", ",")} jornadas por ciclo.` : "");
  const ritmoTexto = ritmo ? ` ${barrio.responsable_nombre} reparte unos ${formatNumber(ritmo.documentos_por_jornada)} por jornada.` : "";
  return (
    <span className={`ent-mes-carga${estimada ? " is-estimada" : ""}`} title={detalle + ritmoTexto}>
      <span className="ent-mes-carga-barra" aria-hidden="true"><i style={{ width: `${Math.max((documentos / maxima) * 100, 3)}%` }} /></span>
      <small>{estimada ? "~" : "≈"}{formatNumber(documentos)} doc.{jornadas ? ` · ${jornadas}` : ""}</small>
      <span className="sr-only">{detalle + ritmoTexto}</span>
    </span>
  );
}

const fechaCorta = (iso) => (iso ? new Date(`${iso}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "short" }).replace(".", "") : "");

function DetalleBarrio({ barrio, fechas, mes, onCerrar, onAbrirLote, total, onCorregir }) {
  const ref = useRef(null);
  useEffect(() => {
    const modal = ref.current;
    modal.showModal();
    return () => modal.close();
  }, []);
  const lotes = [...barrio.lotes_abiertos, ...barrio.lotes_cerrados];
  const carga = cargaDe(barrio);
  return (
    <dialog ref={ref} className="ent-barrio-detalle" aria-labelledby="ent-nombre-barrio"
      onCancel={onCerrar} onClick={event => { if (event.target === ref.current) onCerrar(); }}>
      <article>
        <header>
          <div>
            <small>Barrio {barrio.codigo} · Desde el {fechaCorta(mes.desde)}</small>
            <h3 id="ent-nombre-barrio">{barrio.nombre}</h3>
          </div>
          <button type="button" onClick={onCerrar} aria-label="Cerrar detalle"><X size={18}/></button>
        </header>
        <dl>
          <div><dt>Responsable</dt><dd>{barrio.responsable_nombre || "Sin asignar"}</dd></div>
          <div><dt>Estado</dt><dd>{ESTADOS[barrio.estado]}{barrio.parcial ? " · Parcial" : ""}</dd></div>
          {barrio.plan && <div><dt>Jornada prevista</dt><dd>{fechaCorta(barrio.plan.fecha)}</dd></div>}
          {barrio.claves != null && <div><dt>Claves del padrón</dt><dd>{formatNumber(barrio.claves)}</dd></div>}
          {carga > 0 && <div><dt>Documentos estimados</dt><dd>≈ {formatNumber(carga)}</dd></div>}
          <div><dt>Documentos entregados</dt><dd>{barrio.entregadas == null ? "Sin dato" : formatNumber(barrio.entregadas)}</dd></div>
        </dl>
        <h4>Lotes del ciclo ({lotes.length})</h4>
        {!lotes.length && <p>Todavía no hay lotes registrados para este barrio.</p>}
        {lotes.map(id => (
          <button type="button" className="ent-barrio-lote" key={id} disabled={!onAbrirLote}
            onClick={() => { onCerrar(); onAbrirLote({id}); }}>
            <strong>#{id}</strong>{fechas.has(id) && fechaCorta(fechas.get(id))}
            <span>{barrio.lotes_abiertos.includes(id) ? "Abierto" : "Cerrado"}</span><ChevronRight size={16}/>
          </button>
        ))}
        {total && <div className="ent-mes-lotes"><BotonTotal barrio={total} onAbrir={valor => { onCerrar(); onCorregir(valor); }}/></div>}
      </article>
    </dialog>
  );
}

export default function AvanceMes({ mes, api, onAbrirLote, onDocumento, onPlan, onTotal, notify }) {
  const [abierto, setAbierto] = useState(true);
  const [busqueda, setBusqueda] = useState("");
  const [tecnico, setTecnico] = useState(null);
  const [detalle, setDetalle] = useState(null);
  const [porTecnico, setPorTecnico] = useState(false);
  const [activo, setActivo] = useState(null);
  const [verTiempos, setVerTiempos] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState(null);
  // Hoja de barrios por técnico: espera en un portal fuera de la vista, se imprime
  // cuando el logo ya cargó y se quita al cerrar el diálogo (como Descartes).
  const [hoja, setHoja] = useState(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [errorPdf, setErrorPdf] = useState("");

  useEffect(() => {
    if (!hoja) return undefined;
    let vivo = true;
    const limpiarImpresion = () => {
      document.body.classList.remove("ent-imprimiendo-acta");
      if (vivo) setHoja(null);
    };
    const modoImpresion = window.matchMedia?.("print");
    const alSalir = (evento) => { if (!evento.matches) limpiarImpresion(); };
    const imagenes = [...document.querySelectorAll(".ent-acta-portal img")];
    Promise.all(imagenes.map((imagen) => imagen.decode?.().catch(() => {}))).then(() => {
      if (!vivo) return;
      document.body.classList.add("ent-imprimiendo-acta");
      window.addEventListener("afterprint", limpiarImpresion, { once: true });
      modoImpresion?.addEventListener?.("change", alSalir);
      window.print();
    });
    return () => {
      vivo = false;
      window.removeEventListener("afterprint", limpiarImpresion);
      modoImpresion?.removeEventListener?.("change", alSalir);
      document.body.classList.remove("ent-imprimiendo-acta");
    };
  }, [hoja]);

  if (!mes || !mes.total) return null;
  const barrioActual = detalle && mes.barrios.find(b => b.codigo === detalle.codigo);
  const porcentaje = Math.min(100, Math.max(0, 100 * mes.entregados / mes.total));
  const grupos = gruposPorTecnico(mes.barrios);
  const { faltan } = listaAvance(mes.barrios, tecnico);
  const visibles = listaAvance(mes.barrios, tecnico, busqueda);
  const elegido = grupos.find((grupo) => grupo.id === tecnico);
  const tiempos = elegido ? filaDeTecnico(mes, tecnico) : null;
  // Quién ya terminó todos sus barrios (un servidor anterior no lo manda).
  const completados = new Map((mes.completados || []).map((fila) => [fila.responsable_id, fila]));
  const completo = tecnico == null ? null : completados.get(tecnico);
  const parciales = elegido ? elegido.barrios.filter((barrio) => barrio.parcial) : [];
  const maxima = cargaMaxima(mes.barrios);
  const ritmos = ritmoPorTecnico(mes.ritmo_tecnicos);
  const ritmoElegido = tecnico == null ? null : ritmos.get(tecnico);
  const pendiente = cargaPendiente(faltan, ritmoElegido);
  // Lo que los técnicos anotaron al cerrar su lote para la próxima jornada.
  const proxima = mes.proxima_jornada || "";
  const cuandoProxima = textoFechaPlan(proxima, mes.hasta);
  const planDe = (barrio) => (barrio.plan ? `Anotado para ${textoFechaPlan(barrio.plan.fecha, mes.hasta)}` : "");
  const anotadosTodos = anotadosPara(mes.barrios, proxima);
  const anotados = anotadosPara(faltan, proxima);
  const abrir = (id) => {
    setBusqueda("");
    if (abierto && tecnico === id) { setAbierto(false); return; }
    setTecnico(id);
    setAbierto(true);
  };
  // Con la lista abierta y un técnico elegido, la hoja lleva solo sus barrios.
  const alcance = abierto && elegido ? `barrios de ${elegido.nombre}` : "barrios del equipo";
  const armarHoja = () => ({ mes, tecnicoId: abierto ? tecnico : null, generadoEn: new Date().toISOString() });
  const imprimir = () => setHoja(armarHoja());
  const guardarPdf = async () => {
    setGenerandoPdf(true);
    setErrorPdf("");
    try {
      const { descargarBarriosEntregaPdf } = await import("../print/barriosEntregaPdf");
      await descargarBarriosEntregaPdf(armarHoja());
    } catch (problema) {
      setErrorPdf(problema?.message || "No se pudo generar el PDF.");
    } finally {
      setGenerandoPdf(false);
    }
  };
  const lectura = activo
    ? `${activo.nombre} · ${activo.responsable_nombre} · ${ESTADOS[activo.estado]}${activo.estado !== "pendiente" ? ` · ${formatNumber(activo.entregadas)} entregadas` : ""}${activo.plan ? ` · ${planDe(activo)}` : ""}`
    : `${formatCount(mes.en_curso, "barrio")} con lote abierto · ${formatCount(mes.pendientes, "pendiente")} · ${formatCount(mes.documentos_entregados, "documento entregado", "documentos entregados")}${anotadosTodos.length ? ` · ${formatNumber(anotadosTodos.length)} anotados para ${cuandoProxima}` : ""}`;

  // Corregir el total de facturas: solo si la pantalla lo permite y el servidor lo manda.
  const totalDe = (barrio) => (onTotal ? totalDesdeAvance(barrio) : null);

  const listaBarrios = (fechas = new Map()) => (
    <>
      <div className="ent-mes-busqueda">
        <h4>{elegido ? `Barrios de ${elegido.nombre}` : "Barrios del equipo"}</h4>
        {tiempos ? <button type="button" className="cl-quiet" aria-haspopup="dialog" onClick={() => setVerTiempos(true)}><ChartNoAxesColumn size={16} aria-hidden="true" />Tiempos por barrio</button> : null}
        {tiempos && verTiempos ? <TarjetaTiempos fila={tiempos} onCerrar={() => setVerTiempos(false)} /> : null}
        <label><Search size={16} aria-hidden="true" />
          <input type="search" aria-label="Buscar barrio o lote" placeholder="Buscar barrio o #lote" value={busqueda} onChange={(event) => setBusqueda(event.target.value)} />
        </label>
      </div>
      {!elegido && maxima && !busqueda.trim() ? (
        <p className="ent-mes-resumen-carga">
          Faltan <strong>≈{formatNumber(pendiente.documentos)} documentos</strong> en {formatNumber(pendiente.barrios)} barrios.
          {anotados.length > 0 && <span className="ent-mes-plan-linea">Para {cuandoProxima} · {formatCount(anotados.length, "barrio")} (≈{formatNumber(cargaPendiente(anotados).documentos)} doc.)</span>}
        </p>
      ) : null}
      <div className="ent-mes-columnas" key={tecnico ?? "todos"}>
        {[
          { titulo: "Por entregar", filas: visibles.faltan, vacio: "Todos los barrios están entregados.", clase: "pendientes" },
          { titulo: elegido ? "Con cierre" : "Entregados", filas: visibles.entregados, vacio: "Todavía ningún barrio entregado.", clase: "entregados" }
        ].map(({ titulo, filas, vacio, clase }) => (
          <div key={clase} className={`ent-mes-${clase}`}>
            <h4>{titulo} <span>{filas.length}</span></h4>
            {!filas.length && clase === "pendientes" && completo && !busqueda.trim() ? (
              <div className="ent-mes-completo">
                <BadgeCheck size={30} aria-hidden="true" />
                <div>
                  <strong>Completado</strong>
                  <p>{elegido.nombre} terminó {completo.barrios === 1 ? "su barrio" : `sus ${completo.barrios} barrios`} el {diaTermino(completo.completado_en)}.</p>
                  <small>{textoLugar(completo.lugar)} del equipo en este ciclo</small>
                </div>
              </div>
            ) : !filas.length && clase === "pendientes" && parciales.length && !busqueda.trim() ? (
              <div className="ent-mes-vacio">Todos sus barrios tienen cierre, pero {parciales.length === 1 ? "a uno le puede" : `a ${parciales.length} les puede`} faltar otra jornada: {parciales.map((barrio) => `${barrio.nombre} (${formatNumber(barrio.parcial.facturas)} de unas ${formatNumber(barrio.parcial.esperadas)} facturas)`).join(", ")}.
                {parciales.some(totalDe) ? (
                  <div className="tb-parciales">
                    Si el total está mal, corrígelo:
                    {parciales.map((barrio) => <BotonTotal key={barrio.codigo} barrio={totalDe(barrio)} prefijo={parciales.length > 1 ? `${barrio.nombre} · ` : ""} onAbrir={setCorrigiendo} />)}
                  </div>
                ) : null}
              </div>
            ) : !filas.length ? <p className="ent-mes-vacio">{busqueda.trim() ? "Sin coincidencias." : vacio}</p> : (
              <ul>
                {filas.map((barrio) => {
                  const listo = barrio.estado === "entregado";
                  const Icono = listo ? CircleCheck : barrio.estado === "en_curso" ? Clock3 : MapPin;
                  return (
                    <li key={barrio.codigo}>
                      <button type="button" className="ent-barrio-fila" aria-haspopup="dialog"
                        onClick={() => setDetalle({ codigo: barrio.codigo, fechas })}>
                        <span className="ent-barrio-icono"><Icono size={16} aria-hidden="true"/></span>
                        <span className="ent-barrio-texto">
                          <strong>{barrio.nombre}</strong>
                          <small>{tecnico == null ? barrio.responsable_nombre || "Sin asignar" : ESTADOS[barrio.estado]}</small>
                          {barrio.plan && <small className="ent-mes-plan">{planDe(barrio)}</small>}
                        </span>
                        {listo ? <span className="ent-barrio-cifra">{formatCount(barrio.entregadas, "entregada")}</span>
                          : barrio.estado === "en_curso" ? <span className="ent-barrio-cifra">En ruta</span>
                          : <CargaBarrio barrio={barrio} maxima={maxima} ritmo={ritmos.get(barrio.responsable_id)} />}
                        <ChevronRight className="ent-barrio-flecha" size={16} aria-hidden="true"/>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        ))}
      </div>
    </>
  );

  return (
    <div className="ent-mes">
      <div className="ent-mes-head">
        <div>
          <h3 id="ent-mes-titulo">{mes.ciclo_declarado ? "Avance del ciclo" : "Avance del mes"}</h3>
          <small>{mes.ciclo_declarado ? "Ciclo" : "Mes"} desde el {fechaCorta(mes.desde)} · barrios del reparto</small>
        </div>
        <div className="ent-ciclo-cifras">
          <p><strong>{formatNumber(mes.entregados)} de {formatNumber(mes.total)}</strong> barrios con cierre</p>
          <b>{formatPercent(porcentaje)}</b>
          <button type="button" className="cl-quiet" aria-pressed={porTecnico} title="Desglose por técnico"
            aria-label="Desglose por técnico" onClick={() => { setActivo(null); setPorTecnico(!porTecnico); }}>
            <ChartNoAxesColumn size={17}/>
          </button>
        </div>
      </div>
      {!porTecnico ? (
        <div className={porcentaje === 100 ? "ent-ciclo-progreso is-completo" : "ent-ciclo-progreso"} role="progressbar" aria-labelledby="ent-mes-titulo"
          aria-valuemin={0} aria-valuemax={mes.total} aria-valuenow={mes.entregados} aria-valuetext={`${mes.entregados} de ${mes.total} barrios con cierre`}>
          <span style={{width: `${porcentaje}%`}} />
        </div>
      ) : <div className="ent-mes-track" onMouseLeave={() => setActivo(null)}>
        {grupos.map((grupo) => (
          <button
            type="button"
            key={grupo.id}
            className={`ent-mes-grupo${abierto && tecnico === grupo.id ? " is-elegido" : ""}`}
            style={{ flexGrow: grupo.barrios.length }}
            onClick={() => abrir(grupo.id)}
            aria-label={`${grupo.nombre}: ${grupo.entregados} de ${grupo.barrios.length} barrios entregados. Ver su lista.`}
            aria-expanded={abierto && tecnico === grupo.id}
          >
            {grupo.barrios.map((barrio) => (
              <i key={barrio.codigo} className={`is-${barrio.estado}${barrio.plan ? " is-planeado" : ""}${activo?.codigo === barrio.codigo ? " is-activo" : ""}`} onMouseEnter={() => setActivo(barrio)} />
            ))}
          </button>
        ))}
      </div>}
      <div className="ent-mes-pie">
        <small aria-live="polite">{errorPdf || lectura}</small>
        <span className="ent-mes-acciones" role="group" aria-label={`Acciones de ${alcance}`}>
          <button type="button" className="cl-quiet" onClick={imprimir} disabled={Boolean(hoja)}
            title={`Imprimir ${alcance}`} aria-label={`Imprimir ${alcance}`}>
            <Printer size={16} aria-hidden="true" />
          </button>
          <button type="button" className="cl-quiet" onClick={guardarPdf} disabled={generandoPdf}
            title={`Guardar PDF de ${alcance}`} aria-label={generandoPdf ? "Generando PDF" : `Guardar PDF de ${alcance}`}>
            <Download size={16} aria-hidden="true" />{generandoPdf ? "Generando…" : "PDF"}
          </button>
          <button type="button" className="cl-quiet" aria-expanded={abierto} onClick={() => setAbierto(!abierto)}>
            {abierto ? "Ocultar lista" : "Ver lista"}
            {abierto ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
          </button>
        </span>
      </div>

      {abierto ? (
        <section className="ent-mes-lista" aria-label={elegido ? `Barrios de ${elegido.nombre}` : "Barrios del reparto"}>
          <div className="ent-mes-filtros" role="group" aria-label="Filtrar por técnico">
            {[{ id: null, nombre: "Todo el equipo", entregados: mes.entregados, barrios: mes.barrios }, ...grupos].map((grupo) => (
              <button type="button" key={grupo.id ?? "todos"} aria-pressed={tecnico === grupo.id}
                aria-label={`${grupo.nombre}, ${grupo.entregados} de ${grupo.barrios.length} barrios con cierre${completados.has(grupo.id) ? ", completado" : ""}`}
                className={completados.has(grupo.id) ? "ent-mes-listo" : undefined}
                onClick={() => { setTecnico(grupo.id); setBusqueda(""); }}>
                <strong>{grupo.nombre}</strong>
                <i aria-hidden="true"><b style={{ width: `${100 * grupo.entregados / grupo.barrios.length}%` }} /></i>
                <span>{completados.has(grupo.id) && <BadgeCheck size={15} aria-hidden="true" />} {grupo.entregados}/{grupo.barrios.length}</span>
              </button>
            ))}
          </div>
          {elegido && api ? (
            <FichaTecnico key={elegido.id} grupo={elegido} completo={completo} mes={mes} api={api} pendiente={pendiente} ritmo={ritmoElegido}
              anotados={anotados} onPlan={onPlan} onDocumento={onDocumento} onAbrirLote={onAbrirLote}>
              {listaBarrios}
            </FichaTecnico>
          ) : listaBarrios()}
        </section>
      ) : null}
      {barrioActual && <DetalleBarrio barrio={barrioActual} fechas={detalle.fechas} mes={mes}
        onCerrar={() => setDetalle(null)} onAbrirLote={onAbrirLote} total={totalDe(barrioActual)} onCorregir={setCorrigiendo} />}
      {corrigiendo ? <TotalBarrioDialog api={api} barrio={corrigiendo} notify={notify} onCerrar={() => setCorrigiendo(null)} onGuardado={onTotal} /> : null}
      {hoja ? createPortal(<div className="ent-acta-portal"><BarriosEntregaPrint hoja={hoja} /></div>, document.body) : null}
    </div>
  );
}
