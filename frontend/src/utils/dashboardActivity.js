export const humanizeDashboardActivity = (log) => {
  const actor = log?.actor_name || log?.actor_email || "Sistema";
  const summary = String(log?.summary || "").trim();
  const entityId = log?.entity_id ? String(log.entity_id) : "";

  if (log?.action === "map_point.created") {
    return `${actor} agregó un punto de campo al mapa`;
  }
  if (log?.action === "inmueble.created") {
    return `${actor} creó la ficha ${entityId || summary.replace(/^Ficha\s+/i, "") || "reciente"}`;
  }
  if (log?.action === "inmueble.updated") {
    return `${actor} actualizó la ficha ${entityId || summary.replace(/^Ficha\s+/i, "") || "reciente"}`;
  }
  if (log?.action === "inmueble.photo_attached") {
    return `${actor} adjuntó fotografía a ${entityId || "una ficha"}`;
  }
  if (log?.action === "auth.login") {
    return `${actor} inició sesión en el sistema`;
  }
  if (log?.action === "auth.logout") {
    return `${actor} cerró sesión`;
  }
  if (log?.action === "transport.route_alert") {
    return summary || `Se generó una alerta operativa`;
  }

  return summary || `${actor} registro actividad operativa`;
};
