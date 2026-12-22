import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../../components/Icon";
import { useCifraViva } from "../hooks/useCifraViva";
import { addDaysIso, toLocalIsoDate } from "../utils/entregasDate";
import { estadoClass, estadoLoteLabel, formatLempiras, formatNumber, formatPercent, tipoDocumentoLabel } from "../utils/entregasFormatters";
import { agruparPorDia, diaEnPalabras, efectividadDe, rangoEnPalabras, seleccionEnPalabras, serieDeDias } from "../utils/anteriores";
import GraficaDias from "./GraficaDias";
import "../styles/anteriores.css";

// Anteriores: los lotes de días pasados. Una regla de días arriba (tocar un día
// filtra) y la lista agrupada por día. Mientras consulta deja lo anterior a la
// vista, atenuado, en vez de vaciar la pantalla.

// Control segmentado con un indicador que se desliza hasta la opción elegida.
function Segmentado({ etiqueta, opciones, activa, onElegir, className = "" }) {
  const caja = useRef(null);
  const [marca, setMarca] = useState(null);
  // Se vuelve a medir si cambia el ancho (llega la letra web, cambia el diseño del teléfono).
  useLayoutEffect(() => {
    const medir = () => {
      const nodo = caja.current?.querySelector('[aria-pressed="true"]');
      setMarca(nodo ? { x: nodo.offsetLeft, w: nodo.offsetWidth } : null);
    };
    medir();
    let vivo = true;
    document.fonts?.ready?.then(() => { if (vivo) medir(); });
    const observador = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(medir);
    if (observador && caja.current) observador.observe(caja.current);
    return () => { vivo = false; observador?.disconnect(); };
  }, [activa, opciones.length]);
  return (
    <div className={`ant-seg ${className}`.trim()} ref={caja} role="group" aria-label={etiqueta}>
      {marca ? <span className="ant-seg-marca" style={{ "--x": `${marca.x}px`, "--w": `${marca.w}px` }} aria-hidden="true" /> : null}
      {opciones.map((opcion) => (
        <button key={opcion.clave} type="button" aria-pressed={opcion.clave === activa} onClick={() => onElegir(opcion)}>{opcion.etiqueta}</button>
      ))}
    </div>
  );
}

function Cifra({ etiqueta, valor, formato = formatNumber, detalle, tono = "" }) {
  const vivo = useCifraViva(valor);
  return (
    <div className={`ant-cifra ${tono}`.trim()}>
      <dt>{etiqueta}</dt>
      <dd><strong>{valor == null ? "—" : formato(formato === formatNumber ? Math.round(vivo) : Math.round(vivo * 10) / 10)}</strong>{detalle ? <small>{detalle}</small> : null}</dd>
    </div>
  );
}

const ESTADOS = [
  { clave: "", etiqueta: "Todos" },
  { clave: "ABIERTO", etiqueta: "Sin cerrar" },
  { clave: "CERRADO", etiqueta: "Cerrados" },
  { clave: "REVISADO", etiqueta: "Revisados" }
];

function Renglon({ lote, hoy, verSaldo, puedeCerrar, onOpen, onEditar, onCerrar }) {
  const abierto = lote.estado === "ABIERTO";
  const atrasado = abierto && String(lote.fecha).slice(0, 10) < hoy;
  const asignadas = Number(lote.total_asignadas) || 0;
  const efectividad = Number(lote.efectividad) || 0;
  return (
    <li className={`ant-lote${atrasado ? " is-atrasado" : ""}`} onClick={() => onOpen(lote)}>
      <button type="button" className="ant-lote-quien" onClick={(event) => { event.stopPropagation(); onOpen(lote); }}>
        <strong>{lote.responsable_nombre || "Sin responsable"}</strong>
        <small>Lote #{lote.id}</small>
      </button>
      <div className="ant-lote-donde">
        <strong>{lote.barrio_nombre || "Sin barrio"}</strong>
        <small>{tipoDocumentoLabel(lote.tipo_documento)}</small>
      </div>
      <div className="ant-lote-resultado">
        <span className="ant-lote-cifras">
          <strong>{abierto ? `${formatNumber(asignadas)} asignadas` : `${formatNumber(lote.total_entregadas)} de ${formatNumber(asignadas)}`}</strong>
          <span>{abierto ? "sin confirmar" : formatPercent(efectividad)}</span>
        </span>
        <span className={`ant-barra${abierto ? " is-ruta" : ""}`} aria-hidden="true">
          {abierto ? null : <i style={{ "--k": Math.min(efectividad, 100) / 100 }} />}
        </span>
        <small>
          {abierto
            ? `${formatNumber(lote.total_detalle)} no entregadas anotadas`
            : <><span className={Number(lote.total_sobrantes) ? "is-ocre" : undefined}>{formatNumber(lote.total_sobrantes)} no entregadas</span> · {formatNumber(lote.pendientes)} pendientes</>}
        </small>
      </div>
      {verSaldo ? (
        <div className="ant-lote-saldo">
          {lote.saldo_sobrantes?.cuentas
            ? <><strong>{formatLempiras(lote.saldo_sobrantes.total)}</strong><small className={lote.saldo_sobrantes.mora > 0 ? "is-ocre" : undefined}>Mora {formatLempiras(lote.saldo_sobrantes.mora)}</small></>
            : <small>Sin saldo</small>}
        </div>
      ) : null}
      <div className="ant-lote-estado">
        <span className={`cl-status ${atrasado ? "is-overdue" : estadoClass(lote.estado)}`}>{atrasado ? "Cierre atrasado" : estadoLoteLabel(lote.estado)}</span>
      </div>
      <div className="ant-lote-accion">
        {onEditar && <button type="button" className="cl-secondary ent-editar-directo" title="Editar lote"
          aria-label={`Editar lote #${lote.id}`} onClick={event => { event.stopPropagation(); onEditar(lote); }}>
          <Icon name="edit" />
        </button>}
        {abierto && puedeCerrar
          ? <button className="cl-secondary" type="button" onClick={(event) => { event.stopPropagation(); onCerrar(lote); }}>Cerrar lote<Icon name="arrowRight" /></button>
          : !onEditar && <Icon name="chevronRight" />}
      </div>
    </li>
  );
}

export default function LotesAnteriores({ model, config, personal, permissions, acciones = null, onOpen, onEditar, onCerrar }) {
  const { items, loading, error, filters, setFilters, clearFilters, page, setPage, total, limit, total_pages: totalPages, resumen, por_dia: porDia } = model;
  const [masFiltros, setMasFiltros] = useState(Boolean(filters.responsable_id || filters.barrio_codigo || filters.tipo_documento));
  const hoy = config.jornada?.fecha || toLocalIsoDate();
  const ayer = addDaysIso(hoy, -1);
  const anio = Number(hoy.slice(0, 4));
  const verSaldo = Boolean(permissions.can_view_saldo);
  // Hasta que llega la primera respuesta hay esqueletos, nunca el estado vacío.
  const primeraCarga = !resumen && !error;

  // En Anteriores el tope siempre es ayer: hoy es la otra pestaña.
  const rangos = [
    { clave: "ayer", etiqueta: "Ayer", desde: ayer, hasta: ayer },
    { clave: "7", etiqueta: "7 días", desde: addDaysIso(hoy, -7), hasta: ayer },
    { clave: "30", etiqueta: "30 días", desde: addDaysIso(hoy, -30), hasta: ayer },
    ...(config.ciclo?.fecha_inicio && config.ciclo.fecha_inicio <= ayer ? [{ clave: "ciclo", etiqueta: "Ciclo actual", desde: config.ciclo.fecha_inicio, hasta: ayer }] : []),
    { clave: "todo", etiqueta: "Todo", desde: "", hasta: ayer }
  ];
  const rangoActivo = rangos.find((r) => r.desde === filters.fecha_desde && r.hasta === filters.fecha_hasta)?.clave || "";
  const elegirRango = (rango) => setFilters({ fecha_desde: rango.desde, fecha_hasta: rango.hasta, dia_desde: "", dia_hasta: "" });

  const serie = useMemo(() => serieDeDias(porDia || [], { desde: filters.fecha_desde, hasta: filters.fecha_hasta }), [porDia, filters.fecha_desde, filters.fecha_hasta]);
  const porFecha = useMemo(() => new Map((porDia || []).map((dia) => [dia.fecha, dia])), [porDia]);
  const grupos = useMemo(() => agruparPorDia(items), [items]);

  const dia = filters.dia_desde ? { desde: filters.dia_desde, hasta: filters.dia_hasta || filters.dia_desde } : null;
  const elegirColumna = (columna) => setFilters(columna ? { dia_desde: columna.desde, dia_hasta: columna.hasta } : { dia_desde: "", dia_hasta: "" });
  // Ir a un día que quede fuera del rango abre "Todo" para que la gráfica lo incluya.
  const irADia = (valor) => {
    if (!valor) { setFilters({ dia_desde: "", dia_hasta: "" }); return; }
    const fuera = (filters.fecha_desde && valor < filters.fecha_desde) || (filters.fecha_hasta && valor > filters.fecha_hasta);
    setFilters({ ...(fuera ? { fecha_desde: "", fecha_hasta: ayer } : {}), dia_desde: valor, dia_hasta: valor });
  };

  const extras = [filters.responsable_id, filters.barrio_codigo, filters.tipo_documento].filter(Boolean).length;
  const hayFiltros = Boolean(extras || filters.q || filters.estado || dia || rangoActivo !== "30");
  const entregadas = resumen ? Number(resumen.entregadas) || 0 : null;
  const sobrantes = resumen ? Number(resumen.sobrantes) || 0 : null;
  const efectividad = resumen ? efectividadDe({ entregadas, sobrantes }) : null;
  const abiertos = resumen ? Number(resumen.abiertos) || 0 : null;
  const desdeN = total ? (page - 1) * (limit || 25) + 1 : 0;
  const hastaN = Math.min(page * (limit || 25), total || 0);

  return (
    <section className={`ant${loading ? " is-cargando" : ""}`} aria-busy={loading}>
      <span className="ant-progreso" aria-hidden="true" />
      <header className="ant-cab">
        <div>
          <h2>Lotes anteriores</h2>
          <p aria-live="polite">
            {dia ? seleccionEnPalabras(dia.desde, dia.hasta, anio) : rangoEnPalabras(filters.fecha_desde, filters.fecha_hasta)}
            {resumen ? ` · ${formatNumber(total)} ${total === 1 ? "lote" : "lotes"} · ${formatNumber(resumen.responsables)} ${Number(resumen.responsables) === 1 ? "técnico" : "técnicos"}` : ""}
          </p>
        </div>
        {acciones ? <div className="ant-cab-acciones">{acciones}</div> : null}
      </header>

      <div className="ant-rango">
        <Segmentado etiqueta="Rango de fechas" opciones={rangos} activa={rangoActivo} onElegir={elegirRango} />
        <label className="ant-ir-dia">
          <Icon name="calendar" />
          <span className="sr-only">Ir a un día</span>
          <input type="date" max={ayer} value={dia && dia.desde === dia.hasta ? dia.desde : ""} onChange={(event) => irADia(event.target.value)} aria-label="Ir a un día" />
        </label>
      </div>

      <dl className="ant-cifras" aria-label={dia ? "Totales del día elegido" : "Totales del rango"}>
        <Cifra etiqueta="Entregadas" valor={entregadas} detalle={resumen ? `de ${formatNumber((entregadas || 0) + (sobrantes || 0))} en lotes cerrados` : null} />
        <Cifra etiqueta="No entregadas" valor={sobrantes} tono={sobrantes ? "is-ocre" : ""} />
        <Cifra etiqueta="Efectividad" valor={efectividad} formato={formatPercent} />
        <Cifra etiqueta="Sin cerrar" valor={abiertos} tono={abiertos ? "is-alerta" : ""} detalle={abiertos ? <button type="button" className="ant-enlace" onClick={() => setFilters({ estado: "ABIERTO" })}>Ver cuáles</button> : null} />
      </dl>

      {porDia?.length ? <GraficaDias serie={serie} seleccion={dia} anio={anio} onElegir={elegirColumna} /> : primeraCarga ? <div className="ant-grafica is-esqueleto" aria-hidden="true" /> : null}

      <div className="ant-herramientas">
        <label className="ant-buscar">
          <Icon name="search" />
          <span className="sr-only">Buscar lote</span>
          <input type="search" value={filters.q} onChange={(event) => setFilters({ q: event.target.value })} placeholder="Buscar técnico o barrio" />
        </label>
        <Segmentado etiqueta="Estado del lote" className="is-chico" opciones={ESTADOS.filter((e) => !e.clave || config.estados_lote.includes(e.clave))} activa={filters.estado} onElegir={(opcion) => setFilters({ estado: opcion.clave })} />
        <button type="button" className={`ant-mas${masFiltros ? " is-abierto" : ""}`} aria-expanded={masFiltros} aria-controls="ant-mas-filtros" onClick={() => setMasFiltros(!masFiltros)}>
          <Icon name="filter" />Más filtros{extras ? <b>{extras}</b> : null}<Icon name="chevronDown" />
        </button>
        {hayFiltros ? <button type="button" className="ant-limpiar" onClick={clearFilters}>Limpiar</button> : null}
      </div>
      <div className={`ant-plegable${masFiltros ? " is-abierto" : ""}`} id="ant-mas-filtros" inert={masFiltros ? undefined : ""}>
        <div>
          <div className="ant-mas-campos">
            <label className="cl-field">Técnico<select value={filters.responsable_id} onChange={(event) => setFilters({ responsable_id: event.target.value })}><option value="">Todos</option>{personal.map((item) => <option key={item.id} value={item.id}>{item.nombre_completo}</option>)}</select></label>
            <label className="cl-field">Barrio<select value={filters.barrio_codigo} onChange={(event) => setFilters({ barrio_codigo: event.target.value })}><option value="">Todos</option>{config.barrios.map((item) => <option key={item.codigo} value={item.codigo}>{item.barrio}</option>)}</select></label>
            <label className="cl-field">Documento<select value={filters.tipo_documento} onChange={(event) => setFilters({ tipo_documento: event.target.value })}><option value="">Todos</option>{config.tipos_documento.map((tipo) => <option key={tipo} value={tipo}>{tipoDocumentoLabel(tipo)}</option>)}</select></label>
          </div>
        </div>
      </div>

      {dia ? (
        <p className="ant-chip-dia">
          <span>Solo {seleccionEnPalabras(dia.desde, dia.hasta, anio)}</span>
          <button type="button" onClick={() => elegirColumna(null)} aria-label="Quitar el día y ver todo el rango"><Icon name="close" /></button>
        </p>
      ) : null}

      {error ? (
        <p className="ant-error" role="alert">
          {items.length ? "No se pudo actualizar; se ve lo último que llegó." : `No se pudieron cargar los lotes: ${error}`}
          <button type="button" onClick={model.reload}>Reintentar</button>
        </p>
      ) : null}

      <div className="ant-lista">
        {primeraCarga ? (
          <ul className="ant-esqueleto" aria-label="Cargando lotes">{[0, 1, 2, 3, 4].map((n) => <li key={n}><i /><i /><i /></li>)}</ul>
        ) : null}
        {grupos.map((grupo) => {
          const delDia = porFecha.get(grupo.fecha);
          // La serie cubre el día completo aunque esté repartido en dos páginas.
          const cuenta = delDia || grupo;
          const efectividadDia = cuenta === grupo ? grupo.efectividad : efectividadDe(cuenta);
          return (
            <section className="ant-dia" key={`${page}-${grupo.fecha}`}>
              <h3>
                <span>{diaEnPalabras(grupo.fecha, anio)}</span>
                <small>
                  {formatNumber(cuenta.lotes)} {Number(cuenta.lotes) === 1 ? "lote" : "lotes"}
                  {Number(cuenta.entregadas) + Number(cuenta.sobrantes) ? ` · ${formatNumber(cuenta.entregadas)} entregadas` : ""}
                  {efectividadDia != null ? <> · <b>{formatPercent(efectividadDia)}</b></> : null}
                </small>
              </h3>
              <ul>
                {grupo.items.map((lote) => (
                  <Renglon key={lote.id} lote={lote} hoy={hoy} verSaldo={verSaldo} puedeCerrar={permissions.can_close_own_lote} onOpen={onOpen}
                    onEditar={permissions.can_edit_lote && (lote.estado === "ABIERTO" || permissions.can_force_close) ? onEditar : null}
                    onCerrar={onCerrar} />
                ))}
              </ul>
            </section>
          );
        })}
        {!items.length && resumen && !loading && !error ? (
          <div className="ant-vacio">
            <strong>{dia ? "Ese día no tiene lotes con estos filtros." : "No hay lotes anteriores con estos filtros."}</strong>
            {hayFiltros ? <button type="button" className="cl-secondary" onClick={clearFilters}>Quitar filtros</button> : null}
          </div>
        ) : null}
      </div>

      {totalPages > 1 ? (
        <nav className="ant-paginas" aria-label="Páginas de lotes">
          <span>{formatNumber(desdeN)}–{formatNumber(hastaN)} de {formatNumber(total)}</span>
          <div>
            <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
            <span>Página {page} de {totalPages}</span>
            <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
          </div>
        </nav>
      ) : null}
    </section>
  );
}
