import { Icon } from "../../components/Icon";
import "./campoClave.css";
import { reglasClave } from "./nuevaClave";

/** Campo de contraseña con el botón de mostrar. `ver` se comparte entre los campos de un formulario. */
export function CampoClave({ id, etiqueta, ver, alternarVer, ...campo }) {
  const accion = ver ? "Ocultar contraseña" : "Mostrar contraseña";
  return (
    <div className="ing-campo">
      <label htmlFor={id}>{etiqueta}</label>
      <div className="ing-entrada">
        {/* A la vista, el campo es de texto: sin mayúscula automática ni corrector del teléfono. */}
        <input id={id} className="ing-clave" type={ver ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} {...campo} />
        <button type="button" className="ing-ver" title={accion} aria-label={accion} aria-pressed={ver} onClick={alternarVer}>
          <Icon name={ver ? "eyeOff" : "eye"} />
        </button>
      </div>
    </div>
  );
}

/** Lo que pide una contraseña nueva; cada regla se marca al cumplirse. */
export function ReglasClave({ id, formulario, temporal }) {
  return (
    <ul className="ing-reglas" id={id}>
      {reglasClave(formulario, temporal).map((regla) => (
        <li key={regla.id} className={regla.cumple ? "is-lista" : ""}>
          <span className="ing-marca-regla" aria-hidden="true"><Icon name="check" /></span>
          {regla.texto}
          <span className="sr-only">{regla.cumple ? " (listo)" : " (falta)"}</span>
        </li>
      ))}
    </ul>
  );
}
