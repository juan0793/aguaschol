// Cliente HTTP del modulo Control de Entregas. Recibe el `apiFetch` global de la
// aplicacion para reutilizar sesion, cabeceras y manejo de credenciales.

const json = async (response) => {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.message || "No fue posible completar la operación."), {
    status: response.status
  });
  return data;
};

const jsonBody = (payload) => ({ headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });

const query = (params = {}) => {
  const search = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    search.set(key, value);
  });
  const text = search.toString();
  return text ? `?${text}` : "";
};

export const createEntregasApi = (apiFetch) => ({
  config: () => apiFetch("/entregas/config").then(json),
  resumen: (params = {}) => apiFetch(`/entregas/resumen${query(params)}`).then(json),
  avanceMes: () => apiFetch("/entregas/avance-mes").then(json),
  prioridad: (params = {}) => apiFetch(`/entregas/prioridad${query(params)}`).then(json),
  planBarrios: (params = {}) => apiFetch(`/entregas/plan${query(params)}`).then(json),
  guardarPlan: (payload) => apiFetch("/entregas/plan", { method: "POST", ...jsonBody(payload) }).then(json),

  cerrarCiclo: (payload) => apiFetch("/entregas/ciclos/cerrar", { method: "POST", ...jsonBody(payload) }).then(json),
  descartes: (params = {}) => apiFetch(`/entregas/descartes${query(params)}`).then(json),
  exclusiones: () => apiFetch("/entregas/exclusiones").then(json),
  agregarExclusiones: (payload) => apiFetch("/entregas/exclusiones", { method: "POST", ...jsonBody(payload) }).then(json),
  quitarExclusion: (id) => apiFetch(`/entregas/exclusiones/${id}`, { method: "DELETE" }).then(json),
  solares: () => apiFetch("/entregas/solares").then(json),
  fichaSolar: (llave) => apiFetch(`/entregas/solares/ficha${query({ llave })}`).then(json),
  agregarSolares: (payload) => apiFetch("/entregas/solares", { method: "POST", ...jsonBody(payload) }).then(json),
  descartarSolar: (payload) => apiFetch("/entregas/solares/descartar", { method: "POST", ...jsonBody(payload) }).then(json),
  quitarSolar: (id) => apiFetch(`/entregas/solares/${id}`, { method: "DELETE" }).then(json),

  personal: (params = {}) => apiFetch(`/entregas/personal${query(params)}`).then(json),
  crearPersonal: (payload) => apiFetch("/entregas/personal", { method: "POST", ...jsonBody(payload) }).then(json),
  actualizarPersonal: (id, payload) =>
    apiFetch(`/entregas/personal/${id}`, { method: "PATCH", ...jsonBody(payload) }).then(json),

  reparto: () => apiFetch("/entregas/reparto").then(json),
  repartoMapa: () => apiFetch("/entregas/reparto/mapa").then(json),
  asignarBarrio: (codigo, payload) =>
    apiFetch(`/entregas/reparto/barrios/${encodeURIComponent(codigo)}`, { method: "PUT", ...jsonBody(payload) }).then(json),
  asignarBarrios: (payload) => apiFetch("/entregas/reparto/lote", { method: "POST", ...jsonBody(payload) }).then(json),

  lotes: (params = {}) => apiFetch(`/entregas/lotes${query(params)}`).then(json),
  lote: (id) => apiFetch(`/entregas/lotes/${id}`).then(json),
  crearLote: (payload) => apiFetch("/entregas/lotes", { method: "POST", ...jsonBody(payload) }).then(json),
  actualizarLote: (id, payload) => apiFetch(`/entregas/lotes/${id}`, { method: "PATCH", ...jsonBody(payload) }).then(json),
  cerrarLote: (id, payload) => apiFetch(`/entregas/lotes/${id}/cerrar`, { method: "POST", ...jsonBody(payload) }).then(json),
  reabrirLote: (id, payload) => apiFetch(`/entregas/lotes/${id}/reabrir`, { method: "POST", ...jsonBody(payload) }).then(json),
  eliminarLote: (id, payload) => apiFetch(`/entregas/lotes/${id}`, { method: "DELETE", ...jsonBody(payload) }).then(json),
  comentarLote: (id, texto) => apiFetch(`/entregas/lotes/${id}/comentarios`, { method: "POST", ...jsonBody({ texto }) }).then(json),

  cuadre: () => apiFetch("/entregas/cuadre").then(json),
  corregirTotalBarrio: (codigo, payload) =>
    apiFetch(`/entregas/cuadre/barrios/${encodeURIComponent(codigo)}`, { method: "PUT", ...jsonBody(payload) }).then(json),
  quitarTotalBarrio: (codigo) => apiFetch(`/entregas/cuadre/barrios/${encodeURIComponent(codigo)}`, { method: "DELETE" }).then(json),
  agregarNoEntregadas: (id, payload) =>
    apiFetch(`/entregas/lotes/${id}/no-entregadas`, { method: "POST", ...jsonBody(payload) }).then(json),

  noEntregadas: (params = {}) => apiFetch(`/entregas/no-entregadas${query(params)}`).then(json),
  sugerirSobrantes: (lote,campo,prefijo,signal) =>
    apiFetch(`/entregas/no-entregadas${query({sugerir:1,lote,campo,prefijo})}`, {signal}).then(json),
  noEntregada: (id) => apiFetch(`/entregas/no-entregadas/${id}`).then(json),
  actualizarNoEntregada: (id, payload) =>
    apiFetch(`/entregas/no-entregadas/${id}`, { method: "PATCH", ...jsonBody(payload) }).then(json),
  eliminarNoEntregada: (id) => apiFetch(`/entregas/no-entregadas/${id}`, { method: "DELETE" }).then(json),
  registrarIntento: (id, payload) =>
    apiFetch(`/entregas/no-entregadas/${id}/intentos`, { method: "POST", ...jsonBody(payload) }).then(json),
  avisarTecnico: (id, payload) =>
    apiFetch(`/entregas/no-entregadas/${id}/avisos`, { method: "POST", ...jsonBody(payload) }).then(json),

  reportes: (params = {}) => apiFetch(`/entregas/reportes/semanales${query(params)}`).then(json),
  reportePreview: (params = {}) => apiFetch(`/entregas/reportes/semanales/preview${query(params)}`).then(json),
  reporte: (id) => apiFetch(`/entregas/reportes/semanales/${id}`).then(json),
  generarReporte: (payload) =>
    apiFetch("/entregas/reportes/semanales", { method: "POST", ...jsonBody(payload) }).then(json),
  generarCorreccion: (id, payload) =>
    apiFetch(`/entregas/reportes/semanales/${id}/correccion`, { method: "POST", ...jsonBody(payload) }).then(json),
  anularReporte: (id, payload) =>
    apiFetch(`/entregas/reportes/semanales/${id}/anular`, { method: "POST", ...jsonBody(payload) }).then(json),

  // Reutiliza el buscador de padrón ya existente para autocompletar abonado/clave.
  buscarClave: (value, field = "clave") =>
    apiFetch(`/claves/search?field=${field}&clave=${encodeURIComponent(value)}`).then(json)
});
