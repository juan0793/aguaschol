import { KeyRound, Pencil, ShieldCheck, UserRound } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { roleLabel } from "../../utils/formatting.js";
import "./miCuenta.css";

const limpiarNombre = (value) => String(value ?? "").replace(/\s+/g, " ").trim();

const formatoFecha = (value) => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("es-HN", { dateStyle: "medium", timeStyle: "short" }).format(date);
};

// Mi perfil › Mi cuenta: nombre con que aparece el usuario en la app, datos de acceso y
// contraseña. Solo la administración cambia su propio nombre; el rol nunca cambia aquí.
export function MiCuenta({ apiFetch, user, canRename, onChangePassword, onNameChanged, showAlert }) {
  const inputId = useId();
  const ayudaId = useId();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(user?.full_name ?? "");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!editando) setNombre(user?.full_name ?? "");
  }, [editando, user?.full_name]);

  const limpio = limpiarNombre(nombre);
  const sinCambios = limpio === limpiarNombre(user?.full_name);
  const invalido = limpio.length < 3 ? "Escribe tu nombre completo (al menos 3 letras)." : limpio.length > 180 ? "El nombre no puede pasar de 180 caracteres." : "";

  const cancelar = () => {
    setEditando(false);
    setError("");
    setNombre(user?.full_name ?? "");
  };

  const guardar = async (event) => {
    event.preventDefault();
    if (sinCambios) return cancelar();
    if (invalido) return setError(invalido);
    setGuardando(true);
    setError("");
    try {
      const response = await apiFetch("/profile/name", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ full_name: limpio })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data?.message || "No se pudo guardar el nombre.");
      onNameChanged?.(data.full_name || limpio);
      setEditando(false);
      const fichas = Number(data.fichas || 0);
      showAlert?.(`Nombre actualizado correctamente: ahora apareces como ${data.full_name || limpio}.${fichas ? ` También se actualizó en ${fichas} ficha${fichas === 1 ? "" : "s"}.` : ""}`);
    } catch (saveError) {
      setError(saveError.message);
    } finally {
      setGuardando(false);
    }
  };

  const ultimoIngreso = formatoFecha(user?.last_login_at);
  const creada = formatoFecha(user?.created_at);
  const sesiones = Number(user?.active_sessions || 0);

  return (
    <article className="profile-panel mc" aria-labelledby={`${inputId}-titulo`}>
      <div className="profile-panel-head">
        <div>
          <p className="sheet-kicker">Mi cuenta</p>
          <h3 id={`${inputId}-titulo`}><UserRound size={20} />Datos de la cuenta</h3>
        </div>
      </div>

      <div className="mc-fila mc-nombre">
        <span className="mc-etiqueta">Nombre que se muestra</span>
        {editando ? (
          <form className="mc-form" onSubmit={guardar} noValidate>
            <label className="mc-oculto" htmlFor={inputId}>Nombre completo</label>
            <input
              id={inputId}
              type="text"
              value={nombre}
              maxLength={180}
              autoComplete="name"
              autoFocus
              aria-describedby={ayudaId}
              aria-invalid={Boolean(error) || undefined}
              onChange={(event) => { setNombre(event.target.value); setError(""); }}
              onKeyDown={(event) => { if (event.key === "Escape") cancelar(); }}
              disabled={guardando}
            />
            <div className="mc-acciones">
              <button type="submit" className="mc-primario" disabled={guardando || sinCambios}>
                {guardando ? "Guardando…" : "Guardar"}
              </button>
              <button type="button" className="mc-secundario" onClick={cancelar} disabled={guardando}>Cancelar</button>
            </div>
            <p id={ayudaId} className={error ? "mc-error" : "mc-ayuda"} role={error ? "alert" : undefined}>
              {error || "Así apareces en el saludo, el menú, el chat y las fichas que firmas. Tu rol de administrador no cambia."}
            </p>
          </form>
        ) : (
          <div className="mc-valor-linea">
            <strong className="mc-valor">{user?.full_name || "Sin nombre"}</strong>
            {canRename ? (
              <button type="button" className="mc-secundario" onClick={() => setEditando(true)}>
                <Pencil size={15} aria-hidden="true" />Cambiar nombre
              </button>
            ) : (
              <small className="mc-ayuda">Para corregir tu nombre, pídelo a administración.</small>
            )}
          </div>
        )}
      </div>

      <dl className="mc-datos">
        <div className="mc-fila">
          <dt className="mc-etiqueta">Rol</dt>
          <dd><span className="mc-rol"><ShieldCheck size={15} aria-hidden="true" />{roleLabel(user?.role)}</span></dd>
        </div>
        <div className="mc-fila">
          <dt className="mc-etiqueta">Usuario para entrar</dt>
          <dd className="mc-mono">{user?.username || "—"}</dd>
        </div>
        <div className="mc-fila">
          <dt className="mc-etiqueta">Correo</dt>
          <dd>{user?.email || "Sin correo"}</dd>
        </div>
        {ultimoIngreso ? (
          <div className="mc-fila">
            <dt className="mc-etiqueta">Último ingreso</dt>
            <dd>{ultimoIngreso}{sesiones > 1 ? ` · ${sesiones} sesiones abiertas` : ""}</dd>
          </div>
        ) : null}
        {creada ? (
          <div className="mc-fila">
            <dt className="mc-etiqueta">Cuenta creada</dt>
            <dd>{creada}</dd>
          </div>
        ) : null}
      </dl>

      {onChangePassword ? (
        <div className="mc-pie">
          <button type="button" className="mc-secundario" onClick={onChangePassword}>
            <KeyRound size={15} aria-hidden="true" />Cambiar contraseña
          </button>
        </div>
      ) : null}
    </article>
  );
}
