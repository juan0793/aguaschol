// Reglas puras de la difusión: un mismo mensaje para todo el equipo.
// Lo usan difusionService.js y el aviso "Completado" de Control de entregas.

// Lo importante lo ven todos los perfiles. Un rol nuevo se agrega aquí (una prueba lo recuerda).
export const ROLES_DIFUSION = ["admin", "gerente", "operator", "validadora_campo", "transport", "comercializacion", "reclamos"];
export const LARGO_DIFUSION = 1000;

const fail = (message, status = 400) => Object.assign(new Error(message), { status, statusCode: status });

export const normalizarDifusion = (texto) => {
  const body = String(texto ?? "").replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (body.length < 3) throw fail("Escribe el mensaje que va a recibir el equipo.");
  if (body.length > LARGO_DIFUSION) throw fail(`El mensaje no puede pasar de ${LARGO_DIFUSION} caracteres.`);
  return body;
};

// Solo administración, y nunca mientras prueba otro perfil.
export const puedeDifundir = (user) => user?.role === "admin" && !user?.preview;

const DIA = new Intl.DateTimeFormat("es-HN", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

// `inicio` es el día siguiente al corte declarado: puede ser mañana o un día ya pasado.
export const textoCicloNuevo = (inicio, hoy) =>
  `Nuevo ciclo de entregas: ${inicio > hoy ? "empieza" : "empezó"} el ${DIA.format(new Date(`${inicio}T00:00:00Z`)).replace(",", "")}. `
  + "Los barrios vuelven a contar desde cero, y lo que quedó pendiente del ciclo anterior ya no se entrega: la factura nueva lo reemplaza.";

// Cuántos lo leyeron y quiénes faltan, a partir de una fila por destinatario.
export const armarRecientes = (difusiones = [], avisos = []) => difusiones.map((difusion) => {
  const propios = avisos.filter((aviso) => Number(aviso.difusion_id) === Number(difusion.id));
  return {
    id: Number(difusion.id),
    body: difusion.body,
    autor: difusion.autor || "Sistema",
    created_at: difusion.created_at,
    destinatarios: propios.length,
    leidos: propios.filter((aviso) => aviso.read_at).length,
    faltan: propios.filter((aviso) => !aviso.read_at).map((aviso) => aviso.nombre)
  };
});
