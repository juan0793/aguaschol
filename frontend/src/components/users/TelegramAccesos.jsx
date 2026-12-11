import { useEffect, useState } from "react";
import { Icon } from "../Icon";
import { Avatar, FalloDeCarga, Hoja, Lista, MantenerParaEliminar } from "./piezas";
import TelegramConsultas from "./TelegramConsultas";
import { agruparChats, momentoCorto } from "./usuariosDatos";

const ESTADO = {
  allowed: { titulo: "Autorizado" },
  pending: { titulo: "Espera autorización", texto: "Escribió al bot y todavía no recibe respuestas." },
  revoked: { titulo: "Sin acceso", texto: "El bot ya no le responde." }
};
const nombreDe = (chat) => chat.display_name || (chat.username ? `@${chat.username}` : "Chat de Telegram");

/** Chats del bot. Se cargan una vez para que la pestaña avise si alguien espera autorización. */
export function useChatsTelegram({ apiFetch, showAlert }) {
  const [chats, setChats] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(null);

  const pedir = async (ruta, opciones, problema) => {
    const respuesta = await apiFetch(ruta, opciones);
    const cuerpo = await respuesta.json();
    if (!respuesta.ok) throw new Error(cuerpo.message || problema);
    return cuerpo;
  };
  const cargar = async () => {
    try {
      const lista = await pedir("/users/telegram-chats", undefined, "No se pudieron cargar los accesos de Telegram.");
      setChats(Array.isArray(lista) ? lista : []);
      setError("");
    } catch (fallo) {
      setError(fallo.message);
    } finally {
      setCargando(false);
    }
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { cargar(); }, []);

  // Cada acción deja su fila ocupada y avisa el resultado. Devuelve false si falló.
  const hacer = async (id, accion) => {
    setOcupado(id);
    try {
      return await accion();
    } catch (error) {
      showAlert(error.message);
      return false;
    } finally {
      setOcupado(null);
    }
  };
  const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

  const agregar = (datos) => hacer("nuevo", async () => {
    const nuevo = await pedir("/users/telegram-chats", json("POST", datos), "No se pudo autorizar el chat.");
    showAlert("Chat de Telegram autorizado.");
    await cargar();
    return nuevo;
  });
  const cambiarEstado = (chat, status) => hacer(chat.id, async () => {
    const cambiado = await pedir(`/users/telegram-chats/${chat.id}`, json("PATCH", { status }), "No se pudo actualizar el acceso.");
    setChats((actual) => actual.map((item) => (item.id === cambiado.id ? cambiado : item)));
    showAlert(status === "allowed" ? "Acceso de Telegram autorizado." : "Acceso de Telegram revocado.");
    return true;
  });
  const eliminar = (chat) => hacer(chat.id, async () => {
    await pedir(`/users/telegram-chats/${chat.id}`, { method: "DELETE" }, "No se pudo eliminar el chat.");
    setChats((actual) => actual.filter((item) => item.id !== chat.id));
    showAlert("Chat eliminado. Si vuelve a escribir, aparecerá como solicitud pendiente.");
    return true;
  });

  return { chats, cargando, error, ocupado, cargar, agregar, cambiarEstado, eliminar, pendientes: chats.filter((chat) => chat.status === "pending").length };
}

function NuevoChat({ ocupado, onAutorizar, onCancelar }) {
  const [form, setForm] = useState({ chat_id: "", display_name: "" });
  const cambiar = (event) => setForm((actual) => ({ ...actual, [event.target.name]: event.target.value }));
  return (
    <Hoja
      clave="nuevo"
      etiqueta="Autorizar chat"
      volver="Chats"
      onVolver={onCancelar}
      avatar={<Avatar nombre={form.display_name} icono="telegram" grande />}
      identidad={<><h2>{form.display_name.trim() || "Autorizar chat"}</h2><p>{form.chat_id.trim() ? `ID ${form.chat_id.trim()}` : "Podrá consultar el padrón desde Telegram al instante."}</p></>}
    >
      <form className="us-alta" onSubmit={(event) => { event.preventDefault(); onAutorizar(form); }}>
        <div className="us-alta-datos">
          <div className="us-campo">
            <label htmlFor="us-chat-id">ID del chat</label>
            <input id="us-chat-id" className="us-in" name="chat_id" inputMode="numeric" value={form.chat_id} onChange={cambiar} placeholder="Ej. 123456789" autoComplete="off" autoFocus required />
            <p>Si la persona ya le escribió al bot, no hace falta: aparece sola en la lista.</p>
          </div>
          <div className="us-campo">
            <label htmlFor="us-chat-nombre">Nombre</label>
            <input id="us-chat-nombre" className="us-in" name="display_name" value={form.display_name} onChange={cambiar} placeholder="Ej. Supervisor de campo" autoComplete="off" />
            <p>Para reconocerla en la lista y en las consultas.</p>
          </div>
        </div>
        <div className="us-alta-acciones">
          <button type="submit" className="us-btn is-primario" disabled={ocupado}><Icon name="success" />{ocupado ? "Autorizando…" : "Autorizar chat"}</button>
          <button type="button" className="us-btn is-callado" onClick={onCancelar} disabled={ocupado}>Cancelar</button>
        </div>
      </form>
    </Hoja>
  );
}

export default function TelegramAccesos({ apiFetch, showAlert, telegram, recarga, agregando, onCerrarAlta, enHoja, setEnHoja, elegida }) {
  const { chats, cargando, error, ocupado } = telegram;
  const [elegidoId, setElegidoId] = useState(null);
  const grupos = agruparChats(chats);
  const chat = chats.find((item) => item.id === elegidoId) || grupos[0]?.filas[0] || null;

  const elegir = (id) => { onCerrarAlta(); setElegidoId(id); setEnHoja(true); };
  const volver = () => { onCerrarAlta(); setEnHoja(false); };

  // Al cambiar de estado el chat pasa a otro grupo: se fija para que la hoja no salte a otra persona.
  const cambiarEstado = (status) => { setElegidoId(chat.id); telegram.cambiarEstado(chat, status); };

  const autorizarNuevo = async (form) => {
    const nuevo = await telegram.agregar(form);
    if (nuevo) elegir(nuevo.id ?? null);
  };

  const estado = chat ? ESTADO[chat.status] || ESTADO.pending : null;
  return (
    <div className="us-mesa" data-panel={enHoja || agregando ? "hoja" : "lista"} data-elegida={elegida || undefined}>
      <div className="us-lado">
        <Lista
          aviso={error ? <FalloDeCarga titulo="No se pudieron cargar los chats" detalle={error} conDatos={chats.length > 0} onReintentar={telegram.cargar} /> : null}
          etiqueta="Chats de Telegram"
          elegido={agregando ? null : chat?.id}
          onElegir={elegir}
          grupos={grupos.map((grupo) => ({
            ...grupo,
            filas: grupo.filas.map((item) => ({
              id: item.id,
              titulo: nombreDe(item),
              detalle: item.last_seen_at ? `Escribió ${momentoCorto(item.last_seen_at)}` : "Todavía no escribe"
            }))
          }))}
        >
          {cargando ? <p className="us-vacio">Cargando chats…</p> : null}
          {!cargando && !error && !chats.length ? <p className="us-vacio"><strong>Sin chats</strong>Cuando alguien escriba al bot, su solicitud aparecerá aquí.</p> : null}
        </Lista>
      </div>

      {agregando ? (
        <NuevoChat ocupado={ocupado === "nuevo"} onAutorizar={autorizarNuevo} onCancelar={volver} />
      ) : chat ? (
        <Hoja
          clave={chat.id}
          etiqueta={`Chat de ${nombreDe(chat)}`}
          volver="Chats"
          onVolver={volver}
          avatar={<Avatar nombre={chat.display_name} icono="telegram" grande />}
          identidad={(
            <>
              <h2 title={nombreDe(chat)}>{nombreDe(chat)}</h2>
              <p>
                <span>ID {chat.chat_id}</span>
                {chat.username && chat.display_name ? <span>@{chat.username}</span> : null}
                <span>{chat.chat_type === "private" ? "Chat privado" : "Grupo"}</span>
              </p>
            </>
          )}
          lado={<><strong>{estado.titulo}</strong>{chat.last_seen_at ? <span>Escribió {momentoCorto(chat.last_seen_at)}</span> : null}</>}
          pie={(
            <>
              <p>Si se elimina y vuelve a escribir, aparecerá como solicitud nueva.</p>
              {chat.status === "allowed" ? (
                <button type="button" className="us-btn" onClick={() => cambiarEstado("revoked")} disabled={ocupado === chat.id}><Icon name="auth" />Quitar acceso</button>
              ) : null}
              <MantenerParaEliminar key={chat.id} ocupado={ocupado === chat.id} onEliminar={async () => { if (await telegram.eliminar(chat)) setEnHoja(false); }} onToque={() => showAlert(`Mantén presionado para eliminar el chat ${nombreDe(chat)}.`)} />
            </>
          )}
        >
          {chat.status === "allowed" ? null : (
            <div className="us-acceso-bot">
              <p>{estado.texto}</p>
              <button type="button" className="us-btn is-primario" onClick={() => cambiarEstado("allowed")} disabled={ocupado === chat.id}><Icon name="success" />Autorizar</button>
            </div>
          )}
          <TelegramConsultas apiFetch={apiFetch} recarga={recarga} persona={{ id: String(chat.chat_id), grupo: chat.chat_type !== "private" }} />
        </Hoja>
      ) : (
        <section className="us-hoja is-vacia">
          {error ? <FalloDeCarga titulo="No se pudieron cargar los chats" detalle={error} onReintentar={telegram.cargar} />
            : cargando ? <p className="us-vacio">Cargando…</p>
              : <p className="us-vacio"><strong>Nadie usa el bot todavía</strong>Autoriza un chat o espera a que alguien le escriba.</p>}
        </section>
      )}
    </div>
  );
}
