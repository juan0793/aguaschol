import { useCallback, useEffect, useState } from "react";
import { Pencil, RefreshCw } from "lucide-react";
import "../styles/cuadre.css";
import { CON_DIFERENCIA, ESTADOS_CUADRE, FILTROS, cuantosEn, diaCorto, filtrarTecnicos, origenFacturas, rangoCiclo, signoDiferencia, textoDiferencia } from "../utils/cuadre";
import { formatNumber } from "../utils/entregasFormatters";
import { totalDesdeCuadre } from "../utils/totalBarrio";
import TotalBarrioDialog from "./TotalBarrioDialog";

// Cuadre de facturas por técnico: nadie anota nada. Cada barrio trae sus facturas del
// padrón (menos las que entrega otro departamento) y se comparan con lo que los técnicos
// registraron en sus lotes de facturas del ciclo vigente.

function Estado({ estado }) {
  const datos = ESTADOS_CUADRE[estado] || { etiqueta: "Sin datos", tono: "gris" };
  return <span className={`cq-estado is-${datos.tono}`}>{datos.etiqueta}</span>;
}

function Barrio({ barrio, onAbrirLote, onCorregir }) {
  const tono = ESTADOS_CUADRE[barrio.estado]?.tono || "gris";
  const detalle = textoDiferencia(barrio);
  return (
    <li className={`cq-barrio is-${tono}`}>
      <div className="cq-b-nombre">
        <strong>{barrio.nombre}</strong>
        <small>{/^\d/.test(barrio.codigo) ? `Código ${barrio.codigo}` : "Sin código"}{barrio.dias > 1 ? ` · ${barrio.dias} días` : ""}</small>
      </div>
      <dl className="cq-b-cifras">
        <div title={origenFacturas(barrio)}><dt>Facturas</dt><dd>
          {onCorregir ? (
            <button type="button" className="cq-total" aria-haspopup="dialog" onClick={() => onCorregir(barrio)} aria-label={`${formatNumber(barrio.facturas)} facturas en ${barrio.nombre}. Corregir el total`}>
              {formatNumber(barrio.facturas)}<Pencil size={13} aria-hidden="true" />
            </button>
          ) : formatNumber(barrio.facturas)}
          {barrio.corregido ? <small className="cq-corregido">corregido</small>
            : barrio.excluidas ? <sup aria-label={`${barrio.excluidas} en Exclusiones`}>−{barrio.excluidas}</sup> : null}
        </dd></div>
        <div><dt>Registraron</dt><dd>{barrio.lotes.length ? formatNumber(barrio.registradas) : "—"}</dd></div>
        <div className={`cq-b-dif is-${tono}`}><dt>Diferencia</dt><dd>{barrio.estado === "EN_RUTA" ? "—" : signoDiferencia(barrio.diferencia)}</dd></div>
      </dl>
      <div className="cq-b-lotes">
        {barrio.lotes.length ? barrio.lotes.map((lote) => (
          <button key={lote.id} type="button" className="cq-lote" onClick={() => onAbrirLote?.(lote.id)}
            title={`Lote #${lote.id} de ${lote.tecnico || "sin técnico"} · ${formatNumber(lote.asignadas)} facturas${lote.estado === "ABIERTO" ? " · abierto" : ""}`}>
            <span>#{lote.id}</span> {diaCorto(lote.fecha)} · {formatNumber(lote.asignadas)}
            {lote.estado === "ABIERTO" ? <em> abierto</em> : null}
          </button>
        )) : <small>Sin lote</small>}
        {barrio.lotes.some((lote) => lote.responsable_id && lote.responsable_id !== barrio.responsable_id)
          ? <small className="cq-otro">Lo trabajó {[...new Set(barrio.lotes.filter((lote) => lote.responsable_id !== barrio.responsable_id).map((lote) => lote.tecnico))].join(", ")}</small>
          : null}
      </div>
      <div className="cq-b-estado">
        <Estado estado={barrio.estado} />
        {detalle ? <small>{detalle}</small> : null}
      </div>
    </li>
  );
}

function Tecnico({ tecnico, onAbrirLote, onCorregir }) {
  const conDiferencia = cuantosEn(tecnico.estados, CON_DIFERENCIA);
  return (
    <section className="cq-tecnico" aria-labelledby={`cq-t-${tecnico.responsable_id || "sin"}`}>
      <header>
        <h3 id={`cq-t-${tecnico.responsable_id || "sin"}`}>{tecnico.tecnico}</h3>
        <p>
          Registró <strong>{formatNumber(tecnico.registradas)}</strong> de {formatNumber(tecnico.facturas_trabajadas)} facturas en los barrios que trabajó
          {tecnico.estados?.PENDIENTE ? ` · ${tecnico.estados.PENDIENTE} ${tecnico.estados.PENDIENTE === 1 ? "barrio pendiente" : "barrios pendientes"}` : ""}
        </p>
        {conDiferencia ? <span className="cq-estado is-rojo">{conDiferencia} con diferencia</span> : null}
      </header>
      <ul>{tecnico.barrios.map((barrio) => <Barrio key={barrio.codigo} barrio={barrio} onAbrirLote={onAbrirLote} onCorregir={onCorregir} />)}</ul>
    </section>
  );
}

export default function CuadreTecnicos({ api, onAbrirLote, notify, puedeCorregir = false }) {
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [filtro, setFiltro] = useState("trabajados");
  const [corrigiendo, setCorrigiendo] = useState(null);

  const cargar = useCallback(async () => {
    setCargando(true);
    setError("");
    try {
      setDatos(await api.cuadre());
    } catch (fallo) {
      setError(fallo.message || "No se pudo cargar el cuadre.");
    } finally {
      setCargando(false);
    }
  }, [api]);
  useEffect(() => { cargar(); }, [cargar]);

  const resumen = datos?.resumen;
  const estados = resumen?.estados || {};
  const visibles = filtrarTecnicos(datos?.tecnicos || [], filtro);
  const conteo = (item) => (item.estados ? cuantosEn(estados, item.estados) : resumen?.barrios || 0);

  return (
    <section className={`cq${cargando ? " is-cargando" : ""}`} aria-busy={cargando}>
      <header className="cq-cab">
        <div>
          <h2>Cuadre por técnico</h2>
          <p>
            {datos ? `Ciclo del ${rangoCiclo(datos.desde, datos.hasta)}. ` : ""}
            Las facturas de cada barrio salen del padrón (una por cuenta, sin las de Exclusiones) y se comparan con lo que registraron en los lotes.
            {puedeCorregir ? " Si un total está mal, por ejemplo por facturas repetidas, toca el número para corregirlo." : ""}
          </p>
        </div>
        <button type="button" className="cq-actualizar" onClick={cargar} disabled={cargando} aria-label="Actualizar el cuadre"><RefreshCw size={17} aria-hidden="true" /></button>
      </header>

      {resumen ? (
        <dl className="cq-cifras">
          <div><dt>Facturas por repartir</dt><dd>{formatNumber(resumen.facturas)}</dd><small>{resumen.barrios} barrios{resumen.excluidas ? ` · ${formatNumber(resumen.excluidas)} en Exclusiones` : ""}{resumen.corregidos ? ` · ${resumen.corregidos} ${resumen.corregidos === 1 ? "corregido" : "corregidos"}` : ""}</small></div>
          <div><dt>Registradas en lotes</dt><dd>{formatNumber(resumen.registradas)}</dd><small>facturas, en este ciclo</small></div>
          <div className={cuantosEn(estados, CON_DIFERENCIA) ? "is-rojo" : ""}><dt>Barrios con diferencia</dt><dd>{cuantosEn(estados, CON_DIFERENCIA)}</dd><small>{estados.CUADRA || 0} cuadran</small></div>
          <div><dt>Pendientes</dt><dd>{estados.PENDIENTE || 0}</dd><small>{estados.EN_RUTA ? `${estados.EN_RUTA} en ruta` : "sin lote todavía"}</small></div>
        </dl>
      ) : null}

      {resumen ? (
        <div className="cq-filtros" role="radiogroup" aria-label="Qué barrios ver">
          {FILTROS.map((item) => (
            <button key={item.clave} type="button" role="radio" aria-checked={filtro === item.clave} onClick={() => setFiltro(item.clave)}>
              {item.etiqueta} <span>{conteo(item)}</span>
            </button>
          ))}
        </div>
      ) : null}

      {error ? <p className="cq-fallo" role="alert">{error} <button type="button" className="cl-quiet" onClick={cargar}>Reintentar</button></p> : null}

      {datos ? (
        visibles.length
          ? <div className="cq-lista">{visibles.map((tecnico) => <Tecnico key={tecnico.responsable_id || "sin"} tecnico={tecnico} onAbrirLote={onAbrirLote} onCorregir={puedeCorregir ? setCorrigiendo : null} />)}</div>
          : <p className="cq-vacio">{filtro === "todo" ? "No hay barrios en el reparto ni lotes de facturas en este ciclo." : filtro === "trabajados" ? "Todavía no hay lotes de facturas en este ciclo." : "Ningún barrio en este grupo."}</p>
      ) : !error ? <p className="cq-vacio">Cargando el cuadre…</p> : null}

      {corrigiendo ? (
        <TotalBarrioDialog api={api} barrio={totalDesdeCuadre(corrigiendo)} notify={notify} onCerrar={() => setCorrigiendo(null)} onGuardado={cargar} />
      ) : null}

      <p className="cq-pie">Las notas de cobro no tienen un total en el padrón: se revisan en Hoy y en Anteriores.</p>
    </section>
  );
}
