import { useEffect, useMemo, useRef, useState } from "react";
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
const renglones = (texto) => texto.split(/\r?\n/).filter((linea) => linea.trim()).length;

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
      setMarcadas(new Set((respuesta.filas || []).filter((fila) => fila.incluir && fila.clave).map((fila) => fila.clave)));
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

  const elegibles = filas.filter((fila) => ["nueva", "existente"].includes(fila.estado));
  const todas = elegibles.length > 0 && elegibles.every((fila) => marcadas.has(fila.clave));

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
          <li><span>3</span>Avisos</li>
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
            <dl className="cl-rapida-cifras">
              <div><dt>Fichas nuevas</dt><dd>{resumen.nuevas.toLocaleString("es-HN")}</dd></div>
              <div><dt>Ya tenían ficha</dt><dd>{resumen.existentes.toLocaleString("es-HN")}</dd></div>
              <div className={resumen.fuera ? "is-aviso" : ""}><dt>Quedan fuera</dt><dd>{resumen.fuera.toLocaleString("es-HN")}</dd></div>
            </dl>
            {filas.some((fila) => fila.estado === "nueva" && fila.dictamen === "registrado" && !marcadas.has(fila.clave)) ? (
              <p className="cl-lote-nota"><Icon name="warning" />Las claves que ya están en el padrón de Aguas salen sin marcar. Márcalas solo si la ficha es por un servicio que no tienen.</p>
            ) : null}
            <table className="cl-rapida-tabla">
              <thead>
                <tr>
                  <th className="is-check"><input type="checkbox" checked={todas} disabled={!elegibles.length} aria-label="Marcar todas" onChange={() => setMarcadas(todas ? new Set() : new Set(elegibles.map((fila) => fila.clave)))} /></th>
                  <th className="is-num">#</th>
                  <th>Clave</th>
                  <th>Propietario · barrio</th>
                  <th>Padrones</th>
                </tr>
              </thead>
              <tbody>
                {filas.map((fila) => {
                  const [etiqueta, tono] = etiquetaDe(fila);
                  const elegible = ["nueva", "existente"].includes(fila.estado);
                  const id = `cl-rapida-${fila.linea}`;
                  return (
                    <tr key={fila.linea} className={`${elegible && !marcadas.has(fila.clave) ? "is-fuera" : ""} ${elegible ? "" : "is-inerte"}`.trim()}>
                      <td className="is-check">{elegible ? <input id={id} type="checkbox" checked={marcadas.has(fila.clave)} onChange={() => alternar(fila.clave)} /> : null}</td>
                      <td className="is-num">{fila.linea}</td>
                      <td>
                        <label htmlFor={id} className="cl-rapida-clave">{fila.clave || <span className="cl-rapida-escrito">{fila.texto}</span>}</label>
                        {fila.origen === "abonado" && fila.clave ? <small>por abonado {fila.abonado}</small> : fila.abonado ? <small>abonado {fila.abonado}</small> : null}
                      </td>
                      <td>
                        <strong>{fila.nombre || (fila.clave ? "Sin propietario en Alcaldía" : "")}</strong>
                        <small>{[fila.barrio, fila.nota && `“${fila.nota}”`].filter(Boolean).join(" · ")}</small>
                      </td>
                      <td>
                        <span className={`cl-rapida-estado ${tono}`}>{etiqueta}{fila.estado === "existente" && fila.ficha_etapa ? ` · ${ETAPA_FICHA[fila.ficha_etapa] || fila.ficha_etapa}` : ""}</span>
                        <small>{fila.motivo}</small>
                      </td>
                    </tr>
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
                <button type="button" className="cl-secondary" onClick={() => crear(false)} disabled={Boolean(ocupado) || !resumen.nuevas}>Solo crear</button>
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
