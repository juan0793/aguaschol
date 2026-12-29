import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { CampoClave, ReglasClave } from "../app/ingreso/CampoClave";
import "./passwordChangeModal.css";

/** Cambiar la contraseña por gusto propio. La temporal se cambia en app/ClaveTemporalScreen.jsx. */
export default function PasswordChangeModal({ model }) {
  const { cerrarCambioClave, changingPassword, handleChangePassword, handlePasswordFormChange, passwordFeedback, passwordForm, session } = model;
  const dialogo = useRef(null);
  const [ver, setVer] = useState(false);
  useEffect(() => {
    const elemento = dialogo.current;
    elemento.showModal();
    elemento.querySelector("#clave-actual").focus();
    return () => elemento.close();
  }, []);

  const cerrar = () => { if (!changingPassword) cerrarCambioClave(); };
  const campo = { ver, alternarVer: () => setVer((actual) => !actual), onChange: handlePasswordFormChange };

  return createPortal(
    <dialog ref={dialogo} className="clave-dialogo" aria-labelledby="clave-titulo" onCancel={(event) => { event.preventDefault(); cerrar(); }}>
      <header>
        <h2 id="clave-titulo">Cambiar contraseña</h2>
        <button type="button" className="clave-cerrar" onClick={cerrar} aria-label="Cerrar"><X size={19} /></button>
      </header>
      <form onSubmit={handleChangePassword} noValidate>
        <input type="text" name="username" autoComplete="username" value={session.user.username || ""} readOnly hidden />
        <CampoClave {...campo} id="clave-actual" etiqueta="Contraseña actual" name="current_password" value={passwordForm.current_password} autoComplete="current-password" />
        <CampoClave {...campo} id="clave-nueva" etiqueta="Contraseña nueva" name="new_password" value={passwordForm.new_password} autoComplete="new-password" aria-describedby="clave-reglas" />
        <CampoClave {...campo} id="clave-repetida" etiqueta="Escríbela otra vez" name="confirm_password" value={passwordForm.confirm_password} autoComplete="new-password" />
        <ReglasClave id="clave-reglas" formulario={passwordForm} />
        {passwordFeedback ? <p className="ing-error" role="alert">{passwordFeedback}</p> : null}
        <footer>
          <button type="button" className="clave-cancelar" onClick={cerrar} disabled={changingPassword}>Cancelar</button>
          <button type="submit" className="clave-guardar" disabled={changingPassword}>{changingPassword ? "Guardando…" : "Guardar contraseña"}</button>
        </footer>
      </form>
    </dialog>,
    document.body
  );
}
