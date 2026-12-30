import { Check, Send, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import "./difusionDialog.css";

const LARGO = 1000;
const fecha = new Intl.DateTimeFormat("es-HN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "America/Tegucigalpa" });
const leer = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.message || data.error || "No se pudo completar. Inténtalo de nuevo.");
  return data;
};

// Un mensaje de administración para todo el equipo, con quién lo leyó.
export function DifusionDialog({ apiFetch, onClose }) {
  const dialogo = useRef(null);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  const [datos, setDatos] = useState(null);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [enviados, setEnviados] = useState(0);
  const [error, setError] = useState("");

  const cargar = () => {
    setError("");
    api.current("/profile/difusion").then(leer).then(setDatos).catch((fallo) => setError(fallo.message));
  };
  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    elemento.querySelector("textarea").focus();
    cargar();
    return () => elemento.close();
  }, []);

  const total = datos?.tecnicos.length || 0;
  const sinAvisos = datos?.tecnicos.filter((fila) => !fila.con_avisos) || [];
  const enviar = async (event) => {
    event.preventDefault();
    if (enviando || texto.trim().length < 3 || !total) return;
    setEnviando(true);
    setError("");
    setEnviados(0);
    try {
      const nuevo = await leer(await api.current("/profile/difusion", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body: texto })
      }));
      setDatos(nuevo);
      setEnviados(nuevo.enviados);
      setTexto("");
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setEnviando(false);
    }
  };
  // Con un mensaje a medio escribir, tocar fuera no lo pierde.
  const tocarFuera = (event) => { if (event.target === event.currentTarget && !texto.trim()) onClose(); };

  return createPortal(
    <dialog ref={dialogo} className="dif" aria-labelledby="dif-titulo" onClick={tocarFuera} onCancel={(event) => { event.preventDefault(); if (!enviando) onClose(); }}>
      <article>
        <header>
          <h2 id="dif-titulo">Mensaje a todo el equipo</h2>
          <button type="button" className="dif-cerrar" onClick={onClose} aria-label="Cerrar"><X size={19} /></button>
        </header>
        <form onSubmit={enviar}>
          <label htmlFor="dif-texto">Les llega a todos los perfiles: a la campana y a los teléfonos con avisos activos.</label>
          <textarea id="dif-texto" rows={4} maxLength={LARGO} value={texto} placeholder="Por ejemplo: mañana reunión a las 7:00 a. m. en la oficina." onChange={(event) => { setTexto(event.target.value); setEnviados(0); }} />
          {LARGO - texto.length <= 150 ? <small>Quedan {LARGO - texto.length} caracteres</small> : null}
          {error ? <p className="dif-error" role="alert">{error}{datos ? null : <button type="button" onClick={cargar}>Reintentar</button>}</p> : null}
          {enviados ? <p className="dif-listo" role="status"><Check size={16} />Enviado a {enviados} {enviados === 1 ? "persona" : "personas"}</p> : null}
          <button type="submit" className="dif-enviar" disabled={enviando || texto.trim().length < 3 || !total}>
            <Send size={16} />{enviando ? "Enviando…" : total ? `Enviar a ${total} ${total === 1 ? "persona" : "personas"}` : datos ? "No hay otras personas activas" : "Enviar"}
          </button>
          {sinAvisos.length ? <details><summary>{sinAvisos.length} de {total} sin avisos en el teléfono: lo verán al abrir la app</summary><p>{sinAvisos.map((fila) => fila.nombre).join(", ")}</p></details> : null}
        </form>
        {datos?.recientes.length ? <section>
          <h3>Últimos mensajes</h3>
          <ul>{datos.recientes.map((fila) => <li key={fila.id}>
            <p>{fila.body}</p>
            <small>{fila.autor} · {fecha.format(new Date(fila.created_at))}</small>
            {fila.faltan.length
              ? <details><summary>Lo leyeron {fila.leidos} de {fila.destinatarios}</summary><p>Faltan: {fila.faltan.join(", ")}</p></details>
              : <small className="dif-todos">Lo leyeron todos</small>}
          </li>)}</ul>
        </section> : null}
      </article>
    </dialog>,
    document.body
  );
}
