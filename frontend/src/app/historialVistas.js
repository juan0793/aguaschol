// Historial de módulos. Los enlaces internos de cada módulo gestionan su propio hash.
export function cambiarVista(estado, destino, sesion, volver = false) {
  const vista = typeof destino === "function" ? destino(estado.vista) : destino;
  const anteriores = estado.sesion === sesion ? estado.anteriores : [];
  if (vista === estado.vista) return estado;
  const historial = volver || anteriores.at(-1) === vista
    ? anteriores.slice(0, -1)
    : [...anteriores.slice(-29), estado.vista];
  return { vista, sesion, anteriores: estado.sesion === sesion ? historial : [] };
}
