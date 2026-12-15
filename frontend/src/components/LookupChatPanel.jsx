import { useEffect, useMemo, useRef, useState } from "react";
import { BUSQUEDA_EVENTO, tomarBusquedaPendiente } from "../utils/busquedaGlobal";
import { Icon } from "./Icon";
import { isLookupQueryReady } from "../utils/claveAndLookup";
import {
  buildLookupChatResponse,
  buildLookupErrorResponse,
  buildLookupPrintMarkup,
  moveLookupPrintItem,
  parseLookupChatMessage
} from "../utils/lookupChat";
import { printDocument } from "../utils/printDocument";

const suggestions = [
  { label: "Buscar una clave", example: "10-10-10-10", query: "buscar clave 10-10-10-10" },
  { label: "Consultar abonado", example: "Abonado 16523", query: "abonado 16523" },
  { label: "Revisar un saldo", example: "Nombre o abonado", query: "saldo de Juan Perez" },
  {
    label: "Comparar padrones",
    example: "Alcaldía vs. Aguas",
    query: "esta clave esta en alcaldia pero no en aguas 10-10-10-10"
  }
];

const buildId = () => `${Date.now()}-${Math.random().toString(36).slice(2)}`;

const modeLabel = {
  clave: "clave catastral",
  abonado: "número de abonado",
  nombre: "nombre"
};

const intentLabel = {
  balance: "saldo y servicios",
  services: "servicios disponibles",
  municipal_check: "comparación con Alcaldía",
  missing_in_aguas: "Alcaldía vs. Aguas",
  general: "consulta general"
};

import ExpedienteClave from "./ExpedienteClave";
function LookupChatPanel({ apiFetch, padronMeta }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const [printSelection, setPrintSelection] = useState([]);
  const [draggedPrintId, setDraggedPrintId] = useState(null);
  const messagesRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    messagesRef.current?.scrollTo({
      top: messagesRef.current.scrollHeight,
      behavior: "smooth"
    });
  }, [messages, loading]);

  const padronCacheKey = useMemo(() => encodeURIComponent(padronMeta?.updated_at || Date.now()), [padronMeta?.updated_at]);
  const liveMeta = useMemo(() => parseLookupChatMessage(input), [input]);
  const livePreview = useMemo(() => {
    const text = input.trim();
    if (!text) return null;
    if (!liveMeta.mode || !liveMeta.query) {
      return {
        tone: "thinking",
        title: "Interpretando en tiempo real",
        text: "Todavía necesito detectar si buscas por clave, abonado o nombre."
      };
    }
    const ready = isLookupQueryReady(liveMeta.query, liveMeta.mode);
    return {
      tone: ready ? "ready" : "thinking",
      title: ready ? "Listo para consultar" : "Falta un poco más de información",
      text: `Entiendo: buscar por ${modeLabel[liveMeta.mode] || liveMeta.mode} "${liveMeta.query}" para ${
        intentLabel[liveMeta.intent] || "consulta general"
      }.`
    };
  }, [input, liveMeta]);

  const runLookup = async (queryMeta) => {
    const field = queryMeta.mode === "nombre" ? "nombre" : queryMeta.mode === "abonado" ? "abonado" : "clave";
    const aguasResponse = await apiFetch(
      `/claves/search?clave=${encodeURIComponent(queryMeta.query)}&field=${encodeURIComponent(field)}&_padron=${padronCacheKey}`
    );
    const aguas = await aguasResponse.json();

    if (!aguasResponse.ok) {
      throw new Error(aguas.message || "No fue posible consultar el padrón de Aguas.");
    }

    let alcaldia = null;
    if (queryMeta.mode === "clave" || ["municipal_check", "missing_in_aguas"].includes(queryMeta.intent)) {
      const alcaldiaField = queryMeta.mode === "clave" ? "clave" : "texto";
      const alcaldiaResponse = await apiFetch(
        `/claves/alcaldia/search?field=${encodeURIComponent(alcaldiaField)}&clave=${encodeURIComponent(
          queryMeta.query
        )}&_padron=${padronCacheKey}`
      );
      alcaldia = await alcaldiaResponse.json();
      if (!alcaldiaResponse.ok) {
        alcaldia = { ok: false, exists: false, matches: [] };
      }
    }

    return { aguas, alcaldia };
  };

  const submitMessage = async (rawText = input) => {
    const text = String(rawText || "").trim();
    if (!text || loading) return;

    const queryMeta = parseLookupChatMessage(text);
    const userMessage = { id: buildId(), role: "user", text };
    setMessages((current) => [...current, userMessage]);
    setInput("");

    if (!queryMeta.mode || !queryMeta.query || !isLookupQueryReady(queryMeta.query, queryMeta.mode)) {
      setMessages((current) => [
        ...current,
        {
          id: buildId(),
          role: "assistant",
          tone: "warning",
          text:
            "No pude identificar la búsqueda. Escribe una clave, un número de abonado o el nombre completo de una persona."
        }
      ]);
      return;
    }

    const loadingId = buildId();
    setLoading(true);
    setMessages((current) => [
      ...current,
      {
        id: loadingId,
        role: "assistant",
        tone: "loading",
        text: `Voy a buscar ${queryMeta.query}.`
      }
    ]);

    try {
      const result = await runLookup(queryMeta);
      const response = buildLookupChatResponse(result, queryMeta);
      setMessages((current) =>
        current.map((message) =>
          message.id === loadingId
            ? {
                ...message,
                tone: response.tone,
                title: response.title,
                text: response.text,
                cards: response.cards,
                claveConsultada:queryMeta.mode==="clave"?queryMeta.query:"",
                actions: response.actions
              }
            : message
        )
      );
    } catch (error) {
      const response = buildLookupErrorResponse(error, queryMeta);
      setMessages((current) =>
        current.map((message) =>
          message.id === loadingId
            ? { ...message, tone: response.tone, title: response.title, text: response.text,claveConsultada:queryMeta.mode==="clave"?queryMeta.query:"" }
            : message
        )
      );
    } finally {
      setLoading(false);
    }
  };

  // Lo que se escribió en el buscador de la barra superior llega aquí: al abrir
  // la pantalla (pendiente) o, si ya estaba abierta, por el evento.
  const submitRef = useRef(submitMessage);
  submitRef.current = submitMessage;
  useEffect(() => {
    const pendiente = tomarBusquedaPendiente();
    if (pendiente) submitRef.current(pendiente);
    const alPedir = () => {
      const texto = tomarBusquedaPendiente();
      if (texto) submitRef.current(texto);
    };
    window.addEventListener(BUSQUEDA_EVENTO, alPedir);
    return () => window.removeEventListener(BUSQUEDA_EVENTO, alPedir);
  }, []);

  const handleSubmit = (event) => {
    event.preventDefault();
    submitMessage();
  };

  const handleAction = async (action, card) => {
    if (!navigator.clipboard) return;
    const clave = card?.fields?.find((field) => field.label === "Clave catastral")?.value;
    const abonado = card?.fields?.find((field) => field.label === "Número de abonado")?.value;
    const value = action === "Copiar clave" ? clave : abonado;
    if (!value) return;
    await navigator.clipboard.writeText(String(value));
    setCopyStatus(action === "Copiar clave" ? "Clave copiada" : "Número de abonado copiado");
  };

  const handlePrintResults = async (message) => {
    const cards = message.cards || [];
    if (!cards.length) return;

    await printDocument(
      message.title || "Resultados de búsqueda",
      buildLookupPrintMarkup(message),
      { bodyClassName: "lookup-chat-print-body", pageSize: "Letter portrait", pageMargin: "10mm" }
    );
  };

  const togglePrintCard = (message, card, index) => {
    const id = `${message.id}:${index}`;
    setPrintSelection((current) =>
      current.some((item) => item.id === id)
        ? current.filter((item) => item.id !== id)
        : [...current, { id, status: card.status, tone: card.tone, fields: card.fields }]
    );
  };

  const movePrintCard = (fromIndex, toIndex) => {
    setPrintSelection((current) => moveLookupPrintItem(current, fromIndex, toIndex));
  };

  const handlePrintSelection = async () => {
    if (!printSelection.length) return;
    await printDocument(
      "Resultados seleccionados",
      buildLookupPrintMarkup({
        title: "Resultados seleccionados",
        text: `${printSelection.length} consultas organizadas para impresión.`,
        cards: printSelection
      }),
      { bodyClassName: "lookup-chat-print-body", pageSize: "Letter portrait", pageMargin: "10mm" }
    );
  };

  const startNewLookup = () => {
    setMessages([]);
    setInput("");
    setCopyStatus("");
    setPrintSelection([]);
    inputRef.current?.focus();
  };

  return (
    <section className={`lookup-chat ${messages.length ? "has-messages" : ""}`}>
      <div className="lookup-chat-shell">
        <div className="lookup-chat-hero">
          <span className="lookup-chat-hero-icon"><Icon name="search" /></span>
          <div>
            <span className="lookup-chat-kicker">Consulta inteligente</span>
            <h3>¿Qué deseas consultar?</h3>
            <p>Busca por clave, abonado o nombre y compara Catastro con el padrón de Aguas.</p>
          </div>
        </div>

        {messages.length ? (
          <div className="lookup-chat-top-actions">
            <div>
              <strong>{printSelection.length ? `${printSelection.length} seleccionados` : "Resultados en pantalla"}</strong>
              <span>{printSelection.length ? "Acomódalos abajo antes de imprimir" : "Usa + para preparar una hoja"}</span>
            </div>
            <div>
              {printSelection.length ? (
                <button type="button" className="is-primary" onClick={handlePrintSelection}><Icon name="print" /> Imprimir seleccionados</button>
              ) : null}
              <button type="button" onClick={startNewLookup}>× Limpiar pantalla</button>
            </div>
          </div>
        ) : null}

        {printSelection.length ? (
          <section className="lookup-chat-print-tray" aria-label="Resultados seleccionados para imprimir">
            <div className="lookup-chat-print-tray-list">
              {printSelection.map((item, index) => {
                const clave = item.fields.find((field) => field.label === "Clave catastral")?.value;
                const abonado = item.fields.find((field) => field.label === "Número de abonado")?.value;
                return (
                  <article
                    key={item.id}
                    className={`lookup-chat-print-chip ${draggedPrintId === item.id ? "is-dragging" : ""}`}
                    draggable
                    onDragStart={(event) => {
                      event.dataTransfer.effectAllowed = "move";
                      event.dataTransfer.setData("text/plain", item.id);
                      setDraggedPrintId(item.id);
                    }}
                    onDragEnd={() => setDraggedPrintId(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      const fromIndex = printSelection.findIndex(({ id }) => id === event.dataTransfer.getData("text/plain"));
                      movePrintCard(fromIndex, index);
                      setDraggedPrintId(null);
                    }}
                  >
                    <span className="lookup-chat-print-chip-grip" aria-hidden="true">⋮⋮</span>
                    <span><small>{item.status}</small><strong>{clave || abonado || `Resultado ${index + 1}`}</strong></span>
                    <div>
                      <button type="button" onClick={() => movePrintCard(index, index - 1)} disabled={!index} aria-label="Mover a la izquierda"><Icon name="arrowLeft" /></button>
                      <button type="button" onClick={() => movePrintCard(index, index + 1)} disabled={index === printSelection.length - 1} aria-label="Mover a la derecha"><Icon name="arrowRight" /></button>
                      <button type="button" onClick={() => setPrintSelection((current) => current.filter(({ id }) => id !== item.id))} aria-label="Quitar de la hoja">×</button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ) : null}

        {messages.length ? (
          <div ref={messagesRef} className="lookup-chat-messages" role="log" aria-live="polite">
            {messages.map((message) => (
              <article key={message.id} className={`lookup-chat-message is-${message.role}`}>
                <div className={`lookup-chat-bubble ${message.tone ? `is-${message.tone}` : ""}`}>
                  {message.title ? (
                    <div className="lookup-chat-message-head">
                      <strong className="lookup-chat-message-title">{message.title}</strong>
                      {message.cards?.length ? (
                        <button type="button" className="lookup-chat-print" onClick={() => handlePrintResults(message)}>
                          <Icon name="print" /> Imprimir resultados
                        </button>
                      ) : null}
                    </div>
                  ) : null}
                  <p>{message.text}</p>
                  {message.claveConsultada && <ExpedienteClave clave={message.claveConsultada} apiFetch={apiFetch}/>}
                  {message.tone === "loading" ? <span className="lookup-chat-loading">Consultando<span>...</span></span> : null}
                  {message.cards?.length ? (
                    <div className="lookup-chat-result-list">
                      {message.cards.map((card, index) => (
                        <div key={`${card.status}-${index}`} className={`lookup-chat-result-card is-${card.tone || "neutral"}`}>
                          <div className="lookup-chat-result-card-head">
                            <span className="lookup-chat-status-badge">{card.status}</span>
                            <button
                              type="button"
                              className={`lookup-chat-add-print ${printSelection.some((item) => item.id === `${message.id}:${index}`) ? "is-selected" : ""}`}
                              onClick={() => togglePrintCard(message, card, index)}
                              aria-label={printSelection.some((item) => item.id === `${message.id}:${index}`) ? "Quitar de la hoja" : "Agregar a la hoja"}
                            >
                              <Icon name={printSelection.some((item) => item.id === `${message.id}:${index}`) ? "success" : "plus"} />
                              {printSelection.some((item) => item.id === `${message.id}:${index}`) ? "Agregado" : "Agregar"}
                            </button>
                          </div>
                          <div className="lookup-chat-result-grid">
                            {card.fields.map((field) => (
                              <div key={`${field.label}-${field.value}`}>
                                <span>{field.label}</span>
                                <strong>{field.value || "--"}</strong>
                              </div>
                            ))}
                          </div>
                          {card.fields.filter(f=>f.label==="Clave catastral" && f.value!==message.claveConsultada).map(f=>
                            <ExpedienteClave key={f.value} clave={f.value} apiFetch={apiFetch} automatico={!message.claveConsultada && message.cards.length===1}/>)}
                          {message.actions?.length ? (
                            <div className="lookup-chat-actions">
                              {message.actions.map((action) => (
                                <button key={action} type="button" onClick={() => handleAction(action, card)}>
                                  <Icon name="copy" /> {action}
                                </button>
                              ))}
                            </div>
                          ) : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="lookup-chat-suggestions" aria-label="Consultas de ejemplo">
            {suggestions.map((suggestion) => (
              <button
                key={suggestion.label}
                type="button"
                className="lookup-chat-suggestion-button"
                onClick={() => submitMessage(suggestion.query)}
                disabled={loading}
              >
                <Icon name="search" />
                <span><strong>{suggestion.label}</strong><small>{suggestion.example}</small></span>
                <Icon name="arrowRight" />
              </button>
            ))}
          </div>
        )}

        {livePreview ? (
          <div className={`lookup-chat-live is-${livePreview.tone}`} aria-live="polite">
            <Icon name={livePreview.tone === "ready" ? "success" : "activity"} />
            <span><strong>{livePreview.title}</strong>{livePreview.text}</span>
          </div>
        ) : null}

        <form className="lookup-chat-input-row" onSubmit={handleSubmit}>
          <button type="button" className="lookup-chat-plus" aria-label="Nueva consulta" title="Nueva consulta" onClick={startNewLookup} disabled={loading}>
            <Icon name="plus" />
          </button>
          <input
            ref={inputRef}
            className="lookup-chat-input"
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Escribe una clave, abonado o nombre…"
            aria-label="Consulta de clave, abonado o nombre"
            autoComplete="off"
            disabled={loading}
          />
          <span className="lookup-chat-mode">Padrón + Catastro</span>
          <button type="submit" className="lookup-chat-send" disabled={loading || !input.trim()} aria-label="Consultar">
            <Icon name="search" />
          </button>
        </form>
        <span className="lookup-chat-feedback" aria-live="polite">{copyStatus}</span>
      </div>
    </section>
  );
}

export default LookupChatPanel;
