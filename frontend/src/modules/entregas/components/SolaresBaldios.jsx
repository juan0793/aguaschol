import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/Icon";
import LatticeLoader from "../../../components/micro/LatticeLoader";
import SolaresPrint from "../print/SolaresPrint";
import { useImprimirHoja } from "../hooks/useImprimirHoja";
import { formatDate, formatLempiras, formatNumber } from "../utils/entregasFormatters";
import { indicePaginas, paginar } from "../utils/descartes";
import { llaveExclusion } from "../utils/cierreLoteUtils";
import { CERTEZAS, FUENTES, ORDENES, RANGOS, barrioDe, cuentaLinea, etiquetaSolar, filtrarSolares, ordenarSolares, sabemosDe, serviciosTexto, totalesSolares } from "../utils/solares";

// Solares baldíos (2026-12-03): lo que los técnicos dejaron sin entregar por ser solar
// (motivo o una observación que lo dice), los lotes marcados baldíos en campo y lo que
// agrega administración, cada uno con su saldo en el padrón y lo que se sabe de él.
// Administración agrega y descarta; Gerencia consulta.
const TIPOS = [
  { codigo: "CLAVE", etiqueta: "Claves catastrales", una: "clave", varias: "claves", ejemplo: "25-11-08-03\n18-21-04-01" },
  { codigo: "ABONADO", etiqueta: "Números de abonado", una: "abonado", varias: "abonados", ejemplo: "5838\n9417" }
];
const POR_PAGINA = 25;
const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
const FILTROS_VACIOS = { buscar: "", barrio: "", fuente: "", certeza: "", rango: "" };

// Barras de una estadística: tocar una fila filtra la lista (tocarla otra vez lo quita).
function Barras({ titulo, filas, activa, onElegir, monto = false }) {
  const mayor = Math.max(1, ...filas.map((fila) => fila.n));
  return <section className="ent-sol-stat" aria-label={titulo}>
    <h4>{titulo}</h4>
    <ul>
      {filas.map((fila) => <li key={fila.codigo}>
        <button type="button" aria-pressed={activa === fila.codigo} onClick={() => onElegir(activa === fila.codigo ? "" : fila.codigo)} disabled={!fila.n && activa !== fila.codigo}>
          <span className="ent-sol-stat-nombre">{fila.etiqueta}</span>
          <span className="ent-sol-stat-barra" aria-hidden="true"><i style={{ "--escala": fila.n / mayor }} /></span>
          <span className="ent-sol-stat-n">{formatNumber(fila.n)}</span>
          {monto ? <span className="ent-sol-stat-monto">{formatLempiras(fila.saldo)}</span> : null}
        </button>
      </li>)}
    </ul>
  </section>;
}

export default function SolaresBaldios({ api, config, notify, onOpenDocumento }) {
  const puedeEditar = Boolean(config.permissions.can_manage_exclusiones);
  const verSaldo = Boolean(config.permissions.can_view_saldo);
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [filtros, setFiltrosEstado] = useState(FILTROS_VACIOS);
  const [orden, setOrden] = useState(verSaldo ? "saldo" : "veces");
  const [pagina, setPagina] = useState(1);
  const [abierto, setAbierto] = useState(null);
  const [confirmando, setConfirmando] = useState(null);
  const [ocupado, setOcupado] = useState(null);
  const [formAbierto, setFormAbierto] = useState(false);
  const [tipo, setTipo] = useState("CLAVE");
  const [valores, setValores] = useState("");
  const [nota, setNota] = useState("");
  const [resultado, setResultado] = useState(null);
  const [generandoPdf, setGenerandoPdf] = useState(false);
  const [hoja, imprimir] = useImprimirHoja();

  const setFiltros = (cambio) => { setFiltrosEstado((actual) => ({ ...actual, ...cambio })); setPagina(1); };

  useEffect(() => {
    let vigente = true;
    api.solares()
      .then((respuesta) => { if (vigente) setDatos(respuesta); })
      .catch((problema) => { if (vigente) setError(problema.message); });
    return () => { vigente = false; };
  }, [api]);

  const lista = datos?.solares || [];
  const visibles = useMemo(() => ordenarSolares(filtrarSolares(lista, filtros), orden), [filtros, lista, orden]);
  const totales = useMemo(() => totalesSolares(visibles), [visibles]);
  const generales = useMemo(() => totalesSolares(lista), [lista]);
  const pag = paginar(visibles, pagina, POR_PAGINA);
  const barrios = useMemo(() => [...new Set(lista.map(barrioDe))].sort((a, b) => a.localeCompare(b, "es")), [lista]);

  const actual = TIPOS.find((item) => item.codigo === tipo) || TIPOS[0];
  const escritos = useMemo(() => new Set(valores.split(/[\n,;\t ]+/)
    .map((valor) => llaveExclusion(tipo, valor))
    .filter((llave) => (tipo === "CLAVE" ? llave.length >= 6 && /[1-9]/.test(llave) : llave))).size, [valores, tipo]);

  const agregar = async (event) => {
    event.preventDefault();
    if (!escritos || ocupado) return;
    setOcupado("agregar");
    setResultado(null);
    try {
      const respuesta = await api.agregarSolares({ tipo, valores, nota });
      setDatos(respuesta);
      setResultado(respuesta);
      if (respuesta.agregadas) { setValores(""); setNota(""); }
    } catch (problema) {
      setResultado({ error: problema.message });
    } finally {
      setOcupado(null);
    }
  };

  const descartar = async (solar) => {
    setOcupado(solar.llave);
    try {
      const objetivo = solar.clave ? { tipo: "CLAVE", valor: solar.clave } : { tipo: "ABONADO", valor: solar.abonado };
      setDatos(await api.descartarSolar(objetivo));
      notify?.(`${etiquetaSolar(solar)} ya no se cuenta como solar baldío.`);
    } catch (problema) {
      notify?.(problema.message || "No se pudo descartar.");
    } finally {
      setOcupado(null);
      setConfirmando(null);
    }
  };

  const quitar = async (id, mensaje) => {
    setOcupado(`id-${id}`);
    try {
      setDatos(await api.quitarSolar(id));
      notify?.(mensaje);
    } catch (problema) {
      notify?.(problema.message || "No se pudo quitar.");
    } finally {
      setOcupado(null);
    }
  };

  const filtrosEnPalabras = () => [
    filtros.buscar.trim() ? { rotulo: "Búsqueda", valor: filtros.buscar.trim() } : null,
    filtros.barrio ? { rotulo: "Barrio", valor: filtros.barrio } : null,
    filtros.fuente ? { rotulo: "Identificado por", valor: FUENTES.find((item) => item.codigo === filtros.fuente)?.etiqueta } : null,
    filtros.certeza ? { rotulo: "Certeza", valor: CERTEZAS.find((item) => item.codigo === filtros.certeza)?.etiqueta } : null,
    filtros.rango ? { rotulo: "Saldo", valor: RANGOS.find((item) => item.codigo === filtros.rango)?.etiqueta } : null
  ].filter(Boolean);
  const armarHoja = () => ({ verSaldo, lista: visibles, totales, filtros: filtrosEnPalabras(), orden: ORDENES.find((item) => item.codigo === orden)?.etiqueta, generadoEn: new Date().toISOString() });
  const descargarPdf = async () => {
    setGenerandoPdf(true);
    try {
      const { descargarSolaresPdf } = await import("../print/solaresPdf");
      await descargarSolaresPdf(armarHoja());
    } catch (problema) {
      notify?.(problema.message || "No se pudo generar el PDF.");
    } finally {
      setGenerandoPdf(false);
    }
  };

  const hayFiltros = Object.values(filtros).some(Boolean);
  const barriosStat = totales.por_barrio.slice(0, 8).map((fila) => ({ codigo: fila.barrio, etiqueta: fila.barrio, n: fila.n, saldo: fila.saldo }));
  if (filtros.barrio && !barriosStat.some((fila) => fila.codigo === filtros.barrio)) barriosStat.push({ codigo: filtros.barrio, etiqueta: filtros.barrio, n: 0, saldo: 0 });

  return <section className="cl-inbox ent-operational-inbox ent-solares">
    <div className="ent-sol-head">
      <div>
        <h2>Solares baldíos</h2>
        <p>Facturas que los técnicos no entregaron porque el predio es un solar, lotes marcados baldíos en campo y las claves que agrega administración, con su saldo en el padrón. Los técnicos lo anotan con el motivo <q>Solar baldío</q> al cerrar el lote.</p>
      </div>
      {lista.length ? <div className="ent-exc-salidas">
        <button type="button" className="cl-secondary" onClick={() => imprimir(armarHoja())} disabled={!visibles.length || Boolean(hoja)}><Icon name="print" />Imprimir</button>
        <button type="button" className="cl-secondary" onClick={descargarPdf} disabled={!visibles.length || generandoPdf}><Icon name="download" />{generandoPdf ? "Generando…" : "PDF"}</button>
      </div> : null}
    </div>

    {error ? <p className="cl-alert" role="alert">{error}</p> : null}
    {!datos && !error ? <p className="cl-empty"><LatticeLoader label="Buscando solares baldíos…" /></p> : null}

    {datos ? <>
      <dl className="ent-exc-cifras ent-sol-cifras">
        <div><dt>Solares</dt><dd>{formatNumber(totales.total)}</dd><dd className="ent-exc-desglose">{plural(totales.confirmados, "confirmado", "confirmados")} · {formatNumber(totales.por_revisar)} por revisar</dd></div>
        {verSaldo ? <div className="is-saldo"><dt>Saldo en el padrón</dt><dd>{formatLempiras(totales.saldo)}</dd><dd className="ent-exc-desglose">{formatLempiras(totales.capital)} capital + {formatLempiras(totales.mora)} mora</dd></div> : null}
        <div><dt>Con saldo</dt><dd>{formatNumber(totales.con_saldo)}</dd><dd className="ent-exc-desglose">{totales.total ? Math.round((totales.con_saldo / totales.total) * 100) : 0} % de la lista</dd></div>
        <div className={totales.con_agua ? "is-sobrante" : ""}><dt>Con agua activa</dt><dd>{formatNumber(totales.con_agua)}</dd><dd className="ent-exc-desglose">se factura un servicio sin casa</dd></div>
        <div><dt>Fuera del padrón</dt><dd>{formatNumber(totales.sin_padron)}</dd></div>
      </dl>

      {lista.length ? <div className="ent-sol-stats">
        <Barras titulo="Por barrio" filas={barriosStat} activa={filtros.barrio} onElegir={(barrio) => setFiltros({ barrio })} monto={verSaldo} />
        {verSaldo ? <Barras titulo="Por saldo" filas={totales.por_rango.map((rango) => ({ codigo: rango.codigo, etiqueta: rango.etiqueta, n: rango.n, saldo: rango.saldo }))} activa={filtros.rango} onElegir={(rango) => setFiltros({ rango })} monto /> : null}
        <Barras titulo="Cómo se identificó" filas={FUENTES.map((fuente) => ({ codigo: fuente.codigo, etiqueta: fuente.corta, n: totales.por_fuente[fuente.codigo] }))} activa={filtros.fuente} onElegir={(fuente) => setFiltros({ fuente })} />
      </div> : null}

      {puedeEditar ? <details className="ent-sol-agregar" open={formAbierto} onToggle={(event) => setFormAbierto(event.currentTarget.open)}>
        <summary><Icon name="plus" />Agregar solares baldíos</summary>
        <form className="ent-exc-form" onSubmit={agregar}>
          <div className="ent-exc-tipo" role="group" aria-label="Qué vas a agregar">
            {TIPOS.map((opcion) => <button key={opcion.codigo} type="button" aria-pressed={tipo === opcion.codigo} onClick={() => { setTipo(opcion.codigo); setResultado(null); }}>{opcion.etiqueta}</button>)}
          </div>
          <label className="cl-field">
            {actual.etiqueta}, una por línea
            <textarea rows={4} value={valores} onChange={(event) => setValores(event.target.value)} placeholder={actual.ejemplo} spellCheck={false} />
          </label>
          <label className="cl-field">
            De dónde sale (opcional)
            <input value={nota} maxLength={200} onChange={(event) => setNota(event.target.value)} placeholder="Ej.: Recorrido de Catastro, 30 de noviembre" />
          </label>
          <div className="ent-exc-enviar">
            <button type="submit" className="cl-primary" disabled={!escritos || Boolean(ocupado)}>
              <Icon name="plus" />{ocupado === "agregar" ? "Agregando…" : escritos ? `Agregar ${plural(escritos, actual.una, actual.varias)}` : "Agregar"}
            </button>
            {resultado ? <p className={`ent-exc-resultado${resultado.error ? " is-error" : ""}`} role="status">
              {resultado.error || [
                resultado.agregadas ? `${plural(resultado.agregadas, "agregado", "agregados")}.` : "No se agregó nada nuevo.",
                resultado.repetidas ? `${plural(resultado.repetidas, "ya estaba", "ya estaban")} en la lista.` : "",
                resultado.invalidos?.length ? `No se reconoció: ${resultado.invalidos.slice(0, 5).join(", ")}${resultado.invalidos.length > 5 ? "…" : ""}.` : ""
              ].filter(Boolean).join(" ")}
            </p> : null}
          </div>
        </form>
      </details> : null}

      {lista.length ? <div className="ent-exc-filtros ent-sol-filtros">
        <label className="ent-exc-buscar"><span className="sr-only">Buscar solares</span><input type="search" value={filtros.buscar} onChange={(event) => setFiltros({ buscar: event.target.value })} placeholder="Buscar clave, abonado, nombre o técnico" /></label>
        <label className="ent-exc-estado"><span className="sr-only">Barrio</span>
          <select value={filtros.barrio} onChange={(event) => setFiltros({ barrio: event.target.value })}>
            <option value="">Todos los barrios ({formatNumber(barrios.length)})</option>
            {barrios.map((barrio) => <option key={barrio} value={barrio}>{barrio}</option>)}
          </select>
        </label>
        <label className="ent-exc-estado"><span className="sr-only">Certeza</span>
          <select value={filtros.certeza} onChange={(event) => setFiltros({ certeza: event.target.value })}>
            <option value="">Confirmados y por revisar</option>
            {CERTEZAS.map((opcion) => <option key={opcion.codigo} value={opcion.codigo}>{opcion.etiqueta} ({formatNumber(generales[opcion.codigo === "confirmado" ? "confirmados" : "por_revisar"])})</option>)}
          </select>
        </label>
        <label className="ent-exc-estado"><span className="sr-only">Orden</span>
          <select value={orden} onChange={(event) => { setOrden(event.target.value); setPagina(1); }}>
            {ORDENES.filter((opcion) => verSaldo || opcion.codigo !== "saldo").map((opcion) => <option key={opcion.codigo} value={opcion.codigo}>{opcion.etiqueta}</option>)}
          </select>
        </label>
        {hayFiltros ? <button type="button" className="cl-quiet" onClick={() => setFiltros(FILTROS_VACIOS)}>Limpiar filtros</button> : null}
      </div> : null}

      {pag.items.length ? <table className={`ent-exc-tabla ent-sol-tabla${verSaldo ? " con-saldo" : ""}`}>
        <thead><tr><th>Solar</th>{verSaldo ? <th className="is-num">Saldo</th> : null}<th>Servicios en el padrón</th><th>Lo que sabemos</th>{puedeEditar ? <th><span className="sr-only">Acciones</span></th> : null}</tr></thead>
        <tbody>
          {pag.items.map((solar) => {
            const renglones = sabemosDe(solar);
            const expandido = abierto === solar.llave;
            return <tr key={solar.llave} className={solar.certeza === "por_revisar" ? "is-revisar" : ""}>
              <td className="ent-exc-cuenta">
                <span className="ent-exc-valor">{etiquetaSolar(solar)}</span>
                {solar.certeza === "por_revisar" ? <span className="ent-sol-revisar" title="Solo lo dice una observación del técnico">Por revisar</span> : null}
                <strong>{solar.nombre || (solar.cuentas.length ? "Sin nombre en el padrón" : "No está en el padrón")}</strong>
                <small>{cuentaLinea(solar)}</small>
              </td>
              {verSaldo ? <td className="ent-exc-saldo">{solar.cuentas.length ? <>{formatLempiras(solar.saldo?.total)}<small>{formatLempiras(solar.saldo?.capital)} + {formatLempiras(solar.saldo?.mora)} mora</small></> : <span className="ent-exc-vacio">—</span>}</td> : null}
              <td className={`ent-sol-servicios${solar.servicios?.agua ? " is-agua" : ""}`}>{serviciosTexto(solar)}</td>
              <td className="ent-sol-sabemos">
                {(expandido ? renglones : renglones.slice(0, 2)).map((renglon) => <small key={renglon}>{renglon}</small>)}
                {(solar.entregas.length || solar.campo.length || renglones.length > 2) ? <button type="button" className="ent-sol-mas" aria-expanded={expandido} onClick={() => setAbierto(expandido ? null : solar.llave)}>{expandido ? "Ver menos" : "Ver historial"}</button> : null}
                {expandido ? <ol className="ent-sol-historial">
                  {solar.entregas.map((item) => <li key={`e${item.id}`}>
                    <span>{formatDate(item.fecha)}</span>
                    <button type="button" className="ent-sol-doc" onClick={() => onOpenDocumento?.(item)}>{item.detecta ? "Sin entregar · solar" : "Sin entregar"}</button>
                    {[item.tecnico, item.observacion && `«${item.observacion}»`].filter(Boolean).join(" · ")}
                  </li>)}
                  {solar.campo.map((punto) => <li key={`c${punto.id}`}>
                    <span>{formatDate(punto.fecha)}</span>
                    <b>Campo</b>{[punto.comentario && `«${punto.comentario}»`, punto.latitude != null ? `${punto.latitude.toFixed(5)}, ${punto.longitude.toFixed(5)}` : ""].filter(Boolean).join(" · ")}
                  </li>)}
                </ol> : null}
              </td>
              {puedeEditar ? <td className="ent-exc-accion">
                {confirmando === solar.llave
                  ? <span className="ent-sol-confirmar">
                    <button type="button" className="cl-quiet is-peligro" onClick={() => descartar(solar)} disabled={ocupado === solar.llave}>{ocupado === solar.llave ? "Guardando…" : "Sí, no es solar"}</button>
                    <button type="button" className="cl-quiet" onClick={() => setConfirmando(null)}>Cancelar</button>
                  </span>
                  : <>
                    {solar.manual && solar.detectado_por.length === 1
                      ? <button type="button" className="cl-quiet" onClick={() => quitar(solar.manual.id, `${etiquetaSolar(solar)} se quitó de la lista.`)} disabled={ocupado === `id-${solar.manual.id}`}>Quitar</button>
                      : <button type="button" className="cl-quiet" onClick={() => setConfirmando(solar.llave)}>No es solar</button>}
                  </>}
              </td> : null}
            </tr>;
          })}
        </tbody>
      </table> : <p className="cl-empty">{lista.length ? "Nada coincide con los filtros." : "Todavía no hay solares baldíos. Aparecen cuando un técnico anota una factura con el motivo «Solar baldío» (o lo escribe en la observación), cuando se marca un lote baldío en campo o cuando los agregas aquí."}</p>}

      {pag.totalPaginas > 1 ? <nav className="ent-desc-paginas" aria-label="Páginas de la lista">
        <span className="ent-desc-rango">{formatNumber(pag.desde)}–{formatNumber(pag.hasta)} de {formatNumber(pag.total)}</span>
        <div>
          <button type="button" onClick={() => setPagina(pag.pagina - 1)} disabled={pag.pagina <= 1} aria-label="Página anterior"><Icon name="arrowLeft" /></button>
          {indicePaginas(pag.pagina, pag.totalPaginas, 2).map((numero, indice) => (numero === "…"
            ? <span key={`salto-${indice}`} className="ent-desc-salto" aria-hidden="true">…</span>
            : <button key={numero} type="button" aria-current={numero === pag.pagina ? "page" : undefined} aria-label={`Página ${numero}`} onClick={() => setPagina(numero)}>{numero}</button>))}
          <button type="button" onClick={() => setPagina(pag.pagina + 1)} disabled={pag.pagina >= pag.totalPaginas} aria-label="Página siguiente"><Icon name="arrowRight" /></button>
        </div>
      </nav> : null}

      {datos.descartados?.length ? <details className="ent-sol-descartados">
        <summary>{plural(datos.descartados.length, "clave marcada", "claves marcadas")} como “no es solar”</summary>
        <ul>
          {datos.descartados.map((item) => <li key={item.id}>
            <span className="ent-exc-valor">{item.valor}</span>
            <small>{[item.quien, formatDate(item.fecha), item.nota].filter(Boolean).join(" · ")}</small>
            {puedeEditar ? <button type="button" className="cl-quiet" onClick={() => quitar(item.id, `${item.valor} vuelve a contarse si se detecta.`)} disabled={ocupado === `id-${item.id}`}>Deshacer</button> : null}
          </li>)}
        </ul>
      </details> : null}
    </> : null}

    {hoja ? createPortal(<div className="ent-acta-portal"><SolaresPrint hoja={hoja} /></div>, document.body) : null}
  </section>;
}
