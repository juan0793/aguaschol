import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import FiltroFecha from "../reclamos/FiltroFecha";
import { fechaBreve, fechaHora, nombrePropio, plural, textoError, textoLegible } from "../reclamos/reclamosFormato";
import AnotarServicio from "./AnotarServicio";
import InformeServicios from "./InformeServicios";
import { adelantarLista, borrarReclamo, cambiarReclamos, listaGuardada, prepararServicios, traerLista, usarMemoriaDe } from "./serviciosApi";
import { DIAS_LARGO, ICONO, armarTabla, diasEntre, personaDe, promedio, restarResueltos, sumarReclamo, tardo, textoDias } from "./serviciosDatos";
import "../reclamos/reclamos.css";
import "./servicios.css";

const INICIO = { estado: "ABIERTOS", fecha: "", q: "" };
// Las personas de un barrio, tal como las pide el panel.
const personasDe = ({ estado, fecha, q, tipo }, barrio = "", pagina = 1) => ({ estado, fecha, q, tipo, barrio, pagina, solo: "lista" });

// Reclamos de servicio (agua, alcantarillado, basura…): los atiende otro departamento y aquí se
// lleva el control. Van aparte de los reclamos de entrega y los técnicos no los ven.
export default function ServiciosWorkspace({ apiFetch, session, showAlert }) {
  const api = useRef(apiFetch);
  api.current = apiFetch;
  usarMemoriaDe(session?.user);
  const [filtros, setFiltros] = useState({ ...INICIO, tipo: "" });
  const [busqueda, setBusqueda] = useState("");
  const [abierto, setAbierto] = useState(null);
  const [data, setData] = useState(() => listaGuardada(INICIO));
  const [error, setError] = useState("");
  const [cargando, setCargando] = useState(false);
  const [version, setVersion] = useState(0);
  const [informe, setInforme] = useState(false);
  const turno = useRef(0);

  const cambiar = (nuevos) => { setAbierto(null); setFiltros((actual) => ({ ...actual, ...nuevos })); };
  useEffect(() => {
    if (busqueda === filtros.q) return undefined;
    const espera = window.setTimeout(() => cambiar({ q: busqueda }), 120);
    return () => window.clearTimeout(espera);
  }, [busqueda, filtros.q]);

  // Permiso y conexión listos antes de escribir, y otra vez al volver a la ventana.
  useEffect(() => {
    const preparar = () => prepararServicios(api.current);
    preparar();
    window.addEventListener("focus", preparar);
    return () => window.removeEventListener("focus", preparar);
  }, []);

  // Las cifras y la tabla; las listas de abonados las pide cada panel.
  useEffect(() => {
    const mio = ++turno.current;
    const { tipo, ...sinTipo } = filtros;
    const guardada = listaGuardada(sinTipo);
    if (guardada) { setData(guardada); setError(""); }
    setCargando(true);
    (async () => {
      try {
        const cuerpo = await traerLista(api.current, sinTipo);
        if (mio === turno.current) { setData(cuerpo); setError(""); }
        // La otra pestaña queda lista: cambiar no espera.
        if (mio === turno.current && !sinTipo.q) adelantarLista(api.current, { ...sinTipo, estado: sinTipo.estado === "ABIERTOS" ? "RESUELTO" : "ABIERTOS" });
      } catch (reason) { if (mio === turno.current) setError(textoError(reason)); }
      finally { if (mio === turno.current) setCargando(false); }
    })();
  // El problema elegido solo reordena la tabla: no hace falta pedirla otra vez.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros.estado, filtros.fecha, filtros.q, version]);

  const recargar = useCallback(() => setVersion((n) => n + 1), []);
  // Las cifras cambian de una vez; la recarga que sigue trae las del servidor, también si falló.
  const enVista = (cambio) => { turno.current += 1; setData((actual) => (actual && !conFiltro && abiertosAhora ? cambio(actual) : actual)); };
  const cambiarEstado = async (cuerpo, mensaje, item) => {
    if (cuerpo.estado === "RESUELTO") enVista((actual) => restarResueltos(actual, cuerpo.grupo || item));
    try {
      const { cambiados } = await cambiarReclamos(api.current, cuerpo);
      showAlert?.(cambiados ? mensaje(cambiados) : "Ya estaba así: otra persona lo cambió antes.");
      return true;
    } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: no se guardó el cambio."), "error"); return false; }
    finally { recargar(); }
  };
  const borrar = async (item) => {
    try {
      await borrarReclamo(api.current, item.id);
      showAlert?.("Reclamo borrado.");
    } catch (reason) { showAlert?.(textoError(reason, "Sin conexión: no se borró."), "error"); }
    finally { recargar(); }
  };

  const tipos = data?.tipos || [];
  // Al cambiar de pestaña no se muestran las cifras de la otra mientras llegan las nuevas.
  const listo = data?.estado === filtros.estado;
  const tabla = armarTabla(listo ? data.por_barrio : [], filtros.tipo);
  const conteos = data?.conteos || {};
  const sinResolver = (conteos.PENDIENTE || 0) + (conteos.EN_ATENCION || 0);
  const abiertosAhora = filtros.estado === "ABIERTOS";
  const conFiltro = Boolean(filtros.fecha || filtros.q || filtros.tipo);
  // Lo pendiente se ve por barrio; al buscar a alguien o en lo resuelto, la lista de personas.
  const porBarrio = abiertosAhora && !filtros.q;
  // Sin ningún reclamo todavía: ni filtros ni ceros, solo cómo empezar.
  const estrenando = listo && !conFiltro && !sinResolver && !conteos.RESUELTO;
  const puede = Boolean(data?.permisos?.anotar);
  const tiempos = Object.fromEntries((data?.tiempos || []).map((fila) => [fila.tipo, fila]));
  const pestanas = [["ABIERTOS", "Sin resolver", sinResolver], ["RESUELTO", "Resueltos", conteos.RESUELTO || 0]];
  const quitar = () => { setBusqueda(""); cambiar({ fecha: "", q: "", tipo: "" }); };
  const abrir = (barrio, tipo = "") => setAbierto((actual) => (actual?.barrio === barrio && actual.tipo === tipo ? null : { barrio, tipo }));
  const lista = { api, version, puede, tipos, onEstado: cambiarEstado, onBorrar: borrar };
  const dias = diasEntre(tabla.mas_antiguo);
  const cuantos = (fila) => (filtros.tipo ? fila.celdas[filtros.tipo].total : fila.total);
  const mayorBarrio = Math.max(1, ...tabla.filas.map(cuantos));
  const mayorProblema = Math.max(1, ...Object.values(tabla.totales));

  return <section className="rc sv" aria-labelledby="sv-titulo" aria-busy={cargando}>
    <header className="rc-head">
      <div>
        <h1 id="sv-titulo">Reclamos de servicio</h1>
        <p>{!listo ? "Cargando…" : !abiertosAhora || conFiltro ? `${plural(filtros.tipo ? tabla.totales[filtros.tipo] || 0 : tabla.total, "reclamo", "reclamos")}${filtros.tipo ? "" : ` de ${plural(data.personas, "persona", "personas")}`} en ${plural(tabla.filas.length, "barrio", "barrios")}.`
          : sinResolver ? <><strong className={dias > DIAS_LARGO ? "is-rojo" : ""}>{sinResolver} sin resolver</strong> en {plural(tabla.filas.length, "barrio", "barrios")}. El más antiguo {dias ? `lleva ${textoDias(dias)}` : "entró hoy"}.</>
          : "No hay nada sin resolver."}</p>
      </div>
      <div className="rc-head-acciones">
        <button type="button" className="rc-icono-boton" onClick={recargar} disabled={cargando} aria-label="Actualizar" title="Actualizar"><Icon name="refresh" /></button>
        <button type="button" className="rc-boton" disabled={!data} onClick={() => setInforme(true)} aria-label="Imprimir o PDF"><Icon name="print" />Imprimir o PDF</button>
      </div>
    </header>

    {tipos.length ? <AnotarServicio apiFetch={apiFetch} tipos={tipos} previa={!puede} showAlert={showAlert} onAnotado={(item) => enVista((actual) => sumarReclamo(actual, item))} onGuardado={recargar} /> : null}

    <div className="rc-mesa"><div className="rc-bandeja">
      {!estrenando ? <div className="sv-cima">
        <div className="rc-pestanas" role="group" aria-label="Estado">
          {pestanas.map(([valor, rotulo, cantidad]) => <button type="button" key={valor} className={filtros.estado === valor ? "is-activo" : ""} aria-pressed={filtros.estado === valor} onClick={() => cambiar({ estado: valor })}>{rotulo}<span>{data ? cantidad : "–"}</span></button>)}
        </div>
      <div className="rc-filtros sv-filtros"><div className="rc-filtros-campos">
        <label className="rc-filtro-texto"><span className="rc-sr">Buscar</span><Icon name="search" /><input value={busqueda} onChange={(event) => setBusqueda(event.target.value)} placeholder="Buscar en la lista" /></label>
        <FiltroFecha valor={filtros.fecha} primero={data?.primero} onCambiar={(fecha) => cambiar({ fecha })} />
      </div></div>
      </div> : null}

      {/* Los problemas: cuántos hay de cada uno y, al tocarlo, solo ese. */}
      {tipos.length && !estrenando ? <div className={`sv-franja${filtros.tipo ? " is-filtrada" : ""}`} role="group" aria-label="Ver un solo problema">
        {tipos.map((tipo) => {
          const total = tabla.totales[tipo.codigo] || 0;
          const elegido = filtros.tipo === tipo.codigo;
          return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} disabled={!total && !elegido} aria-pressed={elegido} aria-label={`${tipo.etiqueta}: ${total}`} title={elegido ? "Ver todos los problemas" : `Ver solo: ${tipo.etiqueta}`} style={{ "--nivel": total / mayorProblema }} onClick={() => cambiar({ tipo: elegido ? "" : tipo.codigo })}>
            <Icon name={ICONO[tipo.codigo]} /><strong>{listo ? total : "–"}</strong><span>{tipo.corto}</span>
            {listo && !abiertosAhora && tiempos[tipo.codigo] ? <small>tarda {promedio(tiempos[tipo.codigo].dias)}</small> : null}
          </button>;
        })}
      </div> : null}

      {error ? <p className="rc-aviso is-error" role="alert">{error} <button type="button" className="rc-enlace" onClick={recargar}>Reintentar</button></p> : null}
      {!listo && !error ? <ol className="rc-lista is-cargando" aria-hidden="true">{[0, 1, 2, 3].map((n) => <li key={n}><span /><span /><span /></li>)}</ol> : null}
      {listo && !tabla.filas.length ? <div className="rc-vacio">
        <strong>{filtros.q ? `Nadie coincide con “${filtros.q}”` : conFiltro ? "Nada con estos filtros" : filtros.estado === "RESUELTO" ? "Todavía no hay reclamos resueltos" : estrenando ? "Todavía no hay reclamos" : "Nada pendiente"}</strong>
        <span>{filtros.q ? `Revisa cómo está escrito o mira en ${abiertosAhora ? "Resueltos" : "Sin resolver"}.` : conFiltro ? "Prueba con otra fecha u otro problema, o toca «Ver todo otra vez»." : filtros.estado === "RESUELTO" ? "Cuando marques uno como resuelto, aquí verás cuánto tardó." : estrenando ? "Cuando alguien llame, escribe arriba su nombre, abonado o clave. Aquí verás en qué barrios reclaman más." : "Todos los reclamos están resueltos."}</span>
        {conFiltro ? <button type="button" className="rc-boton" onClick={quitar}>Ver todo otra vez</button> : null}
      </div> : null}

      {tabla.filas.length && (porBarrio || conFiltro) ? <p className="sv-guia">{conFiltro ? <button type="button" className="rc-enlace" onClick={quitar}>Ver todo otra vez</button> : "Toca un color para ver quiénes reclamaron."}</p> : null}
      {tabla.filas.length && porBarrio ? <div className="sv-barrios">
        {tabla.filas.map((fila, indice) => {
          const espera = diasEntre(fila.mas_antiguo);
          const activo = abierto?.barrio === fila.codigo;
          return <div key={fila.codigo} className={`sv-barrio${activo ? " is-abierto" : ""}`}>
            <div className="sv-fila" style={{ "--orden": Math.min(indice, 12) }}>
              <button type="button" className="sv-nombre" onPointerEnter={() => adelantarLista(api.current, personasDe(filtros, fila.codigo))} aria-expanded={activo && abierto.tipo === filtros.tipo} onClick={() => abrir(fila.codigo, filtros.tipo)}><Icon name="chevronRight" /><strong>{fila.nombre}</strong></button>
              <div className="sv-barra">{tipos.filter((tipo) => fila.celdas[tipo.codigo] && (!filtros.tipo || filtros.tipo === tipo.codigo)).map((tipo) => {
                const celda = fila.celdas[tipo.codigo];
                const marcada = activo && abierto.tipo === tipo.codigo;
                return <button type="button" key={tipo.codigo} data-tipo={tipo.codigo} className="sv-tramo" style={{ "--parte": celda.total / mayorBarrio }} aria-expanded={marcada}
                  onPointerEnter={() => adelantarLista(api.current, personasDe({ ...filtros, tipo: tipo.codigo }, fila.codigo))} aria-label={`${fila.nombre}, ${tipo.etiqueta}: ${celda.total}`} title={`${tipo.etiqueta}: ${celda.total}${celda.en_atencion ? `, ${celda.en_atencion} en atención` : ""}`} onClick={() => abrir(fila.codigo, tipo.codigo)}>
                  <Icon name={ICONO[tipo.codigo]} /><b>{celda.total}</b><span>{tipo.corto}</span>
                </button>;
              })}</div>
              <b className="sv-total">{cuantos(fila)}</b>
              <span className={`sv-espera${espera > DIAS_LARGO ? " is-larga" : ""}`}>{espera ? <>{textoDias(espera)}<small>esperando</small></> : "Desde hoy"}</span>
            </div>
            {activo ? <Panel key={`${abierto.tipo}`} {...lista} filtros={filtros} fila={fila} tipo={abierto.tipo} onCerrar={() => setAbierto(null)} /> : null}
          </div>;
        })}
      </div> : null}
      {tabla.filas.length && !porBarrio ? <Reclamos {...lista} filtros={filtros} conBarrio /> : null}
    </div></div>

    {informe ? <InformeServicios apiFetch={apiFetch} filtros={filtros} primero={data?.primero} impresoPor={session?.user?.full_name || session?.user?.username || ""} onCerrar={() => setInforme(false)} /> : null}
  </section>;
}

// Los abonados de un barrio. Con un solo problema se resuelven todos juntos: cuando vuelve el
// agua, vuelve para todos.
function Panel({ filtros, fila, tipo, onCerrar, ...lista }) {
  const [nota, setNota] = useState("");
  const [resolviendo, setResolviendo] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const celda = tipo ? fila.celdas[tipo] : null;
  const nombreTipo = lista.tipos.find((item) => item.codigo === tipo)?.etiqueta;
  // Con fecha o búsqueda se ve solo una parte: no se resuelve lo que no está a la vista.
  const enGrupo = lista.puede && celda && filtros.estado === "ABIERTOS" && !filtros.fecha && !filtros.q && celda.abiertos > 1;
  const aplicar = async (estado) => {
    setGuardando(true);
    if (estado === "RESUELTO") onCerrar();
    const listo = await lista.onEstado(
      { grupo: { tipo, barrio_codigo: fila.codigo, hasta_id: celda.hasta_id }, estado, nota },
      (n) => `${plural(n, "reclamo", "reclamos")} de ${fila.nombre}: ${estado === "RESUELTO" ? (n === 1 ? "resuelto" : "resueltos") : "en atención"}.`
    );
    setGuardando(false);
    if (listo) setResolviendo(false);
  };
  return <div className="sv-panel">
    {nombreTipo ? <div className="sv-panel-head">
      <h2 className="sv-tipo" data-tipo={tipo}><Icon name={ICONO[tipo]} />{nombreTipo}</h2>
      {enGrupo && !resolviendo ? <div>
        {celda.en_atencion < celda.abiertos ? <button type="button" className="rc-boton" disabled={guardando} onClick={() => aplicar("EN_ATENCION")}>Ya lo están atendiendo</button> : null}
        <button type="button" className="rc-boton is-primario" disabled={guardando} onClick={() => setResolviendo(true)}><Icon name="checkCircle" />Ya se resolvió para los {celda.abiertos}</button>
      </div> : null}
    </div> : null}
    {resolviendo ? <form className="sv-resolver" onSubmit={(event) => { event.preventDefault(); aplicar("RESUELTO"); }}>
      <label><span className="rc-label">Qué se hizo (opcional)</span><input value={nota} onChange={(event) => setNota(event.target.value)} maxLength={500} autoFocus autoComplete="off" /></label>
      <button type="button" className="rc-boton" disabled={guardando} onClick={() => setResolviendo(false)}>Cancelar</button>
      <button type="submit" className="rc-boton is-primario" disabled={guardando}>{guardando ? "Guardando…" : `Marcar ${celda.abiertos} como resueltos`}</button>
    </form> : null}
    <Reclamos {...lista} filtros={{ ...filtros, tipo }} barrio={fila.codigo} conTipo={!tipo} />
  </div>;
}

function Reclamos({ api, version, filtros, barrio = "", conBarrio = false, conTipo = conBarrio, puede, onEstado, onBorrar }) {
  const { estado, fecha, q, tipo } = filtros;
  const llave = [estado, fecha, q, tipo, barrio].join("|");
  const unir = (partes) => ({ llave, total: partes[0].total, items: [...new Map(partes.flatMap((parte) => parte.items).map((item) => [item.id, item])).values()] });
  const [pagina, setPagina] = useState({ llave, hasta: 1 });
  const paginas = pagina.llave === llave ? pagina.hasta : 1;
  const [leido, setLeido] = useState(null);
  const [error, setError] = useState("");
  const pedidas = Array.from({ length: paginas }, (_, i) => personasDe(filtros, barrio, i + 1));
  const guardadas = pedidas.map(listaGuardada);
  useEffect(() => {
    let vigente = true;
    Promise.all(pedidas.map((filtro) => traerLista(api.current, filtro)))
      .then((partes) => { if (vigente) { setLeido(unir(partes)); setError(""); } })
      .catch((reason) => { if (vigente) setError(textoError(reason)); });
    return () => { vigente = false; };
  // `pedidas` y `unir` salen de la llave y las páginas.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api, version, llave, paginas]);
  // Lo último leído de esta misma lista, o lo que ya estaba en memoria.
  const cuerpo = guardadas.every(Boolean) ? unir(guardadas) : leido?.llave === llave ? leido : null;
  if (error) return <p className="rc-aviso is-error" role="alert">{error}</p>;
  if (!cuerpo) return <p className="rc-nota sv-cargando">Cargando…</p>;
  const faltan = cuerpo.total - cuerpo.items.length;
  return <>
    <ul className="sv-lista">{cuerpo.items.map((item) => <Reclamo key={item.id} item={item} conBarrio={conBarrio} conTipo={conTipo} puede={puede} onEstado={onEstado} onBorrar={onBorrar} />)}</ul>
    {faltan > 0 ? <button type="button" className="rc-enlace sv-mas" onClick={() => setPagina({ llave, hasta: paginas + 1 })}>Ver más ({faltan})</button> : null}
  </>;
}

function Reclamo({ item, conBarrio, conTipo, puede, onEstado, onBorrar }) {
  const [ocupado, setOcupado] = useState(false);
  const [borrando, setBorrando] = useState(false);
  const [mas, setMas] = useState(false);
  const [ido, setIdo] = useState(false); // resuelto: sale de la lista sin esperar
  const resuelto = item.estado === "RESUELTO";
  const dias = diasEntre(item.created_at);
  const persona = nombrePropio(personaDe(item));
  const pasar = async (estado, texto) => {
    setOcupado(true);
    if (estado === "RESUELTO") setIdo(true);
    if (!await onEstado({ id: item.id, estado }, () => `${persona}: ${texto}.`, item)) setIdo(false);
    setOcupado(false);
  };
  if (ido) return null;
  return <li className={`sv-item${resuelto ? " is-resuelto" : ""}`}>
    <span className={`sv-dias${!resuelto && dias > DIAS_LARGO ? " is-larga" : ""}`}>{resuelto ? <Icon name="checkCircle" /> : <><strong>{dias || "Hoy"}</strong>{dias ? <small>{dias === 1 ? "día" : "días"}</small> : null}</>}</span>
    <div className="sv-item-datos">
      <p><strong>{persona}</strong>{item.llamadas > 1 ? <em title={`Última llamada: ${fechaHora(item.ultima_llamada)}`}>Llamó {item.llamadas} veces</em> : null}</p>
      {conTipo ? <p className="sv-tipo" data-tipo={item.tipo}><Icon name={ICONO[item.tipo]} />{item.tipo_etiqueta}</p> : null}
      <small>{[conBarrio && item.barrio_nombre, item.numero_abonado && `Abonado ${item.numero_abonado}`, item.clave_catastral, item.telefono && `Tel. ${item.telefono}`].filter(Boolean).join(" · ") || "Sin cuenta"}</small>
      {item.detalle ? <p className="sv-detalle">{textoLegible(item.detalle)}</p> : null}
      <small>Anotó {item.created_by_nombre || "la oficina"}, {fechaBreve(item.created_at)}{resuelto ? `. ${tardo(item)}${item.nota ? `: ${item.nota}` : ""}` : item.estado === "EN_ATENCION" ? <b> En atención desde el {fechaBreve(item.atendido_en)}</b> : null}</small>
    </div>
    {puede ? <div className="sv-item-acciones">
      {borrando ? <><span>¿Borrar?</span><button type="button" className="rc-boton is-peligro" disabled={ocupado} onClick={async () => { setOcupado(true); await onBorrar(item); setOcupado(false); setBorrando(false); }}>Sí, borrar</button><button type="button" className="rc-boton" onClick={() => setBorrando(false)}>No</button></> : <>
        {resuelto ? <button type="button" className="rc-boton" disabled={ocupado} onClick={() => pasar("PENDIENTE", "abierto otra vez")}>Volver a abrir</button> : <>
          {mas && item.estado === "PENDIENTE" ? <button type="button" className="rc-boton" disabled={ocupado} onClick={() => pasar("EN_ATENCION", "en atención")}>Ya lo están atendiendo</button> : null}
          {mas ? null : <button type="button" className="rc-boton is-listo" disabled={ocupado} onClick={() => pasar("RESUELTO", "resuelto")}><Icon name="checkCircle" />Ya se resolvió</button>}</>}
        {mas ? <button type="button" className="rc-boton" onClick={() => setBorrando(true)}>Borrar</button> : null}
        <button type="button" className="rc-enlace sv-otras" aria-expanded={mas} aria-label={`${mas ? "Menos" : "Más"} opciones de ${persona}`} onClick={() => setMas(!mas)}>{mas ? "Menos" : "Más"}</button>
      </>}
    </div> : null}
  </li>;
}
