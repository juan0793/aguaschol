import { getPool } from "../config/db.js";
import { TECNICO_ROLES } from "./bancoClandestinosService.js";

// De quién es "lo mío". Un técnico siempre es él mismo. En la vista previa de perfil la
// sesión es de administración, que no tiene trabajo asignado: ahí se mira el día de un
// técnico real (el pedido en ?tecnico= o, sin pedirlo, el que más reclamos tiene esperando).

const listarTecnicos = async (rol) => {
  const [filas] = await getPool().query(
    `SELECT app_users.id, COALESCE(NULLIF(app_users.full_name, ''), app_users.username) AS nombre, app_users.role,
       (SELECT COUNT(*) FROM entrega_reclamos
          INNER JOIN personal_campo ON personal_campo.id = entrega_reclamos.responsable_id
        WHERE personal_campo.user_id = app_users.id AND entrega_reclamos.estado = 'SIN_RESPUESTA') AS esperan
     FROM app_users
     WHERE app_users.is_active = 1 AND app_users.role IN (?)
     ORDER BY app_users.role = ? DESC, nombre`,
    [TECNICO_ROLES, rol]
  );
  return filas.map((fila) => ({ id: Number(fila.id), nombre: fila.nombre, role: fila.role, esperan: Number(fila.esperan) }));
};

// Pura: a quién se mira. Primero el pedido; si no, quien más espera dentro del mismo perfil.
export const elegirObservado = (tecnicos = [], pedido = 0, rol = "") => {
  const exacto = tecnicos.find((item) => item.id === Number(pedido));
  if (exacto) return exacto;
  const delPerfil = tecnicos.filter((item) => item.role === rol);
  const lista = delPerfil.length ? delPerfil : tecnicos;
  return lista.reduce((mejor, item) => (!mejor || item.esperan > mejor.esperan ? item : mejor), null);
};

export const tecnicoObservado = async (query = {}, user) => {
  if (!user?.preview) return { tecnico: { id: Number(user?.id) || 0, nombre: user?.full_name || user?.username || "", role: user?.role }, tecnicos: null };
  const tecnicos = await listarTecnicos(user.role);
  const tecnico = elegirObservado(tecnicos, query.tecnico, user.role);
  return {
    tecnico: tecnico ? { id: tecnico.id, nombre: tecnico.nombre, role: tecnico.role } : { id: 0, nombre: "", role: user.role },
    tecnicos: tecnicos.map(({ id, nombre }) => ({ id, nombre }))
  };
};

export const personalDe = async (userId) => {
  if (!userId) return null;
  const [filas] = await getPool().query("SELECT id, nombre_completo FROM personal_campo WHERE user_id = ? AND activo = 1 LIMIT 1", [userId]);
  return filas[0] ? { id: Number(filas[0].id), nombre: filas[0].nombre_completo } : null;
};
