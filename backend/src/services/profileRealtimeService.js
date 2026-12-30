import { CONSULTA_ROLES } from "../utils/userRoles.js";
import { WebSocketServer } from "ws";
import { getSessionUser } from "./authService.js";
import { registerSessionSocket } from "../utils/sessionSockets.js";
import { avisarPorPush } from "./pushService.js";
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";

let websocketServer = null;
const profileClients = new Set();
// Solo reciben una señal de actualización de su propia campana, nunca el chat.
const campanas = new Set();

const sendEvent = (socket, event) => {
  if (socket.authRevoked) return;
  try {
    socket.send(JSON.stringify(event));
  } catch (error) {
    console.error("Error enviando evento WebSocket:", error.message);
  }
};

const broadcastEvent = (event, filterFn = () => true) => {
  profileClients.forEach((client) => {
    if (filterFn(client)) {
      sendEvent(client.socket, event);
    }
  });
};

const getUniqueOnlineUsers = () => {
  const usersById = new Map();
  profileClients.forEach((client) => {
    usersById.set(client.userId, {
      id: client.userId,
      name: client.user.full_name,
      full_name: client.user.full_name,
      role: client.user.role
    });
  });
  return Array.from(usersById.values());
};

export const initializeProfileRealtime = ({ server }) => {
  websocketServer = new WebSocketServer({ noServer: true });

  websocketServer.on("connection", async (socket, request) => {
    try {
      const url = new URL(request.url, "http://localhost");
      const token = url.searchParams.get("token") ?? "";
      registerSessionSocket(token, socket);
      const user = await getSessionUser(token);

      if (user?.role === "reclamos" && !user.preview && !user.force_password_change && !socket.authRevoked) {
        if (socket.readyState !== socket.OPEN) return;
        const cliente = { socket, userId: Number(user.id) };
        campanas.add(cliente);
        socket.once("close", () => campanas.delete(cliente));
        socket.on("error", () => campanas.delete(cliente));
        sendEvent(socket, { type: "profile.avisos" });
        return;
      }

      if (!user || user.role === "gerente" || CONSULTA_ROLES.includes(user.role) || user.preview || socket.authRevoked) {
        socket.close(1008, "No autorizado");
        return;
      }

      const client = { socket, user, userId: user.id };
      profileClients.add(client);

      // Notificar conexión
      sendEvent(socket, {
        type: "profile.connected",
        user: {
          id: user.id,
          role: user.role,
          full_name: user.full_name
        },
        online_users: getUniqueOnlineUsers()
      });

      // Notificar a otros usuarios que este usuario está online
      broadcastEvent(
        {
          type: "profile.user_online",
          user: {
            id: user.id,
            full_name: user.full_name,
            role: user.role
          }
        },
        (c) => c.userId !== user.id
      );

      socket.on("message", (raw) => {
        if (socket.authRevoked) return;
        try {
          const data = JSON.parse(raw.toString());

          if (data.type === "profile.message_sent") {
            broadcastEvent(
              {
                type: "profile.message_received",
                message: data.message
              },
              (c) =>
                c.userId === data.message.sender_user_id ||
                c.userId === data.message.recipient_user_id
            );
          } else if (data.type === "profile.typing") {
            broadcastEvent(
              {
                type: "profile.user_typing",
                typingUserId: user.id,
                typingUserName: user.full_name,
                channel: data.channel || "general"
              },
              (c) => c.userId !== user.id && (!data.recipientUserId || c.userId === data.recipientUserId)
            );
          } else if (data.type === "profile.stop_typing") {
            broadcastEvent(
              {
                type: "profile.user_stop_typing",
                typingUserId: user.id,
                channel: data.channel || "general"
              },
              (c) => c.userId !== user.id && (!data.recipientUserId || c.userId === data.recipientUserId)
            );
          }
        } catch (error) {
          console.error("Error procesando mensaje WebSocket:", error.message);
        }
      });

      socket.on("close", () => {
        profileClients.delete(client);
        // Notificar desconexión
        broadcastEvent(
          {
            type: "profile.user_offline",
            userId: user.id
          },
          (c) => c.userId !== user.id
        );
      });

      socket.on("error", (error) => {
        console.error("Error WebSocket:", error.message);
      });
    } catch (error) {
      console.error("Error en conexión WebSocket:", error.message);
      socket.close(1011, "Error interno");
    }
  });

  return websocketServer;
};

// El texto corto del aviso se guarda con el mensaje: la campana lo muestra también después.
// Si falla, la campana usa el mensaje completo.
const guardarCorto = async ({ id, titulo, detalle }) => {
  if (env.useMemoryDb || !titulo || !Number(id)) return;
  try {
    await getPool().query("UPDATE user_profile_messages SET titulo = ?, detalle = ? WHERE id = ?", [titulo, detalle || null, Number(id)]);
  } catch (error) {
    console.error("No se pudo guardar el texto corto del aviso:", error.message);
  }
};

export const emitProfileMessage = (mensaje) => {
  // Con la app cerrada o en segundo plano el aviso llega como notificación del sistema.
  avisarPorPush(mensaje);
  // `push` es el texto corto: qué pasó y dónde. La campana lo muestra igual.
  const { push, ...message } = mensaje ?? {};
  message.titulo = String(push?.title || "").slice(0, 80);
  message.detalle = String((push?.title && push.body) || "").slice(0, 200);
  const guardado = guardarCorto(message);
  if (!websocketServer) return;

  const event = {
    type: message?.deleted_id ? "profile.message_deleted" : "profile.message_received",
    message
  };

  if (message?.is_general || message?.deleted_id) {
    broadcastEvent(event);
    return;
  }

  const senderId = Number(message?.sender_user_id ?? 0);
  const recipientId = Number(message?.recipient_user_id ?? 0);
  guardado.then(() => {
    for (const cliente of campanas) {
      if (cliente.userId === recipientId) sendEvent(cliente.socket, { type: "profile.avisos" });
    }
  });
  broadcastEvent(event, (client) => client.userId === senderId || client.userId === recipientId);
};

// Evento para los usuarios conectados con alguno de estos roles (p. ej. actividad del equipo a admin).
export const emitToRoles = (event, roles = []) => {
  if (!websocketServer) return;
  broadcastEvent(event, (client) => roles.includes(client.user?.role));
};

export const getProfileOnlineUsers = () => {
  return getUniqueOnlineUsers();
};
