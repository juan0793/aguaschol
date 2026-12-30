import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { Bell } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { NOTIFICATION_SOUND_MUTED_STORAGE_KEY } from "../constants/storageKeys.js";
import { getSharedProfileWebSocketManager, releaseSharedProfileWebSocketManager } from "../utils/profileWebSocket.js";
import { playNotificationSound, primeNotificationSound } from "../utils/notificationSound.js";
import { PanelCampana } from "./campana/PanelCampana.jsx";
import { destinoDe, pendientesDe, resumenAviso, sinQuitadas } from "./campana/campanaDatos.js";
import { DifusionDialog } from "./DifusionDialog.jsx";

export function NotificationCenter({
  workspaceView, cobranza, regularizaciones, abrirRegularizaciones,
  apiFetch,
  session,
  unreadCount = 0,
  onEntregaNotification,
  onBancoNotification,
  onReclamoNotification,
  onInspeccionNotification,
  onChatNotification,
  onServiciosNotification,
  onDocumentoNotification,
  onUnreadCountChange,
  onTeamActivityClick,
  onTeamActivitySelect,
  showAlert
}) {
  // Administración también recibe lo que hace el equipo (actividad del sistema).
  const isAdmin = session?.user?.role === "admin";
  const sinMovimiento = useReducedMotion();
  const [tab, setTab] = useState("mensajes");
  const [team, setTeam] = useState([]);
  const [teamUnread, setTeamUnread] = useState(0);
  const [teamSeenAt, setTeamSeenAt] = useState(null);
  const [isOpen, setIsOpen] = useState(false);
  const [difundiendo, setDifundiendo] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [quitado, setQuitado] = useState(null);
  const relojQuitado = useRef(0);
  const llaveEscondida = `controlaguas.campana.equipo.${session?.user?.id || 0}`;
  const [escondida, setEscondida] = useState(() => {
    try { const guardada = JSON.parse(window.localStorage.getItem(llaveEscondida)); return { hasta: Number(guardada?.hasta) || 0, ids: Array.isArray(guardada?.ids) ? guardada.ids : [] }; } catch { return { hasta: 0, ids: [] }; }
  });
  const [teamError, setTeamError] = useState("");
  const [soundMuted, setSoundMuted] = useState(
    () => typeof window !== "undefined" && window.localStorage.getItem(NOTIFICATION_SOUND_MUTED_STORAGE_KEY) === "1"
  );
  const sessionToken = session?.token || session?.sessionToken || "";
  const dropdownRef = useRef(null);
  const wsManagerRef = useRef(null);
  const soundMutedRef = useRef(soundMuted);
  const isOpenRef = useRef(false);
  const tabRef = useRef(tab);
  useEffect(() => { isOpenRef.current = isOpen; }, [isOpen]);
  useEffect(() => { tabRef.current = tab; }, [tab]);

  // Actividad del equipo: lo último y cuántas no ha visto este administrador.
  const loadTeam = async () => {
    const response = await apiFetch("/admin/team-activity?resumen=0&limit=40");
    const data = await response.json();
    if (!response.ok) throw new Error(data.message || "No se pudo cargar la actividad del equipo.");
    setTeam(data.items || []);
    setTeamUnread(Number(data.unread || 0));
    setTeamSeenAt(data.seen_at || null);
    return data;
  };
  useEffect(() => {
    if (!isAdmin) return;
    loadTeam().catch(() => {});
  }, [isAdmin]);

  // Al abrir la pestaña "Equipo" se da por vista la actividad; los puntos de
  // "nueva" siguen hasta cerrar, para distinguir lo que acaba de llegar.
  useEffect(() => {
    if (!isAdmin || !isOpen || tab !== "equipo" || !teamUnread) return;
    apiFetch("/admin/team-activity/seen", { method: "POST" }).then((response) => { if (response.ok) setTeamUnread(0); }).catch(() => {});
  }, [apiFetch, isAdmin, isOpen, tab, teamUnread]);

  useEffect(() => {
    soundMutedRef.current = soundMuted;
    if (typeof window === "undefined") return;
    window.localStorage.setItem(NOTIFICATION_SOUND_MUTED_STORAGE_KEY, soundMuted ? "1" : "0");
  }, [soundMuted]);

  useEffect(() => {
    const unlockSound = () => {
      if (!soundMutedRef.current) {
        primeNotificationSound();
      }
    };

    window.addEventListener("pointerdown", unlockSound, { once: true });
    window.addEventListener("keydown", unlockSound, { once: true });
    return () => {
      window.removeEventListener("pointerdown", unlockSound);
      window.removeEventListener("keydown", unlockSound);
    };
  }, []);

  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      // pointerdown en captura: el mapa cancela el toque y "mousedown" no llegaba a cerrarla.
      document.addEventListener("pointerdown", handleClickOutside, true);
      const escape = (event) => { if (event.key === "Escape") { setIsOpen(false); dropdownRef.current?.querySelector(".notification-bell")?.focus(); } };
      document.addEventListener("keydown", escape);
      return () => { document.removeEventListener("pointerdown", handleClickOutside, true); document.removeEventListener("keydown", escape); };
    }
  }, [isOpen]);

  // Cargar notificaciones cuando se abre
  useEffect(() => {
    if (!isOpen) return;

    const loadNotifications = async () => {
      setLoading(true);
      setError("");
      try {
        const response = await apiFetch("/profile");
        const data = await response.json();
        if (!response.ok) throw new Error("No se pudieron cargar los mensajes.");
        if (response.ok && data.messages) {
          // Los leídos se quedan en la lista, atenuados: cerrar un aviso no lo pierde.
          const recibidos = data.messages.filter((m) => Number(m.recipient_user_id) === Number(session?.user?.id));
          setNotifications(recibidos);
          onUnreadCountChange?.(recibidos.filter((m) => !m.read_at).length);
        }
      } catch (error) {
        setError("No se pudieron cargar los mensajes. Cierra y vuelve a abrir para reintentar.");
      } finally {
        setLoading(false);
      }
    };

    loadNotifications();
    if (isAdmin) loadTeam().then(() => setTeamError(""), () => setTeamError("No se pudo cargar la actividad del equipo. Cierra y vuelve a abrir para reintentar."));
  }, [apiFetch, isOpen, onUnreadCountChange, session?.user?.id]);

  // Conectar WebSocket para actualizaciones en tiempo real
  useEffect(() => {
    if (!sessionToken || !session?.user?.id) return undefined;

    const manager = getSharedProfileWebSocketManager(sessionToken);
    if (!manager) return undefined;

    const handleMessageReceived = (message) => {
      if (Number(message?.recipient_user_id) === Number(session.user.id) && !message?.read_at) {
        setNotifications((prev) => {
          if (prev.some((item) => Number(item.id) === Number(message.id))) return prev;
          return [message, ...prev];
        });
        onUnreadCountChange?.((current) => Number(current || 0) + 1);
        playNotificationSound({ muted: soundMutedRef.current });
        const { titulo, detalle } = resumenAviso(message);
        showAlert?.(message.difusion ? message.body : [titulo, detalle].filter(Boolean).join(": "));
      }
    };

    // Algo que hizo el equipo: siempre a la campana; sonido y aviso solo si cierra un trabajo.
    const handleTeamActivity = (activity) => {
      if (!isAdmin || !activity?.id) return;
      setTeam((prev) => (prev.some((item) => item.id === activity.id) ? prev : [activity, ...prev].slice(0, 40)));
      if (!(isOpenRef.current && tabRef.current === "equipo")) setTeamUnread((current) => current + 1);
      if (activity.final) {
        playNotificationSound({ muted: soundMutedRef.current });
        showAlert?.(`${activity.actor_name}: ${activity.summary}`);
      }
    };

    manager.on("message_received", handleMessageReceived);
    manager.on("team_activity", handleTeamActivity);

    wsManagerRef.current = manager;
    manager.connect().catch((error) => console.error("WebSocket error:", error));

    return () => {
      manager.off("message_received", handleMessageReceived);
      manager.off("team_activity", handleTeamActivity);
      releaseSharedProfileWebSocketManager(sessionToken);
    };
  }, [isAdmin, onUnreadCountChange, session?.user?.id, sessionToken, showAlert]);

  // Al tocar la notificación de un mensaje para todo el equipo la app llega con #avisos: la
  // campana queda abierta aunque la app cambie sola a la primera pantalla del perfil.
  useEffect(() => { setIsOpen(window.location.hash === "#avisos"); }, [workspaceView]);
  useEffect(() => {
    if (!isOpen) return undefined;
    return () => {
      if (window.location.hash === "#avisos") window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    };
  }, [isOpen]);
  useEffect(() => {
    const abrir = () => { setTab("mensajes"); setIsOpen(true); };
    window.addEventListener("controlaguas:abrir-campana", abrir);
    return () => window.removeEventListener("controlaguas:abrir-campana", abrir);
  }, []);
  const aviso = cobranza?.resumen;
  const revision = regularizaciones?.datos;
  const pendientes = pendientesDe({ cobranza: aviso, revision });
  const hayAviso = pendientes.some((fila) => fila.id !== "padron");
  const totalUnread = Number(unreadCount || 0) + (isAdmin ? teamUnread : 0) + Number(hayAviso && !aviso.visto)
    + Number(Boolean(revision?.total && !revision.visto));
  const abrirPendiente = (id) => {
    setIsOpen(false);
    if (id === "padron") abrirRegularizaciones();
    else cobranza.abrir(id);
  };
  const abrirCampana = () => {
    // Se abre en la pestaña que tiene algo nuevo: primero los mensajes, luego el equipo.
    if (!isOpen) setTab(Number(unreadCount || 0) > 0 ? "mensajes" : isAdmin && teamUnread > 0 ? "equipo" : pendientes.some((fila) => fila.nuevo) ? "revisar" : "mensajes");
    setIsOpen(!isOpen);
  };
  const equipoVisible = useMemo(() => sinQuitadas(team, escondida), [team, escondida]);
  // El alto sale de donde quedó la barra: cambia con la pantalla, el giro y el desplazamiento.
  const panelRef = useRef(null);
  useLayoutEffect(() => {
    if (!isOpen) return undefined;
    const medir = () => {
      const panel = panelRef.current;
      if (panel?.offsetParent) panel.style.setProperty("--campana-top", `${Math.max(8, Math.round(panel.offsetParent.getBoundingClientRect().top + panel.offsetTop))}px`);
    };
    medir();
    // La barra crece cuando el buscador baja a su propio renglón, un momento después de girar.
    const barra = panelRef.current?.offsetParent;
    const observador = barra && typeof ResizeObserver !== "undefined" ? new ResizeObserver(medir) : null;
    observador?.observe(barra);
    window.addEventListener("resize", medir);
    return () => { observador?.disconnect(); window.removeEventListener("resize", medir); };
  }, [isOpen]);
  const esNueva = (activity) => !teamSeenAt || new Date(activity.created_at) > new Date(teamSeenAt);

  const handleMarkAsRead = async (messageId) => {
    try {
      const response = await apiFetch(`/profile/messages/${messageId}/read`, {
        method: "PATCH"
      });
      if (!response.ok) throw new Error("No se pudo marcar como leído.");
      setNotifications((prev) => prev.map((n) => (n.id === messageId ? { ...n, read_at: new Date().toISOString() } : n)));
      setError("");
      onUnreadCountChange?.((current) => Math.max(0, Number(current || 0) - 1));
    } catch (error) {
      setError("No se pudo marcar como leído. Inténtalo nuevamente.");
    }
  };

  const handleOpenNotification = (notification) => {
    const { tipo, id } = destinoDe(notification);
    if (!notification.read_at) handleMarkAsRead(notification.id);
    setIsOpen(false);
    if (tipo === "lote") onEntregaNotification?.(id);
    else if (tipo === "documento") onDocumentoNotification?.(id);
    else if (tipo === "reclamo") onReclamoNotification?.(id);
    else if (tipo === "inspeccion") onInspeccionNotification?.(id);
    else if (tipo === "servicio") onServiciosNotification?.();
    else if (tipo === "banco") onBancoNotification?.();
    else if (tipo === "chat") onChatNotification?.(id);
  };

  // Quitar no borra el mensaje; durante unos segundos se puede deshacer.
  const avisarQuitado = (total, deshacer) => {
    window.clearTimeout(relojQuitado.current);
    setQuitado({ texto: total === 1 ? "Notificación quitada" : `${total} notificaciones quitadas`, deshacer });
    relojQuitado.current = window.setTimeout(() => setQuitado(null), 6000);
  };
  useEffect(() => () => window.clearTimeout(relojQuitado.current), []);
  useEffect(() => { if (!isOpen) setQuitado(null); }, [isOpen]);
  const guardarQuitados = async (ids, siQuitar) => {
    const respuesta = await apiFetch("/profile/avisos/quitar", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids, quitado: siQuitar }) });
    if (!respuesta.ok) throw new Error();
  };
  const quitarAvisos = async (ids) => {
    const elegidos = notifications.filter(({ id }) => ids.includes(id));
    const sinLeer = elegidos.filter((aviso) => !aviso.read_at).length;
    const ahora = new Date().toISOString();
    const poner = (cambio) => setNotifications((lista) => lista.map((aviso) => (ids.includes(aviso.id) ? { ...aviso, ...cambio(aviso) } : aviso)));
    // Sale de una vez; si el servidor no lo guarda, vuelve.
    poner((aviso) => ({ quitado: true, read_at: aviso.read_at || ahora }));
    if (sinLeer) onUnreadCountChange?.((actual) => Math.max(0, Number(actual || 0) - sinLeer));
    setError("");
    try {
      await guardarQuitados(ids, true);
      avisarQuitado(ids.length, async () => {
        poner(() => ({ quitado: false }));
        try { await guardarQuitados(ids, false); }
        catch { poner(() => ({ quitado: true })); setError("No se pudo deshacer. Inténtalo de nuevo."); }
      });
    } catch {
      const antes = new Map(elegidos.map((aviso) => [aviso.id, aviso.read_at]));
      poner((aviso) => ({ quitado: false, read_at: antes.get(aviso.id) ?? null }));
      if (sinLeer) onUnreadCountChange?.((actual) => Number(actual || 0) + sinLeer);
      setError("No se pudo quitar. Revisa tu conexión e inténtalo de nuevo.");
    }
  };
  // La actividad del equipo es un registro compartido: quitarla solo la esconde en este navegador.
  const esconder = (siguiente, total) => {
    const anterior = escondida;
    const guardar = (valor) => { setEscondida(valor); try { window.localStorage.setItem(llaveEscondida, JSON.stringify(valor)); } catch { /* Sin almacenamiento, hasta recargar. */ } };
    guardar(siguiente);
    avisarQuitado(total, () => guardar(anterior));
  };
  const quitarTrabajo = (trabajo) => esconder({ ...escondida, ids: [...escondida.ids, ...trabajo.items.map(({ id }) => Number(id))].slice(-200) }, 1);
  const limpiarEquipo = (trabajos) => esconder({ hasta: Math.max(escondida.hasta, ...trabajos.flatMap(({ items }) => items.map(({ id }) => Number(id)))), ids: escondida.ids }, trabajos.length);

  const handleClearAll = async () => {
    const unreadIds = notifications
      // Lo que es para todo el equipo solo se cierra con su "Entendido".
      .filter((n) => !n.read_at && !n.difusion)
      .map((n) => n.id);

    const results = await Promise.all(
      unreadIds.map((id) =>
        apiFetch(`/profile/messages/${id}/read`, {
          method: "PATCH"
        }).catch(() => null)
      )
    );

    const successfulIds = unreadIds.filter((id, index) => results[index]?.ok);
    setNotifications((current) => current.map((item) => (successfulIds.includes(item.id) ? { ...item, read_at: new Date().toISOString() } : item)));
    onUnreadCountChange?.((current) => Math.max(0, Number(current || 0) - successfulIds.length));
    setError(successfulIds.length === unreadIds.length ? "" : "Algunos mensajes no se pudieron marcar como leídos. Inténtalo nuevamente.");
  };

  const handleToggleSound = () => {
    setSoundMuted((current) => {
      const next = !current;
      if (!next) {
        primeNotificationSound();
      }
      return next;
    });
  };

  return (
    <div className="notification-center-container" ref={dropdownRef}>
      <button
        className={`notification-bell ${totalUnread > 0 ? "has-notifications" : ""}`}
        onClick={abrirCampana}
        title="Notificaciones"
        aria-label={totalUnread > 0 ? `Abrir notificaciones, ${totalUnread} nuevas` : "Abrir notificaciones"}
        type="button"
        aria-expanded={isOpen}
        aria-controls="notification-dropdown"
      >
        <Bell size={20} />
        <AnimatePresence>
          {totalUnread > 0 && (
            <motion.span
              className="notification-badge"
              initial={{ scale: 0.8 }}
              animate={{ scale: 1 }}
              exit={{ scale: 0.8 }}
            >
              {totalUnread > 9 ? "9+" : totalUnread}
            </motion.span>
          )}
        </AnimatePresence>
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            className="notification-dropdown campana"
            ref={panelRef}
            id="notification-dropdown"
            role="region"
            aria-label="Notificaciones"
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: sinMovimiento ? 0 : 0.16 }}
          >
            <PanelCampana
              apiFetch={apiFetch} preview={Boolean(session?.user?.preview)} isAdmin={isAdmin}
              tab={tab} setTab={setTab} cerrar={() => setIsOpen(false)}
              avisos={notifications.filter((aviso) => !aviso.quitado)} sinLeer={Number(unreadCount || 0)} cargando={loading} error={error}
              abrirAviso={handleOpenNotification} marcarLeido={handleMarkAsRead} marcarTodos={handleClearAll}
              quitarAvisos={quitarAvisos} quitarTrabajo={quitarTrabajo} limpiarEquipo={limpiarEquipo}
              quitado={quitado} deshacer={() => { window.clearTimeout(relojQuitado.current); setQuitado(null); quitado?.deshacer(); }}
              equipo={equipoVisible} equipoNuevo={teamUnread} errorEquipo={teamError} esNueva={esNueva}
              abrirTrabajo={(trabajo) => { onTeamActivitySelect?.({ ...trabajo.items[0], enlace: trabajo.enlace }); setIsOpen(false); }}
              verActividad={() => { onTeamActivityClick?.(); setIsOpen(false); }}
              pendientes={pendientes} abrirPendiente={abrirPendiente}
              difundir={() => { setIsOpen(false); setDifundiendo(true); }}
              silenciado={soundMuted} cambiarSonido={handleToggleSound}
            />
          </motion.div>
        )}
      </AnimatePresence>
      {difundiendo ? <DifusionDialog apiFetch={apiFetch} onClose={() => setDifundiendo(false)} /> : null}
    </div>
  );
}
