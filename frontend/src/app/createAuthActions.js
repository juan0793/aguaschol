import { flushSync } from "react-dom";
import { toast } from "sonner";
import { esConsulta } from "../utils/roleAccess.js";
import { desactivarAvisos } from "../utils/pushAvisos.js";
import { API_URL } from "../config/api";
import { AUTH_STORAGE_KEY } from "../constants/storageKeys";
import { getWorkspaceViewByRole, readJsonResponse } from "../utils/appShell";
import { pause } from "../utils/printDocument";
import { greetingFor, markWelcome } from "../utils/greeting";
import { MODULE_LOADERS } from "./lazyModules";
import { errorClave } from "./ingreso/nuevaClave";
import { cambiarSesion } from "./transicionSesion";

const CLAVE_VACIA = { current_password: "", new_password: "", confirm_password: "" };

export function createAuthActions({
  apiFetch,
  clearSession,
  intentionalLogoutRef,
  loadAuditLogs,
  loginForm,
  passwordForm,
  session,
  sessionInvalidatingRef,
  setAuthFx,
  setChangingPassword,
  setLoginForm,
  setLoginLoading,
  setPasswordFeedback,
  setPasswordForm,
  setSession,
  setSessionVerified,
  setShowPasswordModal,
  setWorkspaceView,
  showAlert
}) {
  const handleLoginChange = (event) => {
    const { name, value } = event.target;
    setLoginForm((current) => ({ ...current, [name]: value }));
  };

  const handlePasswordFormChange = (event) => {
    const { name, value } = event.target;
    setPasswordFeedback("");
    setPasswordForm((current) => ({ ...current, [name]: value }));
  };

  const handleLogin = async (event) => {
    event.preventDefault();
    intentionalLogoutRef.current = false;
    setLoginLoading(true);

    try {
      const response = await fetch(`${API_URL}/auth/login`, {
        method: "POST",
        credentials: "include",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(loginForm)
      }).catch(() => {
        throw new Error("No se pudo conectar con la API. Revisa que el backend este disponible.");
      });
      const data = await readJsonResponse(
        response,
        "La API no devolvio JSON. Revisa que el backend este disponible y que la base de datos este lista."
      );

      if (!response.ok) {
        throw new Error(data.message || "No fue posible iniciar sesión.");
      }

      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(data));
      markWelcome(data.user);
      sessionInvalidatingRef.current = false;
      setSessionVerified(true);
      toast.dismiss(); // el aviso de un intento fallido ya no viene al caso
      setAuthFx({ mode: "login", text: greetingFor({ fullName: data.user?.full_name, username: data.user?.username, firstVisit: Boolean(data.user?.first_login) }) });
      // Mientras se lee el saludo se baja la primera pantalla. Con poca señal no se espera más de 1.5 s.
      const vista = getWorkspaceViewByRole(data?.user?.role);
      const descarga = Promise.resolve(MODULE_LOADERS[vista]?.()).catch(() => {});
      await Promise.all([pause(550), Promise.race([descarga, pause(1500)])]);
      await cambiarSesion("entrar", () => flushSync(() => {
        setSession(data);
        setPasswordFeedback("");
        // Solo con una temporal: así no hay que escribirla dos veces. La propia nunca queda puesta en
        // "Cambiar contraseña", porque ahí el botón de mostrar la dejaría a la vista de cualquiera.
        setPasswordForm({ ...CLAVE_VACIA, current_password: data?.user?.force_password_change ? loginForm.password : "" });
        setWorkspaceView(vista);
        setAuthFx(null);
      }));
    } catch (error) {
      showAlert(error.message);
    } finally {
      setAuthFx(null);
      setLoginLoading(false);
    }
  };

  const handleLogout = async () => {
    intentionalLogoutRef.current = true;
    try {
      setAuthFx({ mode: "logout", text: "Cerrando sesión..." });
      // Este dispositivo deja de recibir los avisos de quien sale (como mucho 2 s de espera).
      if (!esConsulta(session?.user?.role)) await Promise.race([desactivarAvisos(apiFetch), pause(2000)]).catch(() => {});
      await apiFetch("/auth/logout", { method: "POST" });
    } catch {
      // The local session should still be removed even if the request fails.
    } finally {
      await pause(450);
      await cambiarSesion("salir", () => {
        flushSync(() => { clearSession(); setAuthFx(null); });
        // Quien entre despues no debe caer en la ultima vista de esta sesion.
        window.history.replaceState(null, "", "/");
      });
    }
  };

  const cerrarCambioClave = () => {
    setShowPasswordModal(false);
    setPasswordFeedback("");
    setPasswordForm(CLAVE_VACIA);
  };

  const handleChangePassword = async (event) => {
    event.preventDefault();
    setPasswordFeedback("");

    const temporal = Boolean(session?.user?.force_password_change);
    const falta = errorClave(passwordForm, temporal);
    if (falta) {
      setPasswordFeedback(falta);
      return;
    }

    setChangingPassword(true);

    try {
      const response = await apiFetch("/auth/change-password", {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(passwordForm)
      });
      const data = await response.json();

      if (!response.ok) {
        if (response.status === 401) return; // apiFetch ya cerró la sesión y avisó
        throw new Error(data.message || "No se pudo actualizar la contraseña.");
      }

      const nextSession = {
        ...session,
        user: data.user
      };

      window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextSession));
      const aplicar = () => {
        setSession(nextSession);
        cerrarCambioClave();
        setAuthFx(null);
      };
      if (temporal) {
        // Como al ingresar: el agua cubre la pantalla con el aviso y aparece la app.
        setAuthFx({ mode: "login", text: "Contraseña guardada" });
        await pause(900);
        await cambiarSesion("entrar", () => flushSync(aplicar));
      } else {
        aplicar();
        showAlert("Contraseña actualizada correctamente.");
      }
      loadAuditLogs();
    } catch (error) {
      // fetch falla con un TypeError en inglés cuando no hay señal.
      setPasswordFeedback(error instanceof TypeError ? "No hay conexión. Revisa la señal e inténtalo de nuevo." : temporal ? error.message.replace("contraseña actual", "contraseña temporal") : error.message);
    } finally {
      setChangingPassword(false);
    }
  };

  return { handleLoginChange, handlePasswordFormChange, handleLogin, handleLogout, handleChangePassword, cerrarCambioClave };
}
