// Tono de cada etapa de la ficha, compartido por el Resumen y la bandeja de Fichas:
// un solo azul que se oscurece al avanzar, el cierre en verde y lo descartado en gris.
// El banco (puntos que todavía no son ficha) va en gris azulado.
export const ETAPA_TONOS = {
  banco: "#b6c3d1",
  draft: "#c9dbf3",
  pending: "#8db6e6",
  visit: "#4f8bd8",
  confirmed: "#1465d9",
  regularization: "#0b3f73",
  regularized: "#18a689",
  discarded: "#9fb0c2"
};

// Nombre de cada etapa, el mismo que ya usan la bandeja de Fichas y el Resumen.
export const ETAPA_NOMBRES = {
  draft: "Borrador",
  pending: "Por visitar",
  visit: "En visita",
  confirmed: "Aviso pendiente",
  regularization: "En seguimiento",
  regularized: "Cerrada",
  discarded: "Descartada"
};
export const nombreEtapa = (estado) => ETAPA_NOMBRES[estado || "pending"] || estado;

// El recorrido normal de una ficha. "Borrador" y "Descartada" quedan fuera de la línea.
export const RECORRIDO = ["pending", "visit", "confirmed", "regularization", "regularized"];

const TITULOS = {
  draft: "Completar los datos del borrador",
  pending: "Completar datos y hacer la visita",
  visit: "Registrar los hallazgos de campo",
  confirmed: "Revisar la ficha y preparar el aviso",
  regularization: "Dar seguimiento al aviso",
  regularized: "Expediente cerrado",
  discarded: "Esta ficha está descartada"
};
const ACCIONES = {
  "draft>pending": "Pasar a Por visitar",
  "pending>visit": "Iniciar visita",
  "visit>confirmed": "Confirmar hallazgo",
  "confirmed>regularization": "Pasar a seguimiento",
  "regularization>regularized": "Cerrar ficha",
  "discarded>pending": "Devolver a Por visitar"
};

// Qué dice y qué ofrece la ficha en cada etapa. Solo presenta: las transiciones llegan
// del servidor y los permisos son los que él ya aplica.
export function pasoDeFicha(estadoActual, transiciones = [], esAdmin = false) {
  const estado = estadoActual || "pending";
  const lugar = RECORRIDO.indexOf(estado);
  const siguiente = transiciones.find((otro) => RECORRIDO.indexOf(otro) > lugar) || null;
  const anterior = transiciones.find((otro) => RECORRIDO.includes(otro) && RECORRIDO.indexOf(otro) < lugar) || null;
  return {
    estado,
    numero: lugar + 1,
    titulo: TITULOS[estado] || nombreEtapa(estado),
    siguiente,
    accion: siguiente ? ACCIONES[`${estado}>${siguiente}`] || `Pasar a ${nombreEtapa(siguiente)}` : "",
    soloAdmin: ["regularization", "regularized"].includes(siguiente) && !esAdmin,
    anterior,
    anteriorSoloAdmin: estado === "regularization" && anterior === "confirmed" && !esAdmin
  };
}

const vacio = (valor) => !String(valor ?? "").trim() || valor === "Por verificar";
// Datos de campo que siguen sin llenar. Es un recordatorio: no impide avanzar.
export const datosPorVerificar = (ficha = {}) => [
  ["situacion_inmueble", "situación del inmueble"],
  ["uso_suelo", "uso del suelo"],
  ["conexion_agua", "agua potable"],
  ["conexion_alcantarillado", "alcantarillado"],
  ["recoleccion_desechos", "tren de aseo"]
].filter(([campo]) => vacio(ficha[campo])).map(([, nombre]) => nombre);

// Un valor guardado que no está en la lista se agrega tal cual: así no se lee "Por verificar"
// cuando el dato sí existe (por ejemplo, "Lote baldío" del levantamiento).
export const conValorGuardado = (opciones, valor) => (vacio(valor) || opciones.includes(valor) ? opciones : [...opciones, valor]);
