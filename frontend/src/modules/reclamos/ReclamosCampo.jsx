import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import BandaAgua, { textoNivel } from "../midia/BandaAgua";
import { diasCalendario, espera, tonoEspera } from "../midia/miDiaDatos";
import {
  RESPUESTAS_RAPIDAS,
  documentos,
  fechaHora,
  guardarBorrador,
  haceCuanto,
  leerBorrador,
  leerJson,
  nombrePropio,
  origenTexto,
  plural,
  sumarRespuesta,
  textoError,
  textoLegible
} from "./reclamosFormato";
import "./reclamosCampo.css";

// Reclamos vistos por el técnico: primero los suyos, luego los del equipo. Cada renglón
// empieza por los días que lleva esperando; al tocarlo se abre ahí mismo con las respuestas
// de un toque. Al enviar, la pantalla sube a la banda para ver crecer el agua y ofrece el
// siguiente. Los reclamos del equipo van recogidos al final.
export default function ReclamosCampo({ apiFetch, userId, vistaPrevia, data, error, cargando, filtros, busqueda, onBuscar, onCambiar, onRecargar, onAccion, seleccion, onElegir, onImprimir, paginas, focoId, onFocoUsado }) {
  const [abierto, setAbierto] = useState(null);
  const [enviado, setEnviado] = useState(null);
  const [verEquipo, setVerEquipo] = useState(false);
  const hojaRef = useRef(null);
  const avisoRef = useRef(null);
  const items = useMemo(() => data?.items || [], [data]);
  const resumen = data?.resumen || {};
  const mios = data?.mios || { pendientes: 0, respondidos: 0 };
  const respondidos = filtros.estado === "RESPONDIDO";

  // Llega desde "Mi día" con un reclamo elegido: se abre y se lleva a la vista.
  useEffect(() => {
    if (!focoId || !data) return;
    const pedido = items.find((item) => item.id === focoId);
    if (pedido) { setAbierto(focoId); setVerEquipo(!pedido.mio); }
    onFocoUsado?.();
  }, [data, focoId, items, onFocoUsado]);
  useEffect(() => {
    if (!abierto) return;
    document.getElementById(`rk-${abierto}`)?.scrollIntoView({ block: "nearest", behavior: suave() });
  }, [abierto]);
  // El botón de enviar queda muy abajo en el teléfono: la confirmación tiene que verse.
  useEffect(() => {
    if (!enviado) return;
    hojaRef.current?.scrollIntoView({ block: "start", behavior: suave() });
    avisoRef.current?.focus({ preventScroll: true });
  }, [enviado]);

  const propios = items.filter((item) => item.mio);
  const delEquipo = items.filter((item) => !item.mio);
  // Al buscar se muestra todo lo que coincide, sea de quien sea.
  const equipoAbierto = verEquipo || Boolean(filtros.q);
  const totalEquipo = respondidos || filtros.q ? delEquipo.length : Math.max(delEquipo.length, (resumen.sin_respuesta || 0) - mios.pendientes);
  const lista = (grupo) => <ol>
    {grupo.map((reclamo) => <Reclamo
      key={reclamo.id}
      apiFetch={apiFetch}
      reclamo={reclamo}
      userId={userId}
      vistaPrevia={vistaPrevia}
      puedeResponder={Boolean(data.permisos?.responder)}
      abierto={abierto === reclamo.id}
      elegido={seleccion.has(reclamo.id)}
      onAbrir={() => setAbierto((actual) => (actual === reclamo.id ? null : reclamo.id))}
      onElegir={() => onElegir(reclamo)}
      onImprimir={() => onImprimir([reclamo])}
      onResponder={async (texto) => {
        await onAccion(`/entregas/reclamos/${reclamo.id}/respuesta`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ respuesta: texto }) }, "No se pudo guardar la respuesta.");
        setAbierto(null);
        setEnviado({ id: reclamo.id });
      }}
    />)}
  </ol>;
  const siguiente = items.find((item) => item.mio && item.estado === "SIN_RESPUESTA" && item.id !== enviado?.id);

  const frase = !data ? "" : !resumen.sin_respuesta
    ? "Ningún reclamo espera respuesta."
    : mios.pendientes
      ? `${vistaPrevia ? "Le" : "Te"} ${mios.pendientes === 1 ? "espera 1 reclamo" : `esperan ${mios.pendientes} reclamos`}.`
      : `${vistaPrevia ? "No tiene" : "No tienes"} reclamos por responder. En el equipo ${resumen.sin_respuesta === 1 ? "queda 1" : `quedan ${resumen.sin_respuesta}`}.`;

  return <div className="rk" aria-busy={cargando}>
    <div className="rk-hoja" ref={hojaRef}>
      <BandaAgua pendientes={mios.pendientes} respondidos={mios.respondidos} listo={Boolean(data)}>
        <h1 id="rc-titulo">Reclamos de entrega</h1>
        <p className="rk-frase">{frase || " "}</p>
        <p className="ba-nivel rk-nivel">{data ? textoNivel(mios) : " "}</p>
      </BandaAgua>

      {enviado ? <div className="rk-enviado" role="status">
        <Icon name="checkCircle" />
        <span><strong>Respuesta enviada.</strong> {siguiente ? `Sigue ${nombreDe(siguiente)}.` : mios.pendientes ? "" : "No te queda ninguno."}</span>
        {siguiente ? <button type="button" ref={avisoRef} className="rk-btn is-primario" onClick={() => { setEnviado(null); setAbierto(siguiente.id); }}>Responder el siguiente</button>
          : <button type="button" ref={avisoRef} className="rk-enlace" onClick={() => setEnviado(null)}>Listo</button>}
      </div> : null}

      <div className="rk-barra">
        <div className="rk-segmento" role="group" aria-label="Qué reclamos ver">
          <button type="button" aria-pressed={!respondidos} onClick={() => { setAbierto(null); onCambiar({ estado: "SIN_RESPUESTA" }); }}>Por responder {data ? <b>{mios.pendientes}</b> : null}</button>
          <button type="button" aria-pressed={respondidos} onClick={() => { setAbierto(null); setEnviado(null); onCambiar({ estado: "RESPONDIDO" }); }}>Respondidos</button>
        </div>
        <label className="rk-buscar">
          <span className="rk-sr">Buscar un reclamo</span>
          <Icon name="search" />
          <input type="search" value={busqueda} onChange={(event) => onBuscar(event.target.value)} placeholder="Clave, abonado o barrio" />
        </label>
      </div>

      {error ? <p className="rk-falla" role="alert"><span>{data ? `${error} Lo de abajo puede no estar al día.` : error}</span><button type="button" className="rk-enlace" onClick={onRecargar} disabled={cargando}>{cargando ? "Reintentando…" : "Reintentar"}</button></p> : null}
      {!data && !error ? <div className="rk-cargando" role="status" aria-label="Cargando los reclamos">{[0, 1, 2].map((fila) => <span key={fila} />)}</div> : null}

      {data && !items.length ? <div className="rk-vacio">
        <strong>{filtros.q ? `Nada coincide con “${filtros.q}”` : respondidos ? "Nadie ha respondido reclamos todavía" : "Todo respondido"}</strong>
        <span>{filtros.q ? "Prueba con la clave o con el barrio." : respondidos ? "Lo que respondas queda aquí hasta que la oficina lo archive." : "Cuando la oficina registre un reclamo, aparecerá aquí."}</span>
        {filtros.q ? <button type="button" className="rk-enlace" onClick={() => onBuscar("")}>Quitar la búsqueda</button> : null}
      </div> : null}

      {propios.length ? <section className="rk-grupo" aria-labelledby="rk-mios">
        <h2 id="rk-mios">{vistaPrevia ? "Le tocan" : "Te tocan a ti"}</h2>
        {lista(propios)}
      </section> : null}
      {delEquipo.length ? <section className="rk-grupo" aria-label="Del resto del equipo">
        {filtros.q ? <h2>Del resto del equipo</h2> : <button type="button" className="rk-equipo" aria-expanded={equipoAbierto} onClick={() => setVerEquipo((valor) => !valor)}>
          {equipoAbierto ? "Ocultar" : "Ver"} {totalEquipo === 1 ? "el que lleva otro técnico" : `los ${totalEquipo} del resto del equipo`}<Icon name="chevronDown" />
        </button>}
        {equipoAbierto ? lista(delEquipo) : null}
      </section> : null}

      {equipoAbierto || !delEquipo.length ? paginas : null}
    </div>

    {seleccion.size ? <div className="rk-seleccion" role="region" aria-label="Reclamos para imprimir">
      <strong>{plural(seleccion.size, "reclamo juntado", "reclamos juntados")}</strong>
      <button type="button" className="rk-enlace" onClick={() => onElegir(null)}>Quitar todos</button>
      <button type="button" className="rk-btn is-primario" onClick={() => onImprimir([...seleccion.values()])}><Icon name="print" />Imprimir {seleccion.size}</button>
    </div> : null}
  </div>;
}

const suave = () => (window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth");
const nombreDe = (reclamo) => (reclamo.abonado_nombre ? nombrePropio(reclamo.abonado_nombre) : reclamo.numero_abonado ? `Abonado ${reclamo.numero_abonado}` : "Sin nombre en el padrón");

function Reclamo({ apiFetch, reclamo, userId, vistaPrevia, puedeResponder, abierto, elegido, onAbrir, onElegir, onImprimir, onResponder }) {
  const respondido = reclamo.estado !== "SIN_RESPUESTA";
  const dias = diasCalendario(reclamo.created_at);
  const tiempo = espera(dias);
  const borrador = leerBorrador(userId, reclamo.id);
  const detalle = textoLegible(reclamo.detalle);

  return <li id={`rk-${reclamo.id}`} className={`rk-reclamo${abierto ? " is-abierto" : ""}`}>
    <button type="button" className="rk-cabeza" aria-expanded={abierto} onClick={onAbrir}>
      <span className={`rk-espera is-${respondido ? "hecho" : tonoEspera(dias)}`}>
        {respondido ? <><Icon name="checkCircle" /><span className="rk-sr">Respondido</span></> : <><b>{tiempo.cifra}</b>{tiempo.unidad ? <small>{tiempo.unidad}</small> : null}</>}
      </span>
      <span className="rk-quien">
        {reclamo.mio ? null : <span className="rk-lleva">{reclamo.responsable ? `Lo lleva ${reclamo.responsable.nombre}` : "Sin técnico asignado"}</span>}
        <b>{nombreDe(reclamo)}</b>
        <span>{reclamo.barrio_nombre}{reclamo.clave_catastral ? <>{reclamo.barrio_nombre ? " · " : ""}<strong>{reclamo.clave_catastral}</strong></> : null}{reclamo.numero_abonado ? `${reclamo.barrio_nombre || reclamo.clave_catastral ? " · " : ""}Abonado\u00a0${reclamo.numero_abonado}` : ""}</span>
        <span className="rk-que">{reclamo.motivo_etiqueta}, {documentos(reclamo.cantidad, reclamo.tipo_documento)}</span>
      </span>
      <span className="rk-accion">{elegido ? <em>Juntado</em> : null}{abierto ? "Cerrar" : respondido || !reclamo.mio ? "Ver" : puedeResponder ? (borrador ? "Seguir respuesta" : "Responder") : "Abrir"}<Icon name="chevronDown" /></span>
    </button>

    {abierto ? <div className="rk-detalle">
      {detalle ? <p className="rk-texto">{detalle}</p> : null}
      {reclamo.devuelto && !respondido ? <p className="rk-devuelto"><strong>La oficina te lo devolvió:</strong> {textoLegible(reclamo.devuelto.nota)}{reclamo.devuelto.respuesta ? <span>Habías respondido: “{textoLegible(reclamo.devuelto.respuesta)}”</span> : null}</p> : null}
      <ComoLlegar apiFetch={apiFetch} clave={reclamo.clave_catastral} />
      <p className="rk-origen">Registrado el {fechaHora(reclamo.created_at)} por {reclamo.created_by_nombre || "la oficina"}. {reclamo.responsable ? `Responsable: ${reclamo.responsable.nombre}. ` : ""}{origenTexto({ origen: reclamo.responsable_origen, lote: reclamo.lote })}.</p>
      {reclamo.respuesta ? <blockquote className="rk-respuesta">
        <p>{reclamo.respuesta}</p>
        <footer>{reclamo.respondido_por_nombre || "El técnico"}, <time dateTime={reclamo.respondido_en} title={fechaHora(reclamo.respondido_en)}>{haceCuanto(reclamo.respondido_en)}</time></footer>
      </blockquote> : null}
      {puedeResponder || vistaPrevia ? <Responder reclamo={reclamo} userId={userId} soloLectura={!puedeResponder} onEnviar={onResponder} /> : null}
      <div className="rk-mas">
        <button type="button" className="rk-quieto" onClick={onImprimir}><Icon name="print" />Imprimir</button>
        <button type="button" className="rk-quieto" aria-pressed={elegido} onClick={onElegir}><Icon name={elegido ? "checkCircle" : "plus"} />{elegido ? "Quitar de la impresión" : "Juntar para imprimir"}</button>
      </div>
    </div> : null}
  </li>;
}

function Responder({ reclamo, userId, soloLectura, onEnviar }) {
  const [texto, setTexto] = useState(() => leerBorrador(userId, reclamo.id) || reclamo.respuesta || "");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const areaRef = useRef(null);
  const escribir = (valor) => { setTexto(valor); guardarBorrador(userId, reclamo.id, valor); if (error) setError(""); };

  const enviar = async (event) => {
    event.preventDefault();
    if (texto.trim().length < 5) { setError("Toca una respuesta o escribe qué pasó."); areaRef.current?.focus(); return; }
    setEnviando(true);
    setError("");
    try {
      await onEnviar(texto);
      guardarBorrador(userId, reclamo.id, "");
    } catch (reason) {
      setError(`${textoError(reason, "Sin señal: no se envió. Inténtalo cuando vuelva.")} Lo escrito sigue aquí.`);
      setEnviando(false);
    }
  };

  return <form className="rk-responder" onSubmit={enviar}>
    <fieldset disabled={soloLectura || enviando}>
      <legend>¿Qué pasó con {reclamo.cantidad > 1 ? "estas entregas" : "esta entrega"}?</legend>
      <div className="rk-rapidas">
        {RESPUESTAS_RAPIDAS.map((frase) => <button type="button" key={frase} aria-pressed={texto.includes(frase)} onClick={() => escribir(sumarRespuesta(texto, frase))}>{frase.replace(/\.$/, "")}</button>)}
      </div>
      <label className="rk-sr" htmlFor={`rk-texto-${reclamo.id}`}>Tu respuesta</label>
      <textarea id={`rk-texto-${reclamo.id}`} ref={areaRef} rows={3} maxLength={1000} value={texto} onChange={(event) => escribir(event.target.value)} placeholder="Toca una respuesta o escríbela con tus palabras." aria-invalid={Boolean(error)} />
    </fieldset>
    {error ? <p className="rk-error" role="alert">{error}</p> : null}
    {soloLectura
      ? <p className="rk-origen">Vista previa: aquí responde el técnico.</p>
      : <button type="submit" className="rk-btn is-primario is-enviar" disabled={enviando}><Icon name="send" />{enviando ? "Enviando…" : reclamo.respuesta ? "Guardar el cambio" : reclamo.mio || !reclamo.responsable ? "Enviar respuesta" : `Responder por ${reclamo.responsable.nombre}`}</button>}
  </form>;
}

// La ubicación sale del SIG por clave; si no hay, el botón no aparece.
const ubicaciones = new Map();
function ComoLlegar({ apiFetch, clave }) {
  const [punto, setPunto] = useState(() => ubicaciones.get(clave) || null);
  useEffect(() => {
    if (!clave || ubicaciones.has(clave)) return undefined;
    let vivo = true;
    apiFetch(`/entregas/reclamos/ubicaciones?${new URLSearchParams({ claves: clave })}`)
      .then((respuesta) => leerJson(respuesta, ""))
      .then((cuerpo) => {
        ubicaciones.set(clave, cuerpo.ubicaciones?.[clave] || null);
        if (vivo) setPunto(ubicaciones.get(clave));
      })
      .catch(() => {});
    return () => { vivo = false; };
  }, [apiFetch, clave]);
  if (!punto?.lat) return null;
  return <a className="rk-btn is-llegar" href={`https://www.google.com/maps/dir/?api=1&destination=${punto.lat},${punto.lng}`} target="_blank" rel="noreferrer"><Icon name="ruta" />Cómo llegar{punto.aproximada ? " (aproximado)" : ""}</a>;
}
