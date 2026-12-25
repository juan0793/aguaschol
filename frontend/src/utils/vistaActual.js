// La pantalla abierta en este momento. Va en cada petición (X-Vista) para saber qué pantallas
// le piden más al servidor en Actividad del equipo › Consumo. Es solo su nombre, sin datos.
let vista = "";
export const fijarVista = (clave) => { vista = clave || ""; };
export const vistaActual = () => vista || "inicio";
