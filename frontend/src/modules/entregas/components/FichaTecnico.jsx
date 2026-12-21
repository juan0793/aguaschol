import { useEffect, useState } from "react";
import { BadgeCheck, CalendarDays, ChevronRight, MapPin, ClipboardList } from "lucide-react";
import CalendarioEntregas from "./CalendarioEntregas";
import { actividadTecnico, cargarActividad, textoJornadas } from "../utils/avanceMes.js";
import { estadoLoteLabel, formatCount, formatDate, formatNumber, formatPercent } from "../utils/entregasFormatters.js";
import { agruparPorDia, diaEnPalabras } from "../utils/anteriores.js";
import "../styles/fichaTecnico.css";

function useFilas(consultar, mes, id, pendientes = false) {
  const [datos, setDatos] = useState({});
  const [intento, reintentar] = useState(0);
  useEffect(() => {
    let vigente = true;
    const filtros = { responsable_id: id, fecha_desde: mes.desde, fecha_hasta: mes.hasta };
    if (pendientes) filtros.estado = "PENDIENTE";
    cargarActividad(consultar, filtros, () => vigente)
      .then((filas) => { if (vigente) setDatos({ filas }); })
      .catch((error) => { if (vigente) setDatos({ error: error.message || "No se pudo cargar la información." }); });
    return () => { vigente = false; };
  }, [consultar, mes, id, pendientes, intento]);
  return { ...datos, repetir: () => { setDatos({}); reintentar(intento + 1); } };
}

function EstadoCarga({ error, repetir }) {
  return error ? <div role="alert">{error} <button type="button" className="cl-quiet" onClick={repetir}>Reintentar</button></div>
    : <p role="status">Consultando actividad…</p>;
}

function Pendientes({ api, mes, id, onDocumento }) {
  const consulta = useFilas(api.noEntregadas, mes, id, true);
  if (!consulta.filas) return <EstadoCarga {...consulta} />;
  if (!consulta.filas.length) return <p>No hay documentos pendientes en este ciclo.</p>;
  return <div className="ent-ficha-listado">
    {consulta.filas.map((doc) => (
      <button key={doc.id} type="button" onClick={() => onDocumento(doc.id)}>
        <span><strong>{doc.abonado_nombre || doc.numero_abonado || doc.clave_catastral}</strong>
          <small>{doc.barrio_nombre} · Lote #{doc.lote_id} · {formatDate(doc.fecha_lote)}</small>
        </span>
        <span>{formatCount(doc.dias_pendiente, "día")}</span><ChevronRight size={16} />
      </button>
    ))}
  </div>;
}

function Historial({ mes, lotes, actividad, onAbrirLote }) {
  const [rango, setRango] = useState(null);
  const desde = rango?.dia_desde || rango?.fecha_desde || mes.desde;
  const hasta = rango?.dia_hasta || rango?.fecha_hasta || mes.hasta;
  const dias = agruparPorDia(lotes.filter((lote) => lote.fecha >= desde && lote.fecha <= hasta));
  return <>
    <CalendarioEntregas hoy={mes.hasta} minimo={mes.desde} actividad={actividad.porFecha} filtros={rango || {}}
      onHoy={() => setRango({ dia_desde: mes.hasta, dia_hasta: mes.hasta })} onPeriodo={setRango} />
    <div className="ent-ficha-leyenda">
      <small>El punto marca días con lotes · {formatCount(dias.length, "día")} con actividad</small>
      {rango && <button type="button" className="cl-quiet" onClick={() => setRango(null)}>Todo el ciclo</button>}
    </div>
    {!dias.length && <p>Sin lotes en las fechas seleccionadas.</p>}
    <div className="ent-ficha-listado">
      {dias.map((dia) => (
        <section key={dia.fecha}>
          <h5>{diaEnPalabras(dia.fecha, Number(mes.hasta.slice(0, 4)))} · {formatCount(dia.lotes, "lote")}</h5>
          {dia.items.map((lote) => (
            <button key={lote.id} type="button" onClick={() => onAbrirLote(lote)}>
              <span><strong>{lote.barrio_nombre}</strong><small>#{lote.id} · {estadoLoteLabel(lote.estado)}</small></span>
              <span>{lote.estado === "ABIERTO" ? formatNumber(lote.total_asignadas) + " en ruta" : formatNumber(lote.total_entregadas) + " entregados"}</span>
              <ChevronRight size={16} />
            </button>
          ))}
        </section>
      ))}
    </div>
  </>;
}

export default function FichaTecnico({ grupo, completo, mes, api, pendiente, ritmo, anotados, onPlan, onDocumento, onAbrirLote, children }) {
  const [vista, setVista] = useState("barrios");
  const consulta = useFilas(api.lotes, mes, grupo.id);
  const datos = consulta.filas && actividadTecnico(consulta.filas);
  const porcentaje = 100 * grupo.entregados / grupo.barrios.length;
  const iniciales = grupo.nombre.trim().split(/ +/).slice(0, 2).map((parte) => parte[0]).join("");
  const vistas = [
    ["barrios", "Barrios", MapPin],
    ["actividad", "Calendario y lotes", CalendarDays],
    ["pendientes", "Pendientes" + (datos ? " · " + datos.pendientes : ""), ClipboardList]
  ];
  return <section className="ent-ficha" aria-label={`Supervisión de ${grupo.nombre}`}>
    <div className="ent-ficha-cab">
      <span className="ent-ficha-avatar" aria-hidden="true">{iniciales}</span>
      <div><h4>{grupo.nombre}{completo ? <span className="ent-ficha-completo"><BadgeCheck size={15} aria-hidden="true" />Completado</span> : null}</h4><small>{formatDate(mes.desde)} – {formatDate(mes.hasta)}</small></div>
      <div className="ent-ficha-progreso">
        <strong>{formatPercent(porcentaje)}</strong>
        <small>{grupo.entregados} de {grupo.barrios.length} barrios con cierre · {pendiente.barrios} por entregar</small>
        <progress value={grupo.entregados} max={grupo.barrios.length} aria-label="Barrios con cierre" />
      </div>
    </div>
    {datos ? <dl className="ent-ficha-cifras">
      <div><dt>Entregados</dt><dd>{formatNumber(datos.entregados)}</dd><small>documentos</small></div>
      <div><dt>Promedio diario</dt><dd>{datos.promedio == null ? "—" : formatNumber(datos.promedio)}</dd><small>{formatCount(datos.jornadas, "día")} con cierre</small></div>
      <div><dt>Efectividad</dt><dd>{datos.efectividad == null ? "—" : formatPercent(datos.efectividad)}</dd><small>lotes cerrados</small></div>
      <div><dt>Tiempo estimado</dt><dd>{pendiente.jornadas ? textoJornadas(pendiente.jornadas) : pendiente.barrios ? "—" : "0 jornadas"}</dd>
        <small>{pendiente.documentos ? "≈" + formatNumber(pendiente.documentos) + " doc. por repartir" : pendiente.barrios ? "Sin estimación" : "Sin barrios pendientes"}</small>
        {pendiente.jornadas > 0 && <small>Ritmo histórico de {formatNumber(ritmo.documentos_por_jornada)} doc./día</small>}</div>
    </dl> : <EstadoCarga {...consulta} />}
    <div className="ent-ficha-plan">
      <CalendarDays size={18} aria-hidden="true" />
      <div><strong>Próxima jornada · {formatDate(mes.proxima_jornada)}</strong>
        <small>{anotados.map((barrio) => barrio.nombre).join(", ") || "Sin barrios programados"}</small>
      </div>
      {onPlan && <button type="button" className="cl-quiet" onClick={() => onPlan({ id: grupo.id })}>{anotados.length ? "Editar plan" : "Planificar"}</button>}
    </div>
    <div className="ent-ficha-vistas" role="group" aria-label="Detalle del técnico">
      {vistas.map(([id, nombre, Icono]) => <button key={id} type="button" aria-pressed={vista === id} onClick={() => setVista(id)}><Icono size={15} />{nombre}</button>)}
    </div>
    {vista === "barrios" && children(new Map(consulta.filas?.map((lote) => [lote.id, lote.fecha])))}
    {vista === "actividad" && datos && <Historial mes={mes} lotes={consulta.filas} actividad={datos} onAbrirLote={onAbrirLote} />}
    {vista === "pendientes" && <Pendientes api={api} mes={mes} id={grupo.id} onDocumento={onDocumento} />}
  </section>;
}
