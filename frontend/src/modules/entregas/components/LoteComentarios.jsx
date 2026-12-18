import { useState } from "react";
import { MessageSquareText, Send } from "lucide-react";

// Conversación sobre un lote entre el supervisor (o la oficina) y el técnico. Cada
// comentario llega a la campana y al teléfono de los demás de la conversación.
const MAX = 600;
const hora = new Intl.DateTimeFormat("es-HN", { timeZone: "America/Tegucigalpa", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const cuando = (valor) => {
  const fecha = new Date(valor);
  return Number.isNaN(fecha.getTime()) ? "" : hora.format(fecha);
};

export default function LoteComentarios({ lote, api, notify, usuarioId }) {
  const [comentarios, setComentarios] = useState(lote.comentarios || []);
  const [texto, setTexto] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const puede = Boolean(lote.puede_comentar);
  const largo = texto.trim().length;

  const enviar = async () => {
    if (largo < 2 || enviando) return;
    setEnviando(true);
    setError("");
    try {
      const respuesta = await api.comentarLote(lote.id, texto);
      setComentarios(respuesta.comentarios || []);
      setTexto("");
      notify?.(respuesta.avisados ? "Comentario enviado." : "Comentario guardado. Nadie más lo recibe todavía: el técnico no tiene usuario en la app.");
    } catch (fallo) {
      setError(fallo.message || "No se pudo enviar el comentario.");
    } finally {
      setEnviando(false);
    }
  };

  if (!puede && !comentarios.length) return null;
  return (
    <section className="ent-card ent-lote-comentarios" aria-labelledby={`ent-coment-${lote.id}`}>
      <div className="ent-card-head">
        <h3 id={`ent-coment-${lote.id}`}><MessageSquareText size={17} aria-hidden="true" /> Comentarios</h3>
        {comentarios.length ? <span>{comentarios.length}</span> : null}
      </div>
      {comentarios.length ? (
        <ol className="ent-coment-lista">
          {comentarios.map((item) => (
            <li key={item.id} className={Number(item.autor_user_id) === Number(usuarioId) ? "is-propio" : undefined}>
              <p className="ent-coment-meta"><strong>{item.autor_nombre}</strong><time dateTime={item.created_at}>{cuando(item.created_at)}</time></p>
              <p className="ent-coment-texto">{item.texto}</p>
            </li>
          ))}
        </ol>
      ) : (
        <p className="ent-coment-vacio">Todavía no hay comentarios. Escribe qué salió bien, qué falta o qué corregir: le llega al técnico en la campana.</p>
      )}
      {puede ? (
        <form className="ent-coment-form" onSubmit={(event) => { event.preventDefault(); enviar(); }}>
          <label className="sr-only" htmlFor={`ent-coment-texto-${lote.id}`}>Comentario sobre el lote</label>
          <textarea
            id={`ent-coment-texto-${lote.id}`}
            rows={2}
            maxLength={MAX}
            value={texto}
            placeholder="Escribe un comentario sobre este lote"
            onChange={(event) => setTexto(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) { event.preventDefault(); enviar(); } }}
          />
          <div className="ent-coment-acciones">
            <small aria-live="polite">{error ? <span className="ent-coment-error">{error}</span> : largo > MAX - 100 ? `Quedan ${MAX - texto.length} caracteres` : "Le llega al técnico y a quienes ya comentaron."}</small>
            <button type="submit" className="cl-primary" disabled={largo < 2 || enviando}><Send size={15} aria-hidden="true" />{enviando ? "Enviando…" : "Enviar"}</button>
          </div>
        </form>
      ) : null}
    </section>
  );
}
