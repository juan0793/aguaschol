import { CONSULTA_ROLES } from "../utils/userRoles.js";
// Lista cerrada: una ruta nueva no concede acceso gerencial por ser GET.
export const READ_ROUTES = {
  "/api/reports": /^\/manager\/RPT-\d{8}-\d{6}-[A-F0-9]{8}$/,
  "/api/inmuebles": /^\/(?:summary|clave\/[^/]+|\d+\/(?:history|aviso))?\/?$/,
  "/api/clandestinos": /^\/(?:config|expediente|seguimiento|fichas(?:\/ritmo)?|reportes|history\/[^/]+\/\d+|banco(?:\/(?:listado|refs))?)\/?$/,
  "/api/inspecciones": /^\/(?:config|tecnicos|resumen|stats(?:\/tablero)?|\d+(?:\/(?:tecnicos|gps|historial|print-data|print-history))?)?\/?$/,
  "/api/entregas": /^\/(?:config|resumen|avance-mes|plan|prioridad|cuadre|descartes|exclusiones|solares(?:\/ficha)?|personal|reparto(?:\/mapa)?|lotes(?:\/\d+)?|no-entregadas(?:\/\d+)?|reportes\/semanales(?:\/(?:preview|\d+))?)\/?$/,
  "/api/entregas/reclamos": /^\/(?:buscar|ubicaciones|sobrantes|\d+\/historial)?\/?$/,
  // Solo por la vista previa del perfil Reclamos; a Gerencia la rechaza el servicio.
  "/api/reclamos-servicio": /^\/(?:barrios|buscar|version)?\/?$/,
  // Solo por la vista previa de Comercialización; a Gerencia la rechaza el servicio.
  "/api/constancias": /^\/(?:revisar)?\/?$/,
  "/api/reclamos-comercial": /^\/(?:buscar)?\/?$/,
  // Estilo de las hojas: lo lee cualquiera que imprima.
  "/api/impresion": /^\/ajustes\/?$/,
  // Portada del técnico: entra aquí por la vista previa de perfil; a Gerencia la rechaza el servicio.
  "/api/mi-dia": /^\/?$/,
  "/api/claves": /^\/(?:buscador(?:\/plano)?|meta|alcaldia\/(?:meta|compare|search(?:\/[^/]+)?)|requests\/meta|services\/(?:report|accounts)|search(?:\/[^/]+)?)\/?$/,
  "/api/field-validation": /^\/(?:findings)?\/?$/,
  "/api/map-points": /^\/(?:diary-groups)?\/?$/,
  "/api/barrios": /^\/(?:lookup(?:\/[^/]+)?)?\/?$/,
  "/api/transport": /^\/?$/,
  "/api/admin/team-activity": /^\/?$/,
  "/api/railway": /^\/summary\/?$/,
  "/api/fallas": /^\/?$/,
  "/api/planos": /^\/(?:barrios|versiones|\d+\/elementos)\/?$/,
  "/api/pozos": /^\/?$/,
  "/api/gis": /^\/(?:config|health|barrios(?:\.geojson|\/report|\/\d+(?:\/summary)?)?|manzanas|quebradas|lotes(?:\/\d+)?|catastro(?:\/report|\/\d+)?|cruce\/resumen|search|resolve|levantamientos(?:\/\d+)?)\/?$/
};
export const QUERY_POSTS = {
  "/api/reports": ["/manager"],
  "/api/claves": ["/requests/run"],
  "/api/field-validation": ["/analytics"],
  "/api/map-points": ["/context"],
  "/api/clandestinos": ["/fichas/por-ids", "/fichas/compare-padrones"]
};

// Escrituras puntuales que Gerencia sí hace. Hoy solo una: avisar al técnico de un
// documento no entregado (la campana del técnico; no cambia datos de entregas).
export const MANAGER_WRITES = {
  "/api/entregas": [/^\/no-entregadas\/\d+\/avisos$/]
};

export const requireManagerAccess = (req, res, next) => {
  if (CONSULTA_ROLES.includes(req.authUser?.role)) {
    const cuenta = req.baseUrl === "/api/auth" && (
      (req.method === "GET" && req.path === "/me") ||
      (req.method === "POST" && ["/logout", "/change-password"].includes(req.path)) ||
      (req.authUser.preview && req.method === "DELETE" && req.path === "/preview"));
    if (cuenta) return next();
    const comercial = req.authUser.role === "comercializacion";
    const leer = req.method === "GET";
    const consulta = leer && req.baseUrl === "/api/claves" && req.path === "/consulta";
    const estilos = leer && req.baseUrl === "/api/impresion" && req.path === "/ajustes";
    const inspecciones = req.baseUrl === "/api/inspecciones" && (
      (leer && ["/", "/tecnicos"].includes(req.path)) ||
      (!req.authUser.preview && req.method === "POST" && req.path === "/"));
    const avisos = !req.authUser.preview && req.baseUrl === "/api/profile" && (
      (leer && req.path === "/avisos") || (req.method === "PATCH" && /^\/(?:messages\/\d+\/read|avisos\/quitar)$/.test(req.path)) ||
      // Avisos con la app cerrada en su propio dispositivo.
      (leer && req.path === "/push") || (["POST", "DELETE"].includes(req.method) && req.path === "/push/subscription"));
    const facturas = leer && req.baseUrl === "/api/entregas" && req.path === "/facturas-diarias";
    const constancias = req.baseUrl === "/api/constancias" && (
      (leer && ["/", "/revisar"].includes(req.path)) || (!req.authUser.preview && ((req.method === "POST" && req.path === "/") || (req.method === "DELETE" && /^\/\d+$/.test(req.path)))));
    // Reclamos de entrega y de servicio vistos desde su ventanilla: buscar, ver y registrar.
    const reclamos = req.baseUrl === "/api/reclamos-comercial" && (
      (leer && ["/", "/buscar"].includes(req.path)) || (!req.authUser.preview && req.method === "POST" && req.path === "/"));
    // Perfil "Reclamos" = supervisor de entregas: todo Control de entregas, Reclamos
    // de entrega y Reclamos de servicio
    // (cada ruta y servicio vuelve a validar el perfil) y los avisos de su campana.
    const supervisor = req.authUser.role === "reclamos" &&
      (["/api/entregas", "/api/entregas/reclamos", "/api/reclamos-servicio"].includes(req.baseUrl) || avisos);
    if (!req.authUser.force_password_change && (consulta || estilos || supervisor || (comercial && (inspecciones || facturas || avisos || constancias || reclamos)))) return next();
    return res.status(403).json({message:"Operación no disponible para este perfil."});
  }
  if (req.authUser?.role !== "gerente") return next();
  if (req.authUser.preview && req.baseUrl === "/api/auth" && req.method === "DELETE" && req.path === "/preview") return next();

  res.setHeader("Cache-Control", "private, no-store");

  const accountAction = req.baseUrl === "/api/auth" && (
    (req.method === "GET" && req.path === "/me") ||
    (req.method === "POST" && ["/logout", "/change-password"].includes(req.path))
  ) || (req.baseUrl === "/api/admin/team-activity" && req.method === "POST" && req.path === "/seen");
  // Los mensajes para todo el equipo también llegan a Gerencia: leerlos y marcarlos leídos.
  if (!req.authUser.preview && req.baseUrl === "/api/profile" && (
    (req.method === "GET" && req.path === "/avisos") || (req.method === "PATCH" && /^\/(?:messages\/\d+\/read|avisos\/quitar)$/.test(req.path)))) return next();
  // "Visto" de la campana solo mueve la marca de la propia cuenta; no toca datos operativos.
  if (accountAction) return next();

  const path = req.path.replace(/\/$/, "") || "/";
  const read = ["GET", "HEAD"].includes(req.method);
  const media = (req.baseUrl === "" && /^\/(?:api\/)?uploads\/[^/]+$/.test(path)) ||
    (["/planos-pdf", "/api/planos-pdf"].includes(req.baseUrl) && /^\/[^/]+$/.test(path));
  const query = req.method === "POST" && (QUERY_POSTS[req.baseUrl]?.includes(path) ||
    (req.baseUrl === "/api/reports" && /^\/manager\/RPT-\d{8}-\d{6}-[A-F0-9]{8}\/events$/.test(path)));
  const write = req.method === "POST" && Boolean(MANAGER_WRITES[req.baseUrl]?.some((ruta) => ruta.test(path)));
  if ((read && (READ_ROUTES[req.baseUrl]?.test(path) || media)) || query || write) return next();

  return res.status(403).json({ message: "Gerencia General no tiene permiso para esta operación." });
};
