import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../components/Icon";
import { fechaBreve, fechaHora, nombrePropio, plural, textoError, textoLegible } from "../reclamos/reclamosFormato";
import useDialogo from "../reclamos/useDialogo";
import { traerLista } from "./serviciosApi";
import { ICONO, diasEntre, estadoDe, numerosDe, personaDe, reclamoEntero, tardo, textoDias } from "./serviciosDatos";
import SolucionServicio, { SIN_SOLUCION } from "./SolucionServicio";

// La ventana de una persona: todos sus problemas juntos. Cada uno se cierra por separado, y el
// reclamo queda resuelto cuando no falta ninguno.
export default function FichaReclamo({ items, apiFetch, tipos, soluciones, puede, quienSoy, aviso, onAplicar, onBorrar, onAvisar, onCerrar }) {
  const [avisoAjeno] = useState(aviso?.key); // el aviso de otro reclamo no sale en esta ventana
  const [todos, setTodos] = useState(items);
  const [celdas, setCeldas] = useState([]);
  const [marcados, setMarcados] = useState([]);
  const [valor, setValor] = useState(SIN_SOLUCION);
  const [conOtros, setConOtros] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [sacando, setSacando] = useState(false);
  const [error, setError] = useState("");
  const dialogo = useDialogo(onCerrar, ocupado);
  const api = useRef(apiFetch);
  api.current = apiFetch;

  // La lista pudo traer solo una parte (por página o por problema): aquí va el reclamo entero.
  // Y cuántos hay en su barrio con lo mismo, para cerrarlos juntos si hace falta.
  useEffect(() => {
    let vigente = true;
    const [{ clave_catastral, numero_abonado }] = items;
    if (clave_catastral || numero_abonado) traerLista(api.current, { estado: "TODOS", q: clave_catastral || numero_abonado, filas: 30, solo: "lista" }).then((cuerpo) => { if (vigente) setTodos(reclamoEntero(items, cuerpo.items)); }).catch(() => {});
    if (puede) traerLista(api.current, { estado: "ABIERTOS" }).then((cuerpo) => { if (vigente) setCeldas(cuerpo.por_barrio); }).catch(() => {});
    return () => { vigente = false; };
  }, [items, puede]);

  const [primero] = todos;
  const persona = nombrePropio(personaDe(primero));
  const abiertos = todos.filter((item) => item.estado !== "RESUELTO");
  const varios = abiertos.length > 1;
  const elegidos = varios ? abiertos.filter((item) => marcados.includes(item.id)) : abiertos;
  const estado = estadoDe(todos);
  const corto = (codigo) => tipos.find((tipo) => tipo.codigo === codigo)?.corto || "Otro";
  // Los demás del barrio con los problemas elegidos.
  const vecinos = elegidos.map((item) => ({ celda: celdas.find((fila) => fila.barrio_codigo === item.barrio_codigo && fila.tipo === item.tipo), item })).filter(({ celda }) => celda?.abiertos > 1);
  const otros = vecinos.reduce((suma, { celda }) => suma + celda.abiertos - 1, 0);

  const correr = async (trabajo) => {
    setOcupado(true); setError("");
    try { await trabajo(); } catch (reason) { setError(textoError(reason, "Sin conexión: no se guardó. Inténtalo cuando vuelva la señal.")); }
    setOcupado(false);
  };
  const pedido = (nuevo, extra = {}) => ({ ids: elegidos.map((item) => item.id), estado: nuevo, ...extra });
  const cerrar = () => correr(async () => {
    const juntos = conOtros && otros;
    await onAplicar([pedido("RESUELTO", valor), ...(juntos ? vecinos.map(({ celda }) => ({ grupo: { tipo: celda.tipo, barrio_codigo: celda.barrio_codigo, hasta_id: celda.hasta_id }, estado: "RESUELTO", ...valor })) : [])],
      (n) => (juntos ? `${plural(n, "reclamo cerrado", "reclamos cerrados")} en ${primero.barrio_nombre}.` : `${persona}: ${elegidos.map((item) => corto(item.tipo).toLowerCase()).join(", ")}, ${n === 1 ? "cerrado" : "cerrados"}.`), elegidos);
    if (elegidos.length === abiertos.length) { onCerrar(); return; }
    const nota = [soluciones.find((opcion) => opcion.codigo === valor.solucion)?.etiqueta, valor.nota.trim()].filter(Boolean).join(". ");
    setTodos(todos.map((item) => (elegidos.includes(item) ? { ...item, estado: "RESUELTO", nota, resuelto_en: new Date().toISOString(), resuelto_por_nombre: quienSoy } : item)));
    setMarcados([]); setValor(SIN_SOLUCION); setConOtros(false);
  });
  const atender = () => correr(async () => {
    await onAplicar([pedido("EN_ATENCION")], () => `${persona}: en atención.`);
    setTodos(todos.map((item) => (elegidos.includes(item) && item.estado === "PENDIENTE" ? { ...item, estado: "EN_ATENCION", atendido_en: new Date().toISOString() } : item)));
  });
  const reabrir = (item) => correr(async () => {
    await onAplicar([{ ids: [item.id], estado: "PENDIENTE" }], () => `${persona}: ${corto(item.tipo).toLowerCase()}, abierto otra vez.`);
    setTodos(todos.map((otro) => (otro === item ? { ...item, estado: "PENDIENTE", nota: "", atendido_en: null, resuelto_en: null, resuelto_por_nombre: "" } : otro)));
  });
  const eliminar = (item) => correr(async () => { await onBorrar(item); onCerrar(); onAvisar(`Reclamo de ${persona} borrado: ${corto(item.tipo).toLowerCase()}.`); });
  const sacar = async (modo) => {
    setSacando(true); setError("");
    try {
      const { generarFichaServicio } = await import("./serviciosReporte");
      await generarFichaServicio({ personas: [todos], impresoPor: quienSoy, modo });
    } catch (reason) { setError(textoError(reason, "Sin conexión: la hoja necesita señal la primera vez.")); }
    setSacando(false);
  };
  const marcar = (id) => { setMarcados((actual) => (actual.includes(id) ? actual.filter((otro) => otro !== id) : [...actual, id])); setError(""); };

  return createPortal(<dialog {...dialogo} className="rc rcm-ventana sv-ventana" aria-labelledby="sv-ventana-t">
    <header className="rcm-pasos-cabeza">
      <div><h2 id="sv-ventana-t">{persona}</h2><span className={`rcm-estado is-${estado.tono}`}>{estado.texto}</span>
        <button type="button" className="rc-icono-boton is-plano" onClick={onCerrar} disabled={ocupado} aria-label="Cerrar"><Icon name="close" /></button></div>
      <p>
        {primero.clave_catastral || primero.numero_abonado ? <span><Icon name="mail" />{[primero.clave_catastral, primero.numero_abonado && `ab. ${primero.numero_abonado}`].filter(Boolean).join(", ")}</span> : null}
        <span><Icon name="pin" />{primero.barrio_nombre}</span>
        {primero.telefono ? <a href={`tel:${primero.telefono.replace(/[^\d+]/g, "")}`}>{primero.telefono}</a> : null}
      </p>
    </header>
    <div className="sv-cuerpo">
      {varios && puede ? <h3>Tiene {abiertos.length} problemas. Marca los que ya se resolvieron:</h3> : null}
      <ul className="sv-problemas-suyos">{todos.map((item) => {
        const abierto = item.estado !== "RESUELTO";
        const elige = abierto && varios && puede;
        const dias = diasEntre(item.created_at);
        const Caja = elige ? "label" : "div";
        return <li key={item.id}><Caja data-tipo={item.tipo} className={!abierto ? "is-resuelto" : elige && marcados.includes(item.id) ? "is-elegido" : ""}>
          <Icon name={ICONO[item.tipo]} />
          <div>
            <strong>{item.tipo_etiqueta}<time title={fechaHora(item.created_at)}>{abierto ? (dias ? `${fechaBreve(item.created_at)}, ${textoDias(dias)}` : "Hoy") : tardo(item)}</time></strong>
            {item.detalle ? <p>{textoLegible(item.detalle)}</p> : null}
            {item.llamadas > 1 ? <p className="is-ocre">Ha llamado {item.llamadas} veces, la última el {fechaHora(item.ultima_llamada)}</p> : null}
            {item.estado === "EN_ATENCION" ? <p className="is-azul">En atención desde el {fechaBreve(item.atendido_en)}.</p> : null}
            {!abierto ? <p className="is-verde">{(item.nota || "Resuelto").replace(/\.$/, "")}. Lo cerró {item.resuelto_por_nombre || "la oficina"} el {fechaHora(item.resuelto_en)}</p> : null}
            <small>Lo anotó {item.created_by_nombre || "la oficina"} el {fechaHora(item.created_at)}, {numerosDe([item])}{puede && !abierto && todos.length > 1 ? <> <button type="button" className="rc-enlace" disabled={ocupado} onClick={() => reabrir(item)}>Reabrir</button></> : null}</small>
          </div>
          {elige ? <input type="checkbox" checked={marcados.includes(item.id)} disabled={ocupado} aria-label={`Ya se resolvió: ${corto(item.tipo)}`} onChange={() => marcar(item.id)} /> : null}
        </Caja></li>;
      })}</ul>
      {puede && elegidos.length ? <SolucionServicio opciones={soluciones} valor={valor} onCambiar={setValor} ocupado={ocupado} onCerrar={cerrar}
        rotulo={conOtros && otros ? `Cerrar los ${elegidos.length + otros}` : elegidos.length > 1 ? `Cerrar los ${elegidos.length}` : "Cerrar reclamo"}>
        {otros ? <label className="sv-otros"><input type="checkbox" checked={conOtros} disabled={ocupado} onChange={(event) => setConOtros(event.target.checked)} />Cerrar también {otros === 1 ? "el otro" : `los otros ${otros}`} del barrio con {vecinos.length > 1 ? "los mismos problemas" : `«${corto(vecinos[0].item.tipo).toLowerCase()}»`}</label> : null}
      </SolucionServicio> : null}
      {puede && !valor.solucion && elegidos.some((item) => item.estado === "PENDIENTE") ? <p className="sv-todavia">¿Todavía no? <button type="button" className="rc-enlace" disabled={ocupado} onClick={atender}>Anotar que ya lo atienden</button></p> : null}
      {error ? <p className="rc-aviso is-error" role="alert">{error}</p> : null}
    </div>
    {aviso && aviso.key !== avisoAjeno ? aviso : null}
    <footer className="rcm-pasos-pie">
      {borrar ? <span className="rcm-confirmar">{todos.length === 1 ? "¿Borrarlo para siempre?" : "¿Cuál borras para siempre?"}
        {todos.map((item) => <button type="button" key={item.id} className="rc-boton is-peligro" disabled={ocupado} onClick={() => eliminar(item)}>{todos.length === 1 ? "Sí, borrar" : corto(item.tipo)}</button>)}
        <button type="button" className="rc-boton" disabled={ocupado} onClick={() => setBorrar(false)}>{todos.length === 1 ? "No" : "Ninguno"}</button></span> : <>
        <button type="button" className="rc-boton" disabled={sacando} onClick={() => sacar("imprimir")}><Icon name="print" />{sacando ? "Preparando…" : "Imprimir ficha"}</button>
        <button type="button" className="rc-icono-boton" disabled={sacando} onClick={() => sacar("pdf")} aria-label="Guardar la ficha en PDF" title="Guardar PDF"><Icon name="download" /></button>
        {puede && !abiertos.length && todos.length === 1 ? <button type="button" className="rc-boton" disabled={ocupado} onClick={() => reabrir(primero)}><Icon name="history" />Reabrir</button> : null}
        {puede ? <button type="button" className="rc-icono-boton is-plano" onClick={() => setBorrar(true)} aria-label="Borrar" title="Borrar"><Icon name="trash" /></button> : null}
      </>}
    </footer>
  </dialog>, document.body);
}
