import { useCallback, useEffect, useState } from "react";
import { getDefaultWorkspaceView, getWorkspaceViewByRole } from "../utils/appShell";
import { cambiarVista } from "./historialVistas";

export function useAppShellState({ session }) {
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [notificationUserId, setNotificationUserId] = useState(null);
  const role = session?.user?.role;
  const sesion = JSON.stringify([session?.user?.id, role, session?.user?.preview]);
  const inicio = role === "transport" ? "transport" : getDefaultWorkspaceView(role);
  const [ruta, setRuta] = useState(() => ({
    vista: getWorkspaceViewByRole(role), sesion, anteriores: []
  }));
  const workspaceView = ruta.vista;
  useEffect(() => {
    setRuta(actual => actual.sesion === sesion ? actual : { vista: actual.vista, sesion, anteriores: [] });
  }, [sesion]);
  const setWorkspaceView = useCallback(destino => {
    setRuta(actual => cambiarVista(actual, destino, sesion));
  }, [sesion]);
  const anterior = ruta.sesion === sesion && ruta.anteriores.at(-1);
  const volver = () => setRuta(actual => cambiarVista(actual, anterior || inicio, sesion, true));
  const [crossModuleFocus, setCrossModuleFocus] = useState(null);
  // Barra superior del módulo Clandestinos: búsqueda por clave y estado de carga.
  const [clandestinosCommand, setClandestinosCommand] = useState(null);
  const [clandestinosStatus, setClandestinosStatus] = useState(null);
  const [clandestinosUpdatedAt, setClandestinosUpdatedAt] = useState(null);
  const clandestinosBusy = Boolean(clandestinosStatus?.busy);
  useEffect(() => {
    if (clandestinosStatus && !clandestinosBusy) setClandestinosUpdatedAt(new Date());
  }, [clandestinosBusy, clandestinosStatus]);
  const [cargandoDatos, setCargandoDatos] = useState(false);

  const [showMobileModuleMenu, setShowMobileModuleMenu] = useState(false);
  const closeMobileModuleMenu = useCallback(() => setShowMobileModuleMenu(false), []);

  return {
    unreadMessagesCount,
    setUnreadMessagesCount,
    notificationUserId,
    setNotificationUserId,
    workspaceView,
    volver: anterior || workspaceView !== inicio ? volver : null,
    vuelveAlInicio: !anterior,
    setWorkspaceView,
    crossModuleFocus,
    setCrossModuleFocus,
    clandestinosCommand,
    setClandestinosCommand,
    clandestinosStatus,
    setClandestinosStatus,
    clandestinosUpdatedAt,
    clandestinosBusy,
    cargandoDatos,
    setCargandoDatos,
    showMobileModuleMenu,
    setShowMobileModuleMenu,
    closeMobileModuleMenu
  };
}
