import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowUpRight, RefreshCw } from "lucide-react";
import AvanceMes from "../entregas/components/AvanceMes";
import LoteDetalle from "../entregas/components/LoteDetalle";
import NoEntregadaDetalle from "../entregas/components/NoEntregadaDetalle";
import { createEntregasApi } from "../entregas/services/entregasApi.js";
import { formatCount, formatDate, formatNumber } from "../entregas/utils/entregasFormatters.js";
import { sinPlanParaManana } from "../entregas/utils/resumenEntregas.js";

export default function ManagerEntregas({ apiFetch, notify, navigate }) {
  const api = useMemo(() => createEntregasApi(apiFetch), [apiFetch]);
  const [estado, setEstado] = useState({ cargando: true });
  const [lote, setLote] = useState(null);
  const [documento, setDocumento] = useState(null);
  const [abriendo, setAbriendo] = useState(null);
  const peticion = useRef(0);
  const cargar = useCallback(async () => {
    const id = ++peticion.current;
    setEstado((actual) => ({ ...actual, cargando: true, error: "" }));
    try {
      const [mes, config, pendientes] = await Promise.all([
        api.avanceMes(), api.config(), api.noEntregadas({ estado: "PENDIENTE", limit: 1 })
      ]);
      if (id === peticion.current) setEstado({ mes, config, pendientes: pendientes.total, hora: new Date() });
    } catch (error) {
      if (id === peticion.current) setEstado((actual) => ({ ...actual, error: error.message, cargando: false }));
    }
  }, [api]);
  useEffect(() => {
    cargar();
    const timer = setInterval(() => {
      if (document.visibilityState === "visible") cargar();
    }, 60000);
    return () => { peticion.current++; clearInterval(timer); };
  }, [cargar]);

  const abrir = async ({ id }) => {
    if (abriendo) return;
    setAbriendo(id);
    try { setLote(await api.lote(id)); }
    catch (error) { notify(error.message); }
    finally { setAbriendo(null); }
  };

  const { mes, config, hora, error, cargando } = estado;
  const sinPlan = sinPlanParaManana(mes);
  const permisos = { can_send_aviso: config?.permissions?.can_send_aviso };
  return <section className="ent-module mg-entregas">
    <header>
      <div>
        <h2>Supervisión del reparto</h2>
        <small>{mes && `${formatDate(mes.desde)} – ${formatDate(mes.hasta)} · `}
          {cargando ? "Actualizando…" : hora && `Última consulta ${hora.toLocaleTimeString("es-HN", { hour: "numeric", minute: "2-digit" })}`}
        </small>
      </div>
      <button type="button" className="cl-quiet" disabled={cargando} onClick={cargar}><RefreshCw size={15} />Actualizar</button>
      <button type="button" className="cl-secondary" onClick={() => navigate("entregas")}>Control de entregas <ArrowUpRight size={16} /></button>
    </header>
    {error && <p className="manager-error" role="alert">{error} {mes && "Se muestran los últimos datos disponibles."}</p>}
    {mes && <>
      <dl className="mg-entregas-cifras">
        <div><dt>Entregados hoy</dt><dd>{formatNumber(mes.hoy.entregadas)}</dd><small>de {formatCount(mes.hoy.asignadas, "documento asignado", "documentos asignados")}</small></div>
        <div><dt>Lotes abiertos hoy</dt><dd>{formatNumber(mes.hoy.abiertos)}</dd><small>de {formatCount(mes.hoy.lotes, "lote registrado", "lotes registrados")}</small></div>
        <div><dt>Documentos pendientes</dt><dd>{formatNumber(estado.pendientes)}</dd><small>de todas las jornadas</small></div>
        <div><dt>Técnicos sin plan</dt><dd>{sinPlan.length}</dd><small>para el {formatDate(mes.proxima_jornada)}</small></div>
      </dl>
      {sinPlan.length > 0 && <p className="mg-entregas-plan"><strong>Falta programar</strong> · {sinPlan.map((item) => item.nombre).join(", ")}</p>}
      {abriendo && <p role="status">Abriendo lote #{abriendo}…</p>}
      {mes.total ? <div className="ent-card ent-resumen-avance">
        <AvanceMes mes={mes} api={api} onAbrirLote={abrir} onDocumento={setDocumento} />
      </div> : <p>Aún no hay barrios asignados en este ciclo.</p>}
      {lote && <LoteDetalle lote={lote} api={api} permissions={permisos} motivos={config.motivos} plantillas={config.plantillas_aviso}
        notify={notify} onClose={() => setLote(null)} />}
      {documento && <NoEntregadaDetalle id={documento} api={api} config={config} permissions={permisos} personal={[]}
        notify={notify} onClose={() => setDocumento(null)} onChanged={cargar} />}
    </>}
  </section>;
}
