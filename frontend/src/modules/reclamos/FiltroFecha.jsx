import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { fechaConDia, modoFecha, moverFecha, periodoHn, plural, semanasDelMes, tituloFiltro, tituloPeriodo } from "./reclamosFormato";

const DIAS = [["Do", "domingo"], ["Lu", "lunes"], ["Ma", "martes"], ["Mi", "miércoles"], ["Ju", "jueves"], ["Vi", "viernes"], ["Sá", "sábado"]];
const TECLAS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

// Fecha en que entró el reclamo: un calendario donde se toca el día, o el mes o año completo.
// `valor` es "2026-10-15", "2026-10", "2026" o vacío. `porDia` ({ "2026-10-15": 3 }) escribe
// en cada día cuántos hay.
export default function FiltroFecha({ valor, primero, porDia, onCambiar, etiqueta = "Fecha en que entró" }) {
  const boton = useRef(null);
  const [abierto, setAbierto] = useState(false);
  const ahora = new Date().toISOString();
  const modo = modoFecha(valor);
  const hoy = periodoHn(ahora);
  const inicio = periodoHn(primero || ahora);
  const nombre = { dia: "Día", mes: "Mes", anio: "Año" }[modo];
  const cerrar = () => { setAbierto(false); boton.current?.focus({ preventScroll: true }); };
  const elegir = (fecha) => { onCambiar(fecha); cerrar(); };
  return <div className={`rc-fecha${valor ? " is-puesta" : ""}`} role="group" aria-label={etiqueta}>
    {valor ? <button type="button" className="rc-icono-boton" disabled={valor <= inicio.slice(0, valor.length)} onClick={() => onCambiar(moverFecha(valor, -1))} aria-label={`${nombre} anterior`} title={`${nombre} anterior`}><Icon name="arrowLeft" /></button> : null}
    <button ref={boton} type="button" className="rc-fecha-boton" aria-haspopup="dialog" aria-expanded={abierto} onClick={() => setAbierto(!abierto)} title="Abrir el calendario"><Icon name="calendar" />{tituloFiltro(valor, hoy)}</button>
    {valor ? <>
      <button type="button" className="rc-icono-boton" disabled={valor >= hoy.slice(0, valor.length)} onClick={() => onCambiar(moverFecha(valor, 1))} aria-label={`${nombre} siguiente`} title={`${nombre} siguiente`}><Icon name="arrowRight" /></button>
      <button type="button" className="rc-icono-boton" onClick={() => onCambiar("")} aria-label="Quitar la fecha" title="Quitar la fecha"><Icon name="close" /></button>
    </> : null}
    {abierto ? <Calendario boton={boton} valor={valor} hoy={hoy} inicio={inicio} porDia={porDia} onElegir={elegir} onCerrar={cerrar} onSalir={() => setAbierto(false)} /> : null}
  </div>;
}

function Calendario({ boton, valor, hoy, inicio, porDia, onElegir, onCerrar, onSalir }) {
  const panel = useRef(null);
  const conTeclas = useRef(true); // al abrir y con las flechas, el foco va al día
  const acotar = (dia) => (dia < inicio ? inicio : dia > hoy ? hoy : dia);
  const [foco, setFoco] = useState(() => acotar({ 4: `${valor}-12-01`, 7: `${valor}-01`, 10: valor }[valor.length] || hoy));
  const mes = foco.slice(0, 7);
  const ayer = moverFecha(hoy, -1);
  const salir = useRef(onSalir);
  salir.current = onSalir;

  // `popover` lo pone encima de todo, también dentro de un diálogo o de una caja que recorta.
  useLayoutEffect(() => {
    const caja = panel.current;
    caja.showPopover?.();
    const ubicar = () => {
      const { left, top, bottom } = boton.current.getBoundingClientRect();
      const abajo = bottom + 6 + caja.offsetHeight <= window.innerHeight - 8;
      caja.style.left = `${Math.max(8, Math.min(left, document.documentElement.clientWidth - caja.offsetWidth - 8))}px`;
      caja.style.top = `${abajo ? bottom + 6 : Math.max(8, top - 6 - caja.offsetHeight)}px`;
    };
    const fuera = (event) => { if (!caja.contains(event.target) && !boton.current?.contains(event.target)) salir.current(); };
    ubicar();
    window.addEventListener("scroll", ubicar, true);
    window.addEventListener("resize", ubicar);
    document.addEventListener("pointerdown", fuera, true);
    return () => {
      window.removeEventListener("scroll", ubicar, true);
      window.removeEventListener("resize", ubicar);
      document.removeEventListener("pointerdown", fuera, true);
    };
  }, [boton]);
  useEffect(() => {
    if (conTeclas.current) panel.current.querySelector(`[data-dia="${foco}"]`)?.focus({ preventScroll: true });
    conTeclas.current = false;
  }, [foco]);

  const teclas = (event) => {
    if (event.key === "Escape") { event.preventDefault(); event.stopPropagation(); onCerrar(); return; }
    if (!TECLAS[event.key] || !event.target.dataset.dia) return;
    event.preventDefault();
    conTeclas.current = true;
    setFoco(acotar(moverFecha(foco, TECLAS[event.key])));
  };
  const otroMes = (paso) => setFoco(acotar(`${moverFecha(mes, paso)}-01`));
  const elegido = (periodo) => (valor === periodo ? "true" : undefined);

  return <div ref={panel} popover="manual" className="rc-cal" role="dialog" aria-label="Calendario" onKeyDown={teclas}>
    <div className="rc-cal-mes">
      <button type="button" className="rc-icono-boton" disabled={mes <= inicio.slice(0, 7)} onClick={() => otroMes(-1)} aria-label="Mes anterior"><Icon name="arrowLeft" /></button>
      <strong aria-live="polite">{tituloPeriodo(mes, "mes")}</strong>
      <button type="button" className="rc-icono-boton" disabled={mes >= hoy.slice(0, 7)} onClick={() => otroMes(1)} aria-label="Mes siguiente"><Icon name="arrowRight" /></button>
    </div>
    <table>
      <thead><tr>{DIAS.map(([corto, largo]) => <th key={largo} scope="col" abbr={largo}>{corto}</th>)}</tr></thead>
      <tbody>{semanasDelMes(mes).map((semana, indice) => <tr key={indice}>{semana.map((dia, columna) => <td key={columna}>{dia ? <button type="button" data-dia={dia} tabIndex={dia === foco ? 0 : -1} disabled={dia < inicio || dia > hoy} className={`${dia === hoy ? "is-hoy" : ""}${porDia?.[dia] ? " con-reclamos" : ""}`} aria-pressed={dia === valor} aria-label={`${fechaConDia(dia)}${porDia ? `: ${plural(porDia[dia] || 0, "reclamo", "reclamos")}` : ""}`} onClick={() => onElegir(dia)}>
        <b>{Number(dia.slice(8))}</b>{porDia?.[dia] ? <small>{porDia[dia]}</small> : null}
      </button> : null}</td>)}</tr>)}</tbody>
    </table>
    {porDia ? <p className="rc-cal-nota">El número azul es cuántos reclamos entraron ese día.</p> : null}
    <div className="rc-cal-pie">
      <button type="button" aria-pressed={elegido(hoy)} onClick={() => onElegir(hoy)}>Hoy</button>
      <button type="button" aria-pressed={elegido(ayer)} disabled={ayer < inicio} onClick={() => onElegir(ayer)}>Ayer</button>
      <button type="button" aria-pressed={elegido(mes)} onClick={() => onElegir(mes)}>Todo {tituloPeriodo(mes, "mes").split(" ")[0]}</button>
      <button type="button" aria-pressed={elegido(mes.slice(0, 4))} onClick={() => onElegir(mes.slice(0, 4))}>Todo {mes.slice(0, 4)}</button>
      <button type="button" className="is-todas" onClick={() => onElegir("")}>Todas las fechas</button>
    </div>
  </div>;
}
