export const MANAGER_NAVIGATION = [
  { key: "requests", label: "Consultas e informes", icon: "records", helper: "Informes PDF gerenciales" },
  { key: "barriosSinAguas", label: "Barrios sin Aguas", icon: "map", helper: "Alcaldía sin registro en Aguas" },
  { key: "inspecciones", label: "Inspecciones", icon: "activity", helper: "Consulta y desempeño" },
  { key: "entregas", label: "Control de entregas", icon: "archive", helper: "Seguimiento de reparto" },
  { key: "records", label: "Clandestinos", icon: "records", helper: "Fichas y evidencias" },
  { key: "lookup", label: "Buscar clave", icon: "search", helper: "Consulta del padrón" },
  { key: "sigTerritorial", label: "SIG Territorial", icon: "map", helper: "Cartografía institucional" },
  { key: "fieldValidation", label: "Puntos GPS", icon: "map", helper: "Consulta territorial" },
  { key: "planos", label: "Planos autorizados", icon: "map", helper: "Aprobados y publicados" },
  { key: "pozos", label: "Pozos", icon: "water", helper: "Inventario y calidad del agua" },
  { key: "teamActivity", label: "Actividad del equipo", icon: "users", helper: "Seguimiento institucional" },
  { key: "fallas", label: "Fallas del equipo", icon: "fallas", helper: "Lo que no se pudo guardar" }
];

// A qué pantalla lleva un trabajo del equipo para Gerencia: la suya si la puede abrir y,
// si no tiene, la lista de actividad.
export const vistaGerencia = (enlace) => {
  const vista = { banco: "records", map: "fieldValidation" }[enlace?.view] || enlace?.view;
  return MANAGER_NAVIGATION.some((item) => item.key === vista) ? vista : "teamActivity";
};

// "Mi día" es la portada del equipo de campo; administración y Gerencia tienen su tablero.
export const ROLES_CAMPO = ["operator", "validadora_campo"];
export const esConsulta = role => ["comercializacion", "reclamos"].includes(role);
export const canOpenWorkspace = (role, view) => esConsulta(role) ? view === "lookup" : view === "midia" ? ROLES_CAMPO.includes(role) : ["servicios", "estilosImpresion"].includes(view) ? role === "admin" : role !== "gerente" || view === "dashboard" || MANAGER_NAVIGATION.some((item) => item.key === view);
