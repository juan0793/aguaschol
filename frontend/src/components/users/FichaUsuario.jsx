import { useEffect, useState } from "react";
import { Icon } from "../Icon";
import AccesosAdicionales from "./AccesosAdicionales";
import { Avatar, Hoja, MantenerParaEliminar } from "./piezas";
import { PERFILES, momentoCorto, perfilDe } from "./usuariosDatos";

// Corrige el nombre en la misma banda. Enter guarda, Escape cancela.
function EditarNombre({ user, onCerrar, onGuardar }) {
  const [valor, setValor] = useState(user.full_name || "");
  const [guardando, setGuardando] = useState(false);
  const limpio = valor.replace(/\s+/g, " ").trim();
  const unaPalabra = limpio && !limpio.includes(" ");

  const guardar = async (event) => {
    event.preventDefault();
    if (limpio.length < 3 || guardando) return;
    setGuardando(true);
    const listo = await onGuardar(user, limpio);
    setGuardando(false);
    if (listo) onCerrar();
  };

  return (
    <form className="us-nombre-form" onSubmit={guardar} onKeyDown={(event) => { if (event.key === "Escape" && !guardando) onCerrar(); }}>
      <label htmlFor="us-nombre">Nombre completo</label>
      <div>
        <input id="us-nombre" className="us-in" value={valor} onChange={(event) => setValor(event.target.value)} maxLength={180} autoComplete="off" autoFocus disabled={guardando} />
        <button type="submit" className="us-btn is-claro" disabled={guardando || limpio.length < 3 || limpio === user.full_name}>{guardando ? "Guardando…" : "Guardar"}</button>
        <button type="button" className="us-btn is-banda" onClick={onCerrar} disabled={guardando}>Cancelar</button>
      </div>
      <small className={unaPalabra ? "is-aviso" : ""}>
        {unaPalabra
          ? "Agrega el apellido: con un solo nombre los informes no distinguen a los técnicos."
          : "También se corrige en las fichas donde figura como responsable y en Personal de campo."}
      </small>
    </form>
  );
}

// La contraseña temporal solo se ve aquí, justo después de crearla o regenerarla.
function ClaveTemporal({ resultado, showAlert }) {
  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(resultado.temp_password);
      showAlert("Contraseña copiada al portapapeles.");
    } catch {
      showAlert("No se pudo copiar; selecciónala y cópiala a mano.");
    }
  };
  const enviado = resultado.delivery?.sent;
  return (
    <div className="us-clave" role="status">
      <div>
        <span>Contraseña temporal</span>
        <code>{resultado.temp_password}</code>
      </div>
      <button type="button" className="us-btn" onClick={copiar}><Icon name="copy" />Copiar</button>
      <p>
        {enviado
          ? `También se envió por correo${resultado.delivery?.sandbox ? " en modo de prueba" : ""}. Tendrá que cambiarla al entrar.`
          : "El correo no salió: compártela tú. Tendrá que cambiarla al entrar."}
        {resultado.delivery?.reason ? ` ${resultado.delivery.reason}` : ""}
      </p>
    </div>
  );
}

export default function FichaUsuario({
  apiFetch, user, esPropia, resultado, guardandoPerfil, formatDateTime, roleLabel, showAlert,
  onCambiarPerfil, onGuardarNombre, onRestablecer, onEliminar, onVolver
}) {
  const [editando, setEditando] = useState(false);
  const [restableciendo, setRestableciendo] = useState(false);
  useEffect(() => { setEditando(false); }, [user.id]);

  const restablecer = async () => {
    setRestableciendo(true);
    await onRestablecer(user);
    setRestableciendo(false);
  };

  const nombre = user.full_name || user.username;
  return (
    <Hoja
      clave={user.id}
      etiqueta={`Ficha de ${nombre}`}
      volver="Usuarios"
      onVolver={onVolver}
      avatar={<Avatar nombre={nombre} enLinea={Boolean(user.is_online)} grande />}
      identidad={editando ? (
        <EditarNombre user={user} onCerrar={() => setEditando(false)} onGuardar={onGuardarNombre} />
      ) : (
        <>
          <div className="us-nombre">
            <h2 title={nombre}>{nombre}</h2>
            <button type="button" className="us-lapiz" onClick={() => setEditando(true)} aria-label="Corregir nombre" title="Corregir nombre"><Icon name="edit" /></button>
          </div>
          <p><span>{user.username}</span><span>{user.email}</span></p>
        </>
      )}
      lado={editando ? null : (
        <>
          <strong>{roleLabel(user.role)}</strong>
          <span>{user.is_online ? "En línea" : "Sin conexión"}</span>
        </>
      )}
    >
      {resultado?.temp_password ? <ClaveTemporal resultado={resultado} showAlert={showAlert} /> : null}
      <div className="us-columnas">
        <section aria-labelledby="us-cuenta">
          <h3 id="us-cuenta">Cuenta</h3>
          <div className="us-campo">
            <label htmlFor="us-perfil">Perfil</label>
            <select id="us-perfil" className="us-in" value={user.role} onChange={(event) => onCambiarPerfil(user, event.target.value)} disabled={esPropia || guardandoPerfil}>
              {PERFILES.map((perfil) => <option key={perfil.valor} value={perfil.valor}>{perfil.titulo}</option>)}
            </select>
            <p>{guardandoPerfil ? "Guardando perfil…" : perfilDe(user.role).descripcion}</p>
          </div>
          <dl className="us-datos">
            <div><dt>Último acceso</dt><dd>{momentoCorto(user.last_login_at) || "Todavía no ha entrado"}</dd></div>
            <div><dt>Sesiones activas</dt><dd>{user.active_sessions || 0}</dd></div>
            <div><dt>Cuenta creada</dt><dd title={formatDateTime(user.created_at)}>{momentoCorto(user.created_at)}</dd></div>
            <div><dt>Último cambio</dt><dd title={formatDateTime(user.updated_at)}>{momentoCorto(user.updated_at)}</dd></div>
          </dl>
        </section>
        <div className="us-columna">
          <section aria-labelledby="us-contrasena">
            <h3 id="us-contrasena">Contraseña</h3>
            <p className={user.force_password_change ? "us-pendiente" : ""}>
              {user.force_password_change
                ? "Todavía usa la contraseña temporal. Tendrá que cambiarla al entrar."
                : "Ya eligió su propia contraseña."}
            </p>
            {esPropia ? (
              <p className="us-nota">La tuya se cambia desde Mi perfil.</p>
            ) : (
              <button type="button" className="us-btn" onClick={restablecer} disabled={restableciendo}>
                <Icon name="key" />{restableciendo ? "Generando…" : "Generar contraseña temporal"}
              </button>
            )}
          </section>
          <AccesosAdicionales apiFetch={apiFetch} user={user} disabled={esPropia} />
        </div>
        <section className="us-baja" aria-label="Eliminar la cuenta">
          {esPropia ? (
            <p>Esta es tu cuenta. Otro administrador puede cambiar tu perfil o eliminarla.</p>
          ) : (
            <>
              <p>Eliminar la cuenta cierra sus sesiones y le quita el acceso.</p>
              <MantenerParaEliminar key={user.id} onEliminar={() => onEliminar(user)} onToque={() => showAlert(`Mantén presionado para eliminar la cuenta de ${nombre}.`)} />
            </>
          )}
        </section>
      </div>
    </Hoja>
  );
}
