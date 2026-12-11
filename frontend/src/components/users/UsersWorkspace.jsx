import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "../Icon";
import FichaUsuario from "./FichaUsuario";
import NuevoUsuario from "./NuevoUsuario";
import TelegramAccesos, { useChatsTelegram } from "./TelegramAccesos";
import { FalloDeCarga, Lista } from "./piezas";
import { PERFILES, agruparUsuarios, momentoCorto, plural } from "./usuariosDatos";
import "./usuarios.css";

const ANCHO_TELEFONO = 760; // el mismo corte de usuarios.css
const FORM_VACIO = { full_name: "", email: "", role: "operator" };

// Usuarios y accesos: la lista del equipo sobre una bandeja y, levantada al lado, la ficha
// de la persona elegida. Las altas ocurren en la misma hoja. Telegram usa la misma estructura.
export default function UsersWorkspace({
  apiFetch,
  creatingUser,
  formatDateTime,
  handleCreateUser,
  handleDeleteUser,
  handleResetUserPassword,
  handleUpdateUserName,
  handleUpdateUserRole,
  handleUserFormChange,
  latestUserResult,
  loadUsers,
  loadingUsers,
  roleLabel,
  safeUsers,
  savingUserRoleId,
  selectedUser,
  session,
  setSelectedUserId,
  setUserForm,
  showAlert,
  userForm,
  usersError
}) {
  const raiz = useRef(null);
  const [pestana, setPestana] = useState("usuarios");
  const [agregando, setAgregando] = useState(false);
  const [enHoja, setEnHoja] = useState(false); // solo cuenta en pantallas angostas: lista o ficha
  const [busqueda, setBusqueda] = useState("");
  const [perfil, setPerfil] = useState("");
  const [recarga, setRecarga] = useState(0);
  const telegram = useChatsTelegram({ apiFetch, showAlert });

  // La bandeja llena lo que queda de ventana bajo la barra de la app.
  useLayoutEffect(() => {
    const medir = () => {
      const arriba = raiz.current.getBoundingClientRect().top + window.scrollY;
      raiz.current.style.setProperty("--us-arriba", `${Math.round(arriba)}px`);
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, []);

  // Al crearse la cuenta, la misma hoja pasa a ser su ficha con la contraseña temporal.
  const creadoId = latestUserResult?.user?.id ?? null;
  useEffect(() => {
    if (!creadoId) return;
    setAgregando(false);
    setBusqueda("");
    setPerfil("");
  }, [creadoId]);

  // En el teléfono la ficha reemplaza a la lista: al abrirla se empieza arriba y con el foco
  // en "volver"; al cerrarla la lista queda donde estaba, con el foco en la misma persona.
  const hojaAbierta = enHoja || agregando;
  const desplazado = useRef(0);
  const [elegida, setElegida] = useState(false); // ya abrió alguna ficha en esta pestaña
  const antes = useRef(false);
  useLayoutEffect(() => {
    if (antes.current === hojaAbierta) return;
    antes.current = hojaAbierta;
    if (raiz.current.clientWidth > ANCHO_TELEFONO) return;
    if (hojaAbierta) {
      window.scrollTo(0, 0);
      if (!raiz.current.querySelector(".us-hoja")?.contains(document.activeElement)) raiz.current.querySelector(".us-volver")?.focus({ preventScroll: true });
    } else {
      window.scrollTo(0, desplazado.current);
      raiz.current.querySelector('.us-fila[aria-current="true"]')?.focus({ preventScroll: true });
    }
  }, [hojaAbierta]);
  const abrirHoja = (abrir) => {
    if (abrir && !hojaAbierta) desplazado.current = window.scrollY;
    if (abrir) setElegida(true);
    setEnHoja(abrir);
  };

  const cambiarPestana = (clave) => { setPestana(clave); setAgregando(false); setEnHoja(false); setElegida(false); desplazado.current = 0; };
  const elegir = (id) => { setAgregando(false); setSelectedUserId(id); abrirHoja(true); };
  const cerrarHoja = () => { setAgregando(false); setEnHoja(false); };
  const cancelarAlta = () => { setUserForm(FORM_VACIO); cerrarHoja(); };
  const actualizar = () => {
    if (pestana === "usuarios") { loadUsers?.(); return; }
    telegram.cargar();
    setRecarga((valor) => valor + 1);
  };

  const enLinea = safeUsers.filter((user) => user.is_online).length;
  const administradores = safeUsers.filter((user) => user.role === "admin").length;
  const grupos = agruparUsuarios(safeUsers, { busqueda, perfil });
  const propia = session?.user?.id;

  return (
    <section className="us no-print" ref={raiz}>
      <header className="us-cabeza">
        <div>
          <h1>Usuarios y accesos</h1>
          <p>
            {safeUsers.length
              ? `${plural(safeUsers.length, "cuenta", "cuentas")}, ${enLinea} en línea. ${plural(administradores, "administrador", "administradores")}.`
              : loadingUsers ? "Cargando cuentas…" : usersError ? "No se pudieron cargar las cuentas." : "Todavía no hay cuentas."}
          </p>
        </div>
        <div className="us-acciones">
          <button type="button" className="us-btn is-callado" onClick={actualizar} disabled={pestana === "usuarios" && loadingUsers}><Icon name="refresh" />Actualizar</button>
          <button type="button" className="us-btn is-primario" onClick={() => { abrirHoja(true); setAgregando(true); }} disabled={agregando}>
            <Icon name={pestana === "usuarios" ? "userCreated" : "plus"} />{pestana === "usuarios" ? "Nuevo usuario" : "Autorizar chat"}
          </button>
        </div>
      </header>

      <div className="us-pestanas" role="group" aria-label="Qué accesos ver">
        <button type="button" aria-pressed={pestana === "usuarios"} onClick={() => cambiarPestana("usuarios")}>Usuarios</button>
        <button type="button" aria-pressed={pestana === "telegram"} onClick={() => cambiarPestana("telegram")}>
          Telegram{telegram.pendientes ? <span>{telegram.pendientes} por autorizar</span> : null}
        </button>
      </div>

      {pestana === "telegram" ? (
        <TelegramAccesos
          apiFetch={apiFetch}
          showAlert={showAlert}
          telegram={telegram}
          recarga={recarga}
          agregando={agregando}
          onCerrarAlta={() => setAgregando(false)}
          enHoja={enHoja}
          setEnHoja={abrirHoja}
          elegida={elegida}
        />
      ) : (
        <div className="us-mesa" data-panel={hojaAbierta ? "hoja" : "lista"} data-elegida={elegida || undefined}>
          <div className="us-lado">
            <div className="us-filtros">
              <label className="us-buscar">
                <Icon name="search" />
                <input type="search" className="us-in" aria-label="Buscar por nombre, correo o usuario" placeholder="Buscar" value={busqueda} onChange={(event) => setBusqueda(event.target.value)} />
              </label>
              <select className="us-in" aria-label="Perfil" value={perfil} onChange={(event) => setPerfil(event.target.value)}>
                <option value="">Todos los perfiles</option>
                {PERFILES.map((item) => <option key={item.valor} value={item.valor}>{item.titulo}</option>)}
              </select>
            </div>
            <Lista
              aviso={usersError ? <FalloDeCarga titulo="No se pudieron cargar las cuentas" detalle={usersError} conDatos={safeUsers.length > 0} onReintentar={() => loadUsers()} /> : null}
              etiqueta="Usuarios"
              elegido={agregando ? null : selectedUser?.id}
              onElegir={elegir}
              grupos={grupos.map((grupo) => ({
                ...grupo,
                filas: grupo.filas.map((user) => ({
                  id: user.id,
                  titulo: user.full_name || user.username,
                  detalle: `${roleLabel(user.role)}${user.is_online ? "" : ` · ${momentoCorto(user.last_login_at) || "sin entrar"}`}`,
                  enLinea: Boolean(user.is_online),
                  etiqueta: user.id === propia ? "Tú" : user.accesos ? `+${plural(user.accesos, "acceso", "accesos")}` : ""
                }))
              }))}
            >
              {loadingUsers && !safeUsers.length ? <p className="us-vacio">Cargando usuarios…</p> : null}
              {safeUsers.length && !grupos.length ? (
                <div className="us-vacio">
                  <strong>Nadie coincide</strong>
                  <button type="button" className="us-btn" onClick={() => { setBusqueda(""); setPerfil(""); }}>Quitar filtros</button>
                </div>
              ) : null}
            </Lista>
          </div>

          {agregando ? (
            <NuevoUsuario form={userForm} creando={creatingUser} onCambio={handleUserFormChange} onCrear={handleCreateUser} onCancelar={cancelarAlta} />
          ) : selectedUser ? (
            <FichaUsuario
              apiFetch={apiFetch}
              user={selectedUser}
              esPropia={propia === selectedUser.id}
              resultado={latestUserResult?.user?.id === selectedUser.id ? latestUserResult : null}
              guardandoPerfil={savingUserRoleId === selectedUser.id}
              formatDateTime={formatDateTime}
              roleLabel={roleLabel}
              showAlert={showAlert}
              onCambiarPerfil={handleUpdateUserRole}
              onGuardarNombre={handleUpdateUserName}
              onRestablecer={handleResetUserPassword}
              onEliminar={async (user) => { await handleDeleteUser(user); cerrarHoja(); }}
              onVolver={cerrarHoja}
            />
          ) : (
            <section className="us-hoja is-vacia"><p className="us-vacio">{loadingUsers ? "Cargando…" : usersError ? "Sin la lista no hay ficha que mostrar." : "Elige a una persona de la lista."}</p></section>
          )}
        </div>
      )}
    </section>
  );
}
