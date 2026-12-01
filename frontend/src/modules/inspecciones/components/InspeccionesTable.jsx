import { useMemo, useState } from "react";
import { Icon } from "../../../components/Icon";
import { ESTADO_ICONS, estadoClass, estadoLabel, formatShortDate, titleCase } from "../utils/inspeccionesFormatters";
import { PAGE_SIZES } from "../hooks/useInspecciones";
import PrintBadge from "./PrintBadge";
import InspeccionesLotePrint from "./InspeccionesLotePrint";

const VISTAS = [
  { estado: "", label: "Todas", conteo: "TODAS" },
  { estado: "ASIGNADA", label: "Asignadas" },
  { estado: "EN_PROCESO", label: "En proceso" },
  { estado: "SEGUIMIENTO", label: "Seguimiento" },
  { estado: "FINALIZADA", label: "Finalizadas" }
];

const VACIO = {
  "": "Sin inspecciones para los filtros actuales.",
  ASIGNADA: "No hay inspecciones asignadas con estos filtros.",
  EN_PROCESO: "Nada en proceso con estos filtros.",
  SEGUIMIENTO: "Sin seguimientos pendientes con estos filtros.",
  FINALIZADA: "Ninguna inspección finalizada con estos filtros."
};

const diasDesde = (value) => {
  const time = value ? new Date(value).getTime() : NaN;
  return Number.isNaN(time) ? null : Math.max(0, Math.floor((Date.now() - time) / 86400000));
};
const haceLabel = (dias) => (dias == null ? "" : dias === 0 ? "hoy" : dias === 1 ? "ayer" : `hace ${dias} días`);

// Cerrada sin hallazgos: lo más probable es que el técnico la dejó a medias.
const cerradaSinHallazgos = (item) => item.estado === "FINALIZADA" && !String(item.informacion_encontrada || "").trim();

function Fila({ item, selected, onToggle, onOpen, canSelect }) {
  const finalizada = item.estado === "FINALIZADA";
  const fecha = finalizada ? item.fecha_finalizacion || item.fecha_asignacion : item.fecha_asignacion;
  const dias = diasDesde(fecha);
  const general = item.inspeccion_general || !item.abonado_nombre_snapshot;
  return (
    <tr className={`${selected ? "is-selected" : ""} ${estadoClass(item.estado)}`} onClick={() => onOpen(item)}>
      {canSelect ? (
        <td className="ins-col-check" onClick={(event) => event.stopPropagation()}>
          <input type="checkbox" checked={selected} onChange={() => onToggle(item)} aria-label={`Seleccionar ${item.numero_inspeccion}`} />
        </td>
      ) : null}
      <td className="ins-col-ins">
        <button type="button" className="ins-list-open" onClick={(event) => { event.stopPropagation(); onOpen(item); }}>
          <strong>{item.numero_inspeccion}</strong>
        </button>
        <span className="ins-list-sub">{item.motivo}</span>
      </td>
      <td className="ins-col-clave">
        <strong className="ins-mono">{item.clave_catastral}</strong>
        <span className="ins-list-sub" title={item.abonado_nombre_snapshot || ""}>
          {general ? "Inspección general" : titleCase(item.abonado_nombre_snapshot)}
          {!general && item.abonado_numero ? <em> · {item.abonado_numero}</em> : null}
        </span>
      </td>
      <td className="ins-col-barrio">{item.barrio_snapshot ? titleCase(item.barrio_snapshot) : "—"}</td>
      <td className="ins-col-tec">{item.tecnico_responsable_nombre ? titleCase(item.tecnico_responsable_nombre) : "—"}</td>
      <td className="ins-col-estado">
        <span className={`ins-badge is-sm ${estadoClass(item.estado)}`}><Icon name={ESTADO_ICONS[item.estado]} />{estadoLabel(item.estado)}</span>
        {cerradaSinHallazgos(item) ? <span className="ins-list-flag" title="Se finalizó sin registrar hallazgos">Sin hallazgos</span> : null}
      </td>
      <td className="ins-col-fecha">
        <span>{formatShortDate(fecha)}</span>
        <span className="ins-list-sub">{finalizada ? `Cerrada ${haceLabel(dias)}` : `Asignada ${haceLabel(dias)}`}</span>
      </td>
      <td className="ins-col-print">
        <div className="ins-print-badges is-compact">
          <PrintBadge etiqueta="Orden" estado={item.print_status?.ORDEN} />
          <PrintBadge etiqueta="Reporte" estado={item.print_status?.REPORTE} />
        </div>
      </td>
      <td className="ins-col-go" aria-hidden="true"><Icon name="chevronRight" /></td>
    </tr>
  );
}

export default function InspeccionesTable({ model, api, notify, tecnicos = [], isAdmin, canPrint = true, onOpen }) {
  const { items, total, page, total_pages: totalPages, loading, error, filters, setFilters, clearFilters, activeFilterCount, setPage, limit, setLimit, conteos, reload } = model;
  // La selección se conserva al cambiar de página o de filtro, para armar un lote de varias páginas.
  const [seleccion, setSeleccion] = useState(() => new Map());
  const [lote, setLote] = useState(null);

  const toggle = (item) => setSeleccion((current) => {
    const next = new Map(current);
    if (next.has(item.id)) next.delete(item.id);
    else next.set(item.id, item);
    return next;
  });
  const todasEnPagina = items.length > 0 && items.every((item) => seleccion.has(item.id));
  const algunaEnPagina = items.some((item) => seleccion.has(item.id));
  const togglePagina = () => setSeleccion((current) => {
    const next = new Map(current);
    if (todasEnPagina) items.forEach((item) => next.delete(item.id));
    else items.forEach((item) => next.set(item.id, item));
    return next;
  });
  const seleccionadas = useMemo(() => [...seleccion.values()], [seleccion]);
  const columnas = canPrint ? 9 : 8;
  const desde = items.length ? (page - 1) * limit + 1 : 0;
  const hasta = (page - 1) * limit + items.length;

  return (
    <section className="ins-list" aria-label="Listado de inspecciones">
      <div className="ins-list-views" role="tablist" aria-label="Estado">
        {VISTAS.map((vista) => {
          const activa = filters.estado === vista.estado;
          const cuenta = conteos?.[vista.conteo || vista.estado];
          return (
            <button
              key={vista.estado || "todas"}
              type="button"
              role="tab"
              aria-selected={activa}
              className={`ins-list-view ${vista.estado ? estadoClass(vista.estado) : ""} ${activa ? "is-active" : ""}`}
              onClick={() => setFilters({ estado: vista.estado })}
            >
              {vista.estado ? <i aria-hidden="true" /> : null}
              {vista.label}
              <span className="ins-list-count">{cuenta ?? "·"}</span>
            </button>
          );
        })}
      </div>

      <div className="ins-list-filters">
        <label className="ins-list-search">
          <Icon name="search" />
          <input placeholder="Buscar por número, clave o abonado" aria-label="Buscar" value={filters.q} onChange={(event) => setFilters({ q: event.target.value })} />
        </label>
        {isAdmin ? (
          <select aria-label="Técnico" value={filters.tecnico_id} onChange={(event) => setFilters({ tecnico_id: event.target.value })}>
            <option value="">Todos los técnicos</option>
            {tecnicos.map((tecnico) => <option key={tecnico.id} value={tecnico.id}>{titleCase(tecnico.full_name)}</option>)}
          </select>
        ) : null}
        <input className="ins-list-barrio" placeholder="Barrio o colonia" aria-label="Barrio o colonia" value={filters.barrio} onChange={(event) => setFilters({ barrio: event.target.value })} />
        <div className="ins-list-range" role="group" aria-label="Fecha de asignación">
          <input type="date" aria-label="Asignada desde" value={filters.fecha_desde} onChange={(event) => setFilters({ fecha_desde: event.target.value })} />
          <span aria-hidden="true">–</span>
          <input type="date" aria-label="Asignada hasta" value={filters.fecha_hasta} onChange={(event) => setFilters({ fecha_hasta: event.target.value })} />
        </div>
        {activeFilterCount ? (
          <button type="button" className="ins-list-clear" onClick={clearFilters}><Icon name="close" />Limpiar ({activeFilterCount})</button>
        ) : null}
      </div>

      {seleccion.size ? (
        <div className="ins-list-bulk" role="region" aria-label="Inspecciones seleccionadas">
          <strong>{seleccion.size} {seleccion.size === 1 ? "seleccionada" : "seleccionadas"}</strong>
          <div>
            <button type="button" className="ins-primary is-sm" onClick={() => setLote("orden")}><Icon name="print" />Imprimir órdenes</button>
            <button type="button" className="ins-bulk-btn" onClick={() => setLote("reporte")}><Icon name="print" />Imprimir reportes</button>
            <button type="button" className="ins-link" onClick={() => setSeleccion(new Map())}>Quitar selección</button>
          </div>
        </div>
      ) : null}

      {error ? <p className="cl-alert">{error}</p> : null}

      <div className={`ins-list-wrap ${loading && items.length ? "is-refreshing" : ""}`}>
        <table className="ins-list-table">
          <thead>
            <tr>
              {canPrint ? (
                <th className="ins-col-check">
                  <input
                    type="checkbox"
                    checked={todasEnPagina}
                    ref={(node) => { if (node) node.indeterminate = algunaEnPagina && !todasEnPagina; }}
                    onChange={togglePagina}
                    disabled={!items.length}
                    aria-label="Seleccionar todas las de esta página"
                  />
                </th>
              ) : null}
              <th className="ins-col-ins">Inspección</th>
              <th className="ins-col-clave">Clave · abonado</th>
              <th className="ins-col-barrio">Barrio</th>
              <th className="ins-col-tec">Técnico</th>
              <th className="ins-col-estado">Estado</th>
              <th className="ins-col-fecha">{filters.estado === "FINALIZADA" ? "Finalizada" : "Fecha"}</th>
              <th className="ins-col-print">Impresión</th>
              <th className="ins-col-go"><span className="ins-sr">Abrir</span></th>
            </tr>
          </thead>
          <tbody>
            {loading && !items.length ? (
              Array.from({ length: 6 }, (_, index) => (
                <tr key={index} className="ins-list-skeleton" aria-hidden="true"><td colSpan={columnas}><span /><span /><span /></td></tr>
              ))
            ) : !items.length ? (
              <tr><td colSpan={columnas} className="ins-list-empty">{VACIO[filters.estado] || VACIO[""]}</td></tr>
            ) : (
              items.map((item) => (
                <Fila key={item.id} item={item} selected={seleccion.has(item.id)} onToggle={toggle} onOpen={onOpen} canSelect={canPrint} />
              ))
            )}
          </tbody>
        </table>
      </div>

      <footer className="ins-list-foot">
        <span>{total ? `${desde}–${hasta} de ${total}` : "0 inspecciones"}</span>
        <label className="ins-list-size">
          Por página
          <select value={limit} onChange={(event) => setLimit(Number(event.target.value))}>
            {PAGE_SIZES.map((size) => <option key={size} value={size}>{size}</option>)}
          </select>
        </label>
        <div className="ins-list-pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
          <span>{page} / {totalPages}</span>
          <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
        </div>
      </footer>

      {lote ? (
        <InspeccionesLotePrint
          api={api}
          notify={notify}
          seleccion={seleccionadas}
          tipoInicial={lote}
          onClose={() => setLote(null)}
          onPrinted={() => { setLote(null); setSeleccion(new Map()); reload(); }}
        />
      ) : null}
    </section>
  );
}
