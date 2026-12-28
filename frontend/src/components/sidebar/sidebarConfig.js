const itemLabels = {
  midia: "Mi día",
  inspecciones: "Inspecciones",
  entregas: "Control de entregas",
  reclamos: "Reclamos de entrega",
  servicios: "Reclamos de servicio",
  sigTerritorial: "SIG Territorial",
  records: "Fichas clandestinas",
  fieldValidation: "Control territorial GPS",
  mapReports: "Reportes de levantamiento",
  planos: "Planos y croquis",
  pozos: "Pozos",
  executiveReport: "Mapa de operaciones",
  requests: "Consultas",
  barriosSinAguas: "Barrios sin Aguas",
  logs: "Auditoría",
  notes: "Apuntes",
  teamActivity: "Actividad del equipo",
  fallas: "Fallas",
  estilosImpresion: "Impresión"
};

const routeViews = {
  "/mi-dia": "midia",
  "/dashboard": "dashboard",
  "/tablero": "dashboard",
  "/operaciones": "executiveReport",
  "/perfil": "profile",
  "/inspecciones": "inspecciones",
  "/entregas": "entregas",
  "/reclamos": "reclamos",
  "/reclamos-servicio": "servicios",
  "/clandestinos": "records",
  "/buscar": "lookup",
  "/sig-territorial": "sigTerritorial",
  "/mapa": "map",
  "/control-territorial": "fieldValidation",
  "/reportes-gps": "mapReports",
  "/planos": "planos",
  "/pozos": "pozos",
  "/informes": "requests",
  "/barrios-sin-aguas": "barriosSinAguas",
  "/barrios": "barrioCodes",
  "/padron": "padron",
  "/importacion": "importacion",
  "/actividad-equipo": "teamActivity",
  "/fallas-equipo": "fallas",
  "/impresion": "estilosImpresion",
  "/estilos-impresion": "estilosImpresion",
  "/auditoria": "logs",
  "/usuarios": "users",
  "/apuntes": "notes"
};

export const getWorkspaceViewFromPath = (pathname = "") => routeViews[String(pathname).replace(/\/$/, "").toLowerCase()] ?? null;

// Ruta canonica de cada vista (la primera declarada en routeViews). Las vistas sin ruta propia
// vuelven a "/" para que una recarga no reabra la ultima vista enlazada.
const viewPaths = Object.entries(routeViews).reduce((paths, [path, view]) => (paths[view] ? paths : { ...paths, [view]: path }), {});
export const getPathForWorkspaceView = (view) => viewPaths[view] ?? "/";

// Los dos tipos de reclamo van juntos bajo "Reclamos", con el nombre corto; el buscador y el
// encabezado siguen usando el nombre completo. Quien solo tiene uno lo ve como un renglón más.
const SUBGRUPOS = [{ titulo: "Reclamos", nombres: { reclamos: "Entrega", servicios: "Servicio" } }];
const agrupar = (items) => SUBGRUPOS.reduce((lista, { titulo, nombres }) => (
  Object.keys(nombres).every((key) => lista.some((item) => item.key === key))
    ? lista.map((item) => (nombres[item.key] ? { ...item, subgrupo: titulo, corto: nombres[item.key] } : item))
    : lista
), items);

export const buildSidebarSections = (items = [], dashboardItem = null) => {
  const byKey = new Map(items.map((item) => [item.key, { ...item, label: itemLabels[item.key] || item.label }]));
  const take = (keys) => keys.map((key) => byKey.get(key)).filter(Boolean);

  return [
    { key: "dashboard", title: "Inicio", helper: "Vista general", icon: "home", collapsible: true, items: [dashboardItem, ...take(["notes"])].filter(Boolean) },
    { key: "operacion", title: "Operación", helper: "Procesos diarios", icon: "activity", collapsible: true, items: agrupar(take(["midia", "records", "inspecciones", "entregas", "reclamos", "servicios", "lookup"])) },
    { key: "gestion", title: "Gestión", helper: "Datos y administración", icon: "records", collapsible: true, items: take(["cobranza", "requests", "padron", "barrioCodes", "barriosSinAguas"]) },
    { key: "territorio", title: "Territorio", helper: "Mapas y zonas", icon: "map", collapsible: true, items: take(["sigTerritorial", "map", "fieldValidation", "mapReports", "planos", "pozos"]) },
    { key: "sistema", title: "Sistema", helper: "Cuenta y configuración", icon: "settings", collapsible: true, items: take(["users", "teamActivity", "logs", "fallas", "estilosImpresion", "profile"]) }
  ].filter((section) => section.items.length);
};
