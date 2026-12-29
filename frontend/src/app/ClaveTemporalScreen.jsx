import { useState } from "react";
import { CampoClave, ReglasClave } from "./ingreso/CampoClave";
import EscenaIngreso from "./ingreso/EscenaIngreso";
import { nivelDe } from "./ingreso/nivelAgua";
import { reglasClave } from "./ingreso/nuevaClave";

// En el teléfono, el teclado taparía la explicación antes de leerla.
const conTeclado = window.matchMedia("(pointer: fine)").matches;

/** Primer ingreso con una contraseña temporal: no se entra a la app hasta crear la propia. */
export default function ClaveTemporalScreen({ model }) {
  const { authFx, changingPassword, handleChangePassword, handleLogout, handlePasswordFormChange, passwordFeedback, passwordForm, session } = model;
  const [ver, setVer] = useState(false);
  // Quien acaba de entrar ya escribió la temporal; solo se pide al recargar la página o si el servidor no la acepta.
  const [pedirTemporal, setPedirTemporal] = useState(!passwordForm.current_password);
  if (!pedirTemporal && passwordFeedback.includes("temporal no es correcta")) setPedirTemporal(true);
  const abriendo = Boolean(authFx);
  const [largo, distinta, iguales] = reglasClave(passwordForm, true).map((regla) => regla.cumple);
  const campo = { ver, alternarVer: () => setVer((actual) => !actual), onChange: handlePasswordFormChange };

  return (
    <EscenaIngreso
      quieta
      nivel={nivelDe({ usuario: largo && distinta, clave: iguales, cargando: changingPassword, abriendo })}
      agitada={changingPassword}
      saludo={authFx?.text}
    >
      <form className="ing-form is-clave" onSubmit={handleChangePassword} noValidate inert={abriendo ? "" : undefined}>
        <div className="ing-titulo">
          <h2>Crea tu contraseña</h2>
          <p>Entraste con una temporal. Elige una que solo tú sepas; con ella ingresarás desde ahora.</p>
        </div>
        {/* Para que el navegador guarde la contraseña nueva con el usuario correcto. */}
        <input type="text" name="username" autoComplete="username" value={session.user.username || ""} readOnly hidden />
        {pedirTemporal ? <CampoClave {...campo} id="clave-actual" etiqueta="Contraseña temporal" name="current_password" value={passwordForm.current_password} autoComplete="current-password" autoFocus={conTeclado} /> : null}
        <CampoClave {...campo} id="clave-nueva" etiqueta="Contraseña nueva" name="new_password" value={passwordForm.new_password} autoComplete="new-password" aria-describedby="clave-reglas" autoFocus={conTeclado && !pedirTemporal} />
        <CampoClave {...campo} id="clave-repetida" etiqueta="Escríbela otra vez" name="confirm_password" value={passwordForm.confirm_password} autoComplete="new-password" />
        <ReglasClave id="clave-reglas" formulario={passwordForm} temporal />
        {passwordFeedback ? <p className="ing-error" role="alert">{passwordFeedback}</p> : null}
        <button className={`ing-boton${changingPassword ? " is-cargando" : ""}`} type="submit" disabled={changingPassword}>
          <i className="ing-ola" aria-hidden="true" />
          <span>{changingPassword ? "Guardando…" : "Guardar y entrar"}</span>
        </button>
        <button type="button" className="ing-enlace" onClick={handleLogout} disabled={changingPassword}>Cerrar sesión</button>
      </form>
    </EscenaIngreso>
  );
}
