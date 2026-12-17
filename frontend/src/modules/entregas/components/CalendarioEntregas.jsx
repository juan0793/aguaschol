import { useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { diaEnPalabras, periodoCalendario } from "../utils/anteriores.js";
import "../styles/calendario.css";

const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];

export default function CalendarioEntregas({ hoy, filtros, onHoy, onPeriodo, minimo, actividad }) {
  const [mensual, setMensual] = useState(false);
  const [explorar, setExplorar] = useState(null);
  const desde = filtros ? filtros.dia_desde || filtros.fecha_desde : hoy;
  const hasta = filtros ? filtros.dia_hasta || filtros.fecha_hasta : hoy;
  const referencia = hasta && hasta < hoy ? hasta : hoy;
  // Las flechas solo recorren el calendario. La lista cambia al elegir una fecha o un periodo.
  const clave = [desde, hasta, Boolean(filtros)].join("/");
  const cursor = explorar?.clave === clave ? explorar.fecha : referencia;
  const { inicio, fin, dias, titulo, anterior, siguiente } = periodoCalendario(cursor, mensual);
  const cambiarVista = (mes) => {
    if (mes === mensual) return;
    // Al cambiar de vista, conservar la selección si ya está en pantalla.
    if (referencia >= inicio && referencia <= fin) setExplorar(null);
    setMensual(mes);
  };
  const periodo = mensual ? "mes" : "semana";
  const elegir = (fecha) => {
    setExplorar(null);
    if (fecha === hoy) return onHoy();
    onPeriodo({ fecha_desde: inicio, fecha_hasta: fin < hoy ? fin : hoy, dia_desde: fecha, dia_hasta: fecha });
  };

  return (
    <section className="ent-cal" aria-label="Calendario de entregas">
      <div className="ent-cal-barra">
        <div className="ent-cal-fecha">
          <button type="button" disabled={anterior < minimo} aria-label={mensual ? "Mes anterior" : "Semana anterior"} onClick={() => setExplorar({ clave, fecha: anterior })}><ChevronLeft size={18} /></button>
          <strong aria-live="polite">{titulo}</strong>
          <button type="button" aria-label={mensual ? "Mes siguiente" : "Semana siguiente"} disabled={siguiente > hoy} onClick={() => setExplorar({ clave, fecha: siguiente })}><ChevronRight size={18} /></button>
        </div>
        <button type="button" className="ent-cal-hoy" onClick={() => elegir(hoy)}>Hoy</button>
        <div className="ent-cal-modo" role="group" aria-label="Vista del calendario">
          <button type="button" aria-pressed={!mensual} onClick={() => cambiarVista(false)}>Semana</button>
          <button type="button" aria-pressed={mensual} onClick={() => cambiarVista(true)}>Mes</button>
        </div>
        <button type="button" className="ent-cal-ver" onClick={() => {
          setExplorar(null);
          onPeriodo({ fecha_desde: inicio, fecha_hasta: fin < hoy ? fin : hoy, dia_desde: "", dia_hasta: "" });
        }}><CalendarDays size={16} />Ver {periodo}</button>
      </div>
      <div className={`ent-cal-dias${mensual ? " is-mes" : ""}`}>
        {mensual && DIAS.map((dia) => <span key={dia}>{dia}</span>)}
        {dias.map((fecha, indice) => {
          if (fecha < inicio || fecha > fin) return <span key={fecha} />;
          const seleccionado = fecha === desde && fecha === hasta;
          const enRango = !seleccionado && desde && fecha >= desde && fecha <= hasta;
          return (
            <button key={fecha} type="button" aria-label={diaEnPalabras(fecha, -1) + (actividad?.has(fecha) ? `, lotes: ${actividad.get(fecha)}` : "")}
              aria-current={fecha === hoy ? "date" : undefined} aria-pressed={seleccionado}
              className={enRango ? "is-rango" : ""} disabled={fecha > hoy || fecha < minimo} onClick={() => elegir(fecha)}>
              {!mensual && <span>{DIAS[indice]}</span>}
              <strong>{Number(fecha.slice(-2))}</strong>
              {actividad?.has(fecha) ? <i className="ent-cal-marca" aria-hidden="true" /> : null}
            </button>
          );
        })}
      </div>
    </section>
  );
}
