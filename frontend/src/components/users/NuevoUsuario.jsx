import { Icon } from "../Icon";
import { Avatar, Hoja } from "./piezas";
import { PERFILES, perfilDe } from "./usuariosDatos";

/** Alta en la misma hoja: la banda va escribiendo a la persona mientras se llenan los datos. */
export default function NuevoUsuario({ form, creando, onCambio, onCrear, onCancelar }) {
  const nombre = form.full_name.trim();
  return (
    <Hoja
      clave="nuevo"
      etiqueta="Nuevo usuario"
      volver="Usuarios"
      onVolver={onCancelar}
      avatar={<Avatar nombre={nombre} icono="userCreated" grande />}
      identidad={<><h2>{nombre || "Nuevo usuario"}</h2><p>{form.email.trim() || "El usuario y la contraseña temporal se crean solos."}</p></>}
      lado={<strong>{perfilDe(form.role).titulo}</strong>}
    >
      <form className="us-alta" onSubmit={onCrear}>
        <div className="us-alta-datos">
          <div className="us-campo">
            <label htmlFor="us-alta-nombre">Nombre completo</label>
            <input id="us-alta-nombre" className="us-in" name="full_name" value={form.full_name} onChange={onCambio} maxLength={180} autoComplete="off" autoFocus required />
            <p>Con apellido, para distinguirlo en los informes.</p>
          </div>
          <div className="us-campo">
            <label htmlFor="us-alta-correo">Correo electrónico</label>
            <input id="us-alta-correo" className="us-in" name="email" type="email" value={form.email} onChange={onCambio} autoComplete="off" required />
            <p>Ahí le llega su usuario y la contraseña temporal.</p>
          </div>
        </div>
        <fieldset className="us-perfiles">
          <legend>Perfil</legend>
          {PERFILES.map((perfil) => (
            <label key={perfil.valor}>
              <input type="radio" name="role" value={perfil.valor} checked={form.role === perfil.valor} onChange={onCambio} />
              <span><strong>{perfil.titulo}</strong><small>{perfil.descripcion}</small></span>
            </label>
          ))}
        </fieldset>
        <div className="us-alta-acciones">
          <button type="submit" className="us-btn is-primario" disabled={creando}><Icon name="userCreated" />{creando ? "Creando…" : "Crear usuario"}</button>
          <button type="button" className="us-btn is-callado" onClick={onCancelar} disabled={creando}>Cancelar</button>
        </div>
      </form>
    </Hoja>
  );
}
