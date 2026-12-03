import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../../components/Icon";
import { radioKeys, radioTabIndex } from "./radioKeys";
import "../styles/fichaRapida.css";

// Ficha rápida (solo administración): llega una lista en papel con 20 claves o
// abonados y hay que dejar las fichas creadas y los avisos listos para imprimir.
// Tres pasos en el mismo diálogo: pegar la lista, revisar lo que dice cada padrón
// y crear. Al terminar se abre el lote de avisos con las fichas nuevas y las que
// ya existían.

const ETAPAS = [
  { key: "pending", label: "Por visitar", detail: "El técnico verifica en campo antes del aviso" },
  { key: "confirmed", label: "Aviso pendiente", detail: "La lista ya viene confirmada: directo al aviso" }
];
const ESTADO = {
  nueva: { clandestino: ["Clandestino", "is-clandestino"], sin_determinar: ["Sin determinar", "is-duda"], registrado: ["En Aguas", "is-aguas"] },
  existente: ["Ya tiene ficha", "is-existe"],
  repetida: ["Repetida", "is-repetida"],
  sin_clave: ["No se reconoció", "is-error"]
};
const ETAPA_FICHA = { draft: "Borrador", pending: "Por visitar", visit: "En visita", confirmed: "Aviso pendiente", regularization: "En seguimiento", regularized: "Cerrada", discarded: "Descartada" };
const plural = (n, uno, varios) => `${n.toLocaleString("es-HN")} ${n === 1 ? uno : varios}`;
const etiquetaDe = (fila) => (fila.estado === "nueva" ? ESTADO.nueva[fila.dictamen] || ["Nueva", "is-duda"] : ESTADO[fila.estado] || ["", ""]);
const fechaHora = (valor) => (valor ? new Date(valor).toLocaleString("es-HN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }) : "");
const fechaDia = (valor) => (valor ? new Date(`${String(valor).slice(0, 10)}T12:00:00`).toLocaleDateString("es-HN", { day: "numeric", month: "short", year: "numeric" }) : "");
const renglones = (texto) => texto.split(/\r?\n/).filter((linea) => linea.trim()).length;

// Cada renglón cae en un grupo de despacho; la franja de arriba los cuenta y filtra,
// y la tabla los ordena así: primero lo que se crea, luego lo que hay que decidir.
const GRUPOS = [
  { key: "clandestino", label: "Clandestino" },
  { key: "sin_determinar", label: "Sin determinar" },
  { key: "registrado", label: "En Aguas" },
  { key: "existente", label: "Ya tiene ficha" },
  { key: "avisada", label: "Aviso ya impreso" },
  { key: "fuera", label: "Quedan fuera" }
];
const ORDEN_GRUPO = Object.fromEntries(GRUPOS.map((grupo, indice) => [grupo.key, indice]));
const grupoDe = (fila) => {
  if (fila.estado === "nueva") return ORDEN_GRUPO[fila.dictamen] !== undefined ? fila.dictamen : "sin_determinar";
  if (fila.estado === "existente") return fila.ficha?.aviso_impreso ? "avisada" : "existente";
  return "fuera";
};
const DIA = 86400000;
// "Plazo venció hace 6 días" (rojo), "Plazo vence en 2 días" (ocre) o la fecha.
const plazoDe = (ficha, hoy = new Date()) => {
  if (!ficha?.fecha_limite_aviso) return null;
  const limite = new Date(`${String(ficha.fecha_limite_aviso).slice(0, 10)}T12:00:00`);
  const base = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate(), 12);
  const dias = Math.round((limite - base) / DIA);
  if (dias < 0) return { tono: "is-vencido", texto: `Plazo venció hace ${plural(-dias, "día", "días")}` };
  if (dias === 0) return { tono: "is-vencido", texto: "Plazo vence hoy" };
  if (dias <= 3) return { tono: "is-por-vencer", texto: `Plazo vence en ${plural(dias, "día", "días")}` };
  return { tono: "", texto: `Plazo hasta el ${fechaDia(ficha.fecha_limite_aviso)}` };
};

export default function FichaRapidaDialog({ api, responsableInicial = "", onClose, onCreated }) {
  const [paso, setPaso] = useState("lista"); // lista | revision
  const [texto, setTexto] = useState("");
  const [etapa, setEtapa] = useState("pending");
  const [responsable, setResponsable] = useState(responsableInicial);
  const [nota, setNota] = useState("");
  const [filas, setFilas] = useState([]);
  const [marcadas, setMarcadas] = useState(new Set());
  const [ocupado, setOcupado] = useState("");
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState(null); // renglón con la ficha existente desplegada
  const [grupo, setGrupo] = useState(""); // filtro de la franja de despacho
  const dialogRef = useRef(null);
  const textoRef = useRef(null);

  useEffect(() => {
    const previous = document.body.style.overflow;
    const opener = document.activeElement;
    const root = document.getElementById("root");
    document.body.style.overflow = "hidden";
    if (root) root.inert = true;
    textoRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
      if (root) root.inert = false;
      if (opener?.isConnected) opener.focus();
    };
  }, []);
  // Escape cierra, salvo mientras se guarda; con texto escrito, se pide confirmar.
  const cerrarRef = useRef(null);
  cerrarRef.current = () => {
    if (ocupado) return;
    if (texto.trim() && !window.confirm("¿Cerrar la ficha rápida? Se pierde la lista escrita.")) return;
    onClose();
  };
  useEffect(() => {
    const onKey = (event) => { if (event.key === "Escape") { event.preventDefault(); cerrarRef.current(); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const cantidad = useMemo(() => renglones(texto), [texto]);
  const resumen = useMemo(() => {
    const nuevas = filas.filter((fila) => fila.estado === "nueva" && marcadas.has(fila.clave)).length;
    const existentes = filas.filter((fila) => fila.estado === "existente" && marcadas.has(fila.clave)).length;
    return { nuevas, existentes, fuera: filas.filter((fila) => ["repetida", "sin_clave"].includes(fila.estado)).length };
  }, [filas, marcadas]);

  const revisar = async (event) => {
    event?.preventDefault();
    if (!cantidad || ocupado) return;
    setOcupado("revisando");
    setError("");
    try {
      const respuesta = await api.fichasRapidas({ texto });
      setFilas(respuesta.filas || []);
      // Un aviso que ya se imprimió no se vuelve a imprimir sin que alguien lo marque.
      setMarcadas(new Set((respuesta.filas || []).filter((fila) => fila.incluir && fila.clave && !fila.ficha?.aviso_impreso).map((fila) => fila.clave)));
      setGrupo("");
      setAbierta(null);
      setPaso("revision");
      requestAnimationFrame(() => dialogRef.current?.querySelector(".cl-rapida-tabla input:not(:disabled)")?.focus());
    } catch (problema) {
      setError(problema.message || "No se pudo revisar la lista.");
    } finally {
      setOcupado("");
    }
  };

  const crear = async (conAvisos) => {
    if (ocupado || !(resumen.nuevas + resumen.existentes)) return;
    setOcupado(conAvisos ? "avisos" : "creando");
    setError("");
    try {
      const respuesta = await api.fichasRapidas({ texto, crear: true, claves: [...marcadas], etapa, responsable, nota });
      if (respuesta.errores?.length && !respuesta.creadas?.length && !respuesta.existentes?.length) {
        throw new Error(respuesta.errores.map((item) => `Renglón ${item.linea}: ${item.motivo}`).join(" "));
      }
      onCreated(respuesta, { conAvisos });
    } catch (problema) {
      setError(problema.message || "No se pudieron crear las fichas.");
      setOcupado("");
    }
  };

  const alternar = (clave) => setMarcadas((actual) => {
    const siguiente = new Set(actual);
    if (siguiente.has(clave)) siguiente.delete(clave); else siguiente.add(clave);
    return siguiente;
  });

  const conteo = useMemo(() => {
    const cuenta = Object.fromEntries(GRUPOS.map((item) => [item.key, 0]));
    filas.forEach((fila) => { cuenta[grupoDe(fila)] += 1; });
    return cuenta;
  }, [filas]);
  const visibles = useMemo(
    () => filas.filter((fila) => !grupo || grupoDe(fila) === grupo)
      .sort((a, b) => ORDEN_GRUPO[grupoDe(a)] - ORDEN_GRUPO[grupoDe(b)] || a.linea - b.linea),
    [filas, grupo]
  );
  const elegibles = visibles.filter((fila) => ["nueva", "existente"].includes(fila.estado));
  const todas = elegibles.length > 0 && elegibles.every((fila) => marcadas.has(fila.clave));
  const algunas = !todas && elegibles.some((fila) => marcadas.has(fila.clave));
  const marcarTodas = () => setMarcadas((actual) => {
    const siguiente = new Set(actual);
    elegibles.forEach((fila) => { if (todas) siguiente.delete(fila.clave); else siguiente.add(fila.clave); });
    return siguiente;
  });

  return createPortal(
    <div className="cl-notice-backdrop cl-lote-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) cerrarRef.current(); }}>
      <section ref={dialogRef} className="cl-notice-editor cl-lote cl-rapida" role="dialog" aria-modal="true" aria-labelledby="cl-rapida-titulo" aria-busy={Boolean(ocupado)}>
        <header>
          <div>
            <h2 id="cl-rapida-titulo">Ficha rápida</h2>
            <p>{paso === "lista" ? "Pega o escribe la lista en papel: una clave catastral o un número de abonado por renglón." : `${plural(filas.length, "renglón revisado", "renglones revisados")} contra los padrones de Aguas y Alcaldía.`}</p>
          </div>
          <button type="button" className="cl-icon-button" onClick={() => cerrarRef.current()} disabled={Boolean(ocupado)} aria-label="Cerrar"><Icon name="close" /></button>
        </header>

        <ol className="cl-rapida-pasos" aria-label="Pasos">
          <li className={paso === "lista" ? "is-actual" : "is-hecho"} aria-current={paso === "lista" ? "step" : undefined}><span>1</span>Lista</li>
          <li className={paso === "revision" ? "is-actual" : ""} aria-current={paso === "revision" ? "step" : undefined}><span>2</span>Revisión</li>
          <li><span>3</span>Lote de avisos</li>
        </ol>

        {paso === "lista" ? (
          <form className="cl-notice-editor-body cl-rapida-lista" onSubmit={revisar} id="cl-rapida-form">
            <label className="cl-rapida-campo cl-rapida-texto">
              <span>Claves o abonados <small>{cantidad ? plural(cantidad, "renglón", "renglones") : "hasta 100 renglones"}</small></span>
              <textarea
                ref={textoRef}
                value={texto}
                onChange={(event) => setTexto(event.target.value)}
                rows={10}
                spellCheck={false}
                placeholder={"25-11-08-03\n89-13-15  casa verde, portón negro\n4314\n14-08-02-07 ab. 5001"}
                onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) revisar(event); }}
              />
              <small className="cl-rapida-ayuda">Lo que escribas después de la clave queda como nota de la ficha. Un número suelto se busca como abonado en el padrón. <kbd>Ctrl</kbd> + <kbd>Enter</kbd> revisa.</small>
            </label>
            <div className="cl-rapida-opciones">
              <div className="cl-rapida-campo">
                <span>Etapa de las fichas nuevas</span>
                <div className="cl-lote-docs cl-rapida-etapas" role="radiogroup" aria-label="Etapa de las fichas nuevas">
                  {ETAPAS.map((item, _index, lista) => (
                    <button
                      key={item.key}
                      type="button"
                      role="radio"
                      aria-checked={etapa === item.key}
                      tabIndex={radioTabIndex(lista.map((opcion) => opcion.key), etapa, item.key)}
                      className={etapa === item.key ? "is-active" : ""}
                      onClick={() => setEtapa(item.key)}
                      onKeyDown={(event) => radioKeys(event, lista.map((opcion) => opcion.key), etapa, setEtapa)}
                    >
                      <strong>{item.label}</strong>
                      <small>{item.detail}</small>
                    </button>
                  ))}
                </div>
              </div>
              <label className="cl-rapida-campo"><span>Responsable del levantamiento</span><input value={responsable} maxLength={180} onChange={(event) => setResponsable(event.target.value)} /></label>
              <label className="cl-rapida-campo"><span>Nota del lote <small>opcional</small></span><input value={nota} maxLength={300} onChange={(event) => setNota(event.target.value)} placeholder="Ej.: Lista de Catastro, oficio 145" /></label>
            </div>
            {error ? <p className="cl-lote-alerta is-error" role="alert"><Icon name="warning" />{error}</p> : null}
          </form>
        ) : (
          <div className="cl-notice-editor-body cl-rapida-revision">
            <div className="cl-rapida-despacho">
              <div className="cl-rapida-barra" aria-hidden="true">
                {GRUPOS.filter((item) => conteo[item.key]).map((item) => (
                  <span key={item.key} className={`is-${item.key}${grupo && grupo !== item.key ? " is-apagado" : ""}`} style={{ flexGrow: conteo[item.key] }} />
                ))}
              </div>
              <div className="cl-rapida-grupos" role="group" aria-label="Filtrar por resultado">
                <button type="button" aria-pressed={!grupo} onClick={() => setGrupo("")}><b>{filas.length}</b>Todas</button>
                {GRUPOS.filter((item) => conteo[item.key]).map((item) => (
                  <button key={item.key} type="button" className={`is-${item.key}`} aria-pressed={grupo === item.key} onClick={() => setGrupo(grupo === item.key ? "" : item.key)}>
                    <b>{conteo[item.key]}</b>{item.label}
                  </button>
                ))}
              </div>
            </div>
            {conteo.registrado || conteo.avisada ? (
              <p className="cl-rapida-nota"><Icon name="warning" />
                {[conteo.registrado ? `${plural(conteo.registrado, "clave ya está", "claves ya están")} en el padrón de Aguas` : "", conteo.avisada ? `${plural(conteo.avisada, "aviso ya se imprimió", "avisos ya se imprimieron")}` : ""].filter(Boolean).join(" y ")}: salen sin marcar. Márcalas solo si corresponde otra ficha o reimprimir.
              </p>
            ) : null}
            <table className="cl-rapida-tabla">
              <thead>
                <tr>
                  <th className="is-check"><input type="checkbox" checked={todas} ref={(nodo) => { if (nodo) nodo.indeterminate = algunas; }} disabled={!elegibles.length} aria-label={grupo ? "Marcar todas las de este grupo" : "Marcar todas"} onChange={marcarTodas} /></th>
                  <th className="is-num">#</th>
                  <th>Clave</th>
                  <th>Propietario · barrio</th>
                  <th>Resultado</th>
                </tr>
              </thead>
              <tbody>
                {visibles.map((fila) => {
                  const [etiqueta, tono] = etiquetaDe(fila);
                  const elegible = ["nueva", "existente"].includes(fila.estado);
                  const id = `cl-rapida-${fila.linea}`;
                  const ficha = fila.estado === "existente" ? fila.ficha : null;
                  const desplegada = Boolean(ficha) && abierta === fila.linea;
                  const alternarFicha = () => setAbierta(desplegada ? null : fila.linea);
                  const plazo = plazoDe(ficha);
                  const impresion = ficha?.aviso_impreso ? `Aviso impreso el ${fechaDia(ficha.aviso_impreso)}` : ficha?.ficha_impresa ? `Ficha impresa el ${fechaDia(ficha.ficha_impresa)} · aviso sin imprimir` : ficha ? "Sin imprimir" : "";
                  return (
                    <Fragment key={fila.linea}>
                    <tr
                      className={`${elegible && !marcadas.has(fila.clave) ? "is-fuera" : ""} ${elegible ? "" : "is-inerte"} ${ficha ? "con-ficha" : ""} ${desplegada ? "is-desplegada" : ""}`.trim()}
                      onDoubleClick={ficha ? alternarFicha : undefined}
                      onMouseDown={ficha ? (event) => { if (event.detail > 1) event.preventDefault(); } : undefined}
                    >
                      <td className="is-check">{elegible ? <input id={id} type="checkbox" checked={marcadas.has(fila.clave)} onChange={() => alternar(fila.clave)} /> : null}</td>
                      <td className="is-num">{fila.linea}</td>
                      <td>
                        <label htmlFor={id} className="cl-rapida-clave">{fila.clave || <span className="cl-rapida-escrito">{fila.texto}</span>}</label>
                        {fila.origen === "abonado" && fila.clave ? <small>por abonado {fila.abonado}</small> : fila.abonado ? <small>abonado {fila.abonado}</small> : null}
                      </td>
                      <td>
                        <strong>{fila.nombre || (fila.clave && elegible ? "Sin propietario en Alcaldía" : "")}</strong>
                        <small>{[fila.barrio, fila.nota && `“${fila.nota}”`].filter(Boolean).join(" · ")}</small>
                      </td>
                      <td>
                        <div className="cl-rapida-resultado">
                          <div>
                            <span className={`cl-rapida-estado ${tono}`}>{etiqueta}{fila.estado === "existente" && fila.ficha_etapa ? ` · ${ETAPA_FICHA[fila.ficha_etapa] || fila.ficha_etapa}` : ""}</span>
                            {ficha ? <>
                              <small className="cl-rapida-impresion">#{ficha.id} · {impresion}</small>
                              {plazo ? <small className={`cl-rapida-plazo ${plazo.tono}`}>{plazo.texto}</small> : null}
                            </> : <small>{fila.motivo}</small>}
                          </div>
                          {ficha ? <button type="button" className="cl-rapida-ver" aria-expanded={desplegada} aria-controls={`${id}-ficha`} aria-label={desplegada ? `Ocultar la ficha #${ficha.id}` : `Ver la ficha #${ficha.id}`} title={desplegada ? "Ocultar ficha" : "Ver ficha (o doble clic en la fila)"} onClick={alternarFicha}>
                            <Icon name="chevronDown" />
                          </button> : null}
                        </div>
                      </td>
                    </tr>
                    {desplegada ? (
                      <tr className="cl-rapida-detalle" id={`${id}-ficha`}>
                        <td />
                        <td colSpan={4}>
                          <dl>
                            <div><dt>Ficha</dt><dd>#{ficha.id} · {ETAPA_FICHA[ficha.etapa] || ficha.etapa}</dd></div>
                            <div><dt>Creada</dt><dd>{fechaHora(ficha.creada) || "—"}</dd></div>
                            <div className={ficha.ficha_impresa ? "is-hecho" : "is-pendiente"}><dt>Ficha impresa</dt><dd>{ficha.ficha_impresa ? fechaHora(ficha.ficha_impresa) : "Todavía no"}</dd></div>
                            <div className={ficha.aviso_impreso ? "is-hecho" : "is-pendiente"}><dt>Aviso impreso</dt><dd>{ficha.aviso_impreso ? fechaHora(ficha.aviso_impreso) : "Todavía no"}</dd></div>
                            {ficha.fecha_aviso ? <div><dt>Fecha del aviso</dt><dd>{fechaDia(ficha.fecha_aviso)}</dd></div> : null}
                            {ficha.fecha_limite_aviso ? <div className={plazo?.tono}><dt>Plazo vence</dt><dd>{fechaDia(ficha.fecha_limite_aviso)}</dd></div> : null}
                          </dl>
                          {ficha.comentarios ? <p>“{ficha.comentarios}”</p> : null}
                        </td>
                      </tr>
                    ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
            {error ? <p className="cl-lote-alerta is-error" role="alert"><Icon name="warning" />{error}</p> : null}
          </div>
        )}

        <footer>
          <div className="cl-lote-resumen" aria-live="polite">
            {paso === "lista"
              ? <span>{ocupado ? "Revisando contra los padrones…" : `Fichas nuevas en «${ETAPAS.find((item) => item.key === etapa)?.label}»`}</span>
              : <span>{ocupado === "creando" || ocupado === "avisos" ? "Creando fichas…" : <><strong>{plural(resumen.nuevas, "ficha nueva", "fichas nuevas")}</strong>{resumen.existentes ? ` + ${plural(resumen.existentes, "existente", "existentes")}` : ""} al lote de avisos</>}</span>}
          </div>
          <div>
            {paso === "lista" ? (
              <>
                <button type="button" className="cl-secondary" onClick={() => cerrarRef.current()} disabled={Boolean(ocupado)}>Cancelar</button>
                <button type="submit" form="cl-rapida-form" className="cl-primary" disabled={!cantidad || Boolean(ocupado)}>
                  <Icon name="search" />{ocupado ? "Revisando…" : cantidad ? `Revisar ${plural(cantidad, "renglón", "renglones")}` : "Revisar"}
                </button>
              </>
            ) : (
              <>
                <button type="button" className="cl-secondary" onClick={() => { setPaso("lista"); setError(""); }} disabled={Boolean(ocupado)}><Icon name="arrowLeft" />Lista</button>
                <button type="button" className="cl-secondary cl-rapida-solo" onClick={() => crear(false)} disabled={Boolean(ocupado) || !resumen.nuevas} title={resumen.nuevas ? "Crea las fichas nuevas sin abrir el lote de avisos" : "No hay fichas nuevas marcadas"}>Solo crear fichas</button>
                <button type="button" className="cl-primary" onClick={() => crear(true)} disabled={Boolean(ocupado) || !(resumen.nuevas + resumen.existentes)}>
                  <Icon name="print" />{ocupado === "avisos" ? "Creando…" : resumen.nuevas ? "Crear y preparar avisos" : "Preparar avisos"}
                </button>
              </>
            )}
          </div>
        </footer>
      </section>
    </div>,
    document.body
  );
}
