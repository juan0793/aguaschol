import { CampoClave } from "./ingreso/CampoClave";
import EscenaIngreso from "./ingreso/EscenaIngreso";
import { nivelDe } from "./ingreso/nivelAgua";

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

  return (
    <EscenaIngreso
      nivel={nivelDe({ usuario: loginForm.username, clave: loginForm.password, cargando: loginLoading, abriendo })}
      agitada={loginLoading}
      saludo={authFx?.text}
    >
      <form className="ing-form" onSubmit={handleLogin} inert={abriendo ? "" : undefined}>
        <h2>Ingresa a tu cuenta</h2>
        <div className="ing-campo">
          <label htmlFor="login-username">Usuario o correo</label>
          <div className="ing-entrada">
            <input id="login-username" name="username" value={loginForm.username} onChange={handleLoginChange} autoComplete="username" autoCapitalize="none" spellCheck={false} />
          </div>
        </div>
        <CampoClave
          id="login-password"
          etiqueta="Contraseña"
          name="password"
          value={loginForm.password}
          onChange={handleLoginChange}
          autoComplete="current-password"
          ver={showLoginPassword}
          alternarVer={() => setShowLoginPassword((current) => !current)}
        />
        <button className={`ing-boton${loginLoading ? " is-cargando" : ""}`} type="submit" disabled={loginLoading}>
          <i className="ing-ola" aria-hidden="true" />
          <span>{loginLoading ? "Ingresando…" : "Ingresar"}</span>
        </button>
        <p className="ing-nota">Acceso exclusivo para personal autorizado.</p>
      </form>
    </EscenaIngreso>
  );
}
