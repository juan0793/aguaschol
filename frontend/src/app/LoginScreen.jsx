import { useRef } from "react";
import { Icon } from "../components/Icon";
import { Toaster } from "sonner";
import AguaIngreso from "./ingreso/AguaIngreso";
import GotaMarca from "./ingreso/GotaMarca";
import PuenteIngreso from "./ingreso/PuenteIngreso";
import { nivelDe } from "./ingreso/nivelAgua";
import "./ingreso/ingreso.css";
import "./transicionSesion.css";

// Al abrir se lee el nombre completo; las letras se borran y quedan las siglas.
const NOMBRE = ["Control", "Aguas", "System"];

export default function LoginScreen({ model }) {
  const {
    authFx,
    handleLogin,
    handleLoginChange,
    loginForm,
    loginLoading,
    setShowLoginPassword,
    showLoginPassword
  } = model;

  const abriendo = Boolean(authFx);
  const panelRef = useRef(null);

  return (
    <div className={`ingreso${abriendo ? " is-abriendo" : ""}`}>
      <Toaster position="top-right" richColors closeButton duration={5000} visibleToasts={3} />
      <AguaIngreso
        nivel={nivelDe({ usuario: loginForm.username, clave: loginForm.password, cargando: loginLoading, abriendo })}
        agitada={loginLoading}
        abriendo={abriendo}
        panelRef={panelRef}
      />
      <main className="ing-escena" aria-labelledby="login-title">
        <div className="ing-paisaje"><PuenteIngreso /></div>
        <header className="ing-marca">
          <GotaMarca className="ing-gota" />
            <h1 id="login-title" aria-label="CAS, Control Aguas System, versión beta">
              <span className="ing-siglas" aria-hidden="true">
                <span className="ing-letras">{NOMBRE.map((palabra, i) => (
                  <span key={palabra}>
                    <b>{palabra[0]}</b>
                    {[...palabra.slice(1)].map((letra, j) => <i key={j} style={{ "--n": i * 2 + j }}>{letra}</i>)}
                  </span>
                ))}</span>
              </span>
              <small aria-hidden="true">Beta</small>
            </h1>
            <p><b>{NOMBRE.join(" ")}</b><span>Aguas de Choluteca</span></p>
            {abriendo ? <strong className="ing-saludo" role="status">{authFx.text}</strong> : null}
        </header>

        <div className="ing-panel" ref={panelRef}>
          <form className="ing-form" onSubmit={handleLogin} inert={abriendo ? "" : undefined}>
            <h2>Ingresa a tu cuenta</h2>
            <div className="ing-campo">
              <label htmlFor="login-username">Usuario o correo</label>
              <div className="ing-entrada">
                <input id="login-username" name="username" value={loginForm.username} onChange={handleLoginChange} autoComplete="username" autoCapitalize="none" spellCheck={false} />
              </div>
            </div>
            <div className="ing-campo">
              <label htmlFor="login-password">Contraseña</label>
              <div className="ing-entrada">
                <input id="login-password" name="password" type={showLoginPassword ? "text" : "password"} value={loginForm.password} onChange={handleLoginChange} autoComplete="current-password" />
                <button
                  type="button"
                  className="ing-ver"
                  title={showLoginPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  onClick={() => setShowLoginPassword((current) => !current)}
                  aria-label={showLoginPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
                  aria-pressed={showLoginPassword}
                >
                  <Icon name={showLoginPassword ? "eyeOff" : "eye"} />
                </button>
              </div>
            </div>
            <button className={`ing-boton${loginLoading ? " is-cargando" : ""}`} type="submit" disabled={loginLoading}>
              <i className="ing-ola" aria-hidden="true" />
              <span>{loginLoading ? "Ingresando…" : "Ingresar"}</span>
            </button>
            <p className="ing-nota">Acceso exclusivo para personal autorizado.</p>
          </form>
        </div>
      </main>
    </div>
  );
}
