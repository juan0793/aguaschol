// Banco de Usuarios y accesos con datos ficticios (window.__fallar = true: todo falla; ?telegram=nuevo: el bot todavía sin conteo).
// La misma pantalla dentro de la app: qa-shell-preview.html?vista=/usuarios
import { useState } from "react";
import { createRoot } from "react-dom/client";
import "../src/styles.css";
import UsersWorkspace from "../src/components/users/UsersWorkspace.jsx";
import { createUserAdminActions } from "../src/modules/users/createUserAdminActions.js";
import { createUserLoaders } from "../src/modules/users/createUserLoaders.js";
import { useUsersState } from "../src/modules/users/useUsersState.js";
import { formatDateTime } from "../src/utils/datesAndBusiness.js";
import { roleLabel } from "../src/utils/formatting.js";
import { responderUsuarios, usuariosQa } from "../src/qa/usuariosQa.js";

const avisos = (window.__avisos = []);
const consultas = (window.__consultas = []);
const apiFetch = async (ruta = "", opciones = {}) => {
  if (window.__fallar) throw new Error("Sin conexión con el servidor.");
  consultas.push(`${opciones.method || "GET"} ${ruta}`);
  return { ok: true, status: 200, json: async () => structuredClone(responderUsuarios(ruta, opciones) ?? []) };
};

function QA() {
  const estado = useUsersState();
  const [, redibujar] = useState(0);
  window.__redibujar = () => redibujar((valor) => valor + 1);
  const comunes = { ...estado, apiFetch, clearSession: () => {}, showAlert: (texto) => avisos.push(texto), loadAuditLogs: () => {} };
  const { loadUsers } = createUserLoaders({ ...comunes, isAdmin: true, isAuthenticated: true });
  const acciones = createUserAdminActions({ ...comunes, loadUsers });
  useState(() => { loadUsers(); });
  const selectedUser = estado.users.find((user) => user.id === estado.selectedUserId) ?? estado.latestUserResult?.user ?? estado.users[0] ?? null;
  return (
    <main className="admin-layout admin-layout-logs" style={{ padding: 16 }}>
      <section className="admin-content admin-content-logs">
        <UsersWorkspace
          {...comunes}
          {...acciones}
          loadUsers={loadUsers}
          formatDateTime={formatDateTime}
          roleLabel={roleLabel}
          safeUsers={estado.users}
          selectedUser={selectedUser}
          session={{ user: usuariosQa.find((user) => user.id === 1) }}
        />
      </section>
    </main>
  );
}

createRoot(document.getElementById("root")).render(<QA />);
