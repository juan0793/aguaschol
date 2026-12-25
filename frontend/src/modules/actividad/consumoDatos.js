// Consumo de la aplicación: qué departamento, persona, pantalla y consulta le pide más al
// servidor. Reglas puras; los datos vienen de /admin/team-activity/consumo.
import { AREAS, claveDeRol } from "../impresion/areas.js";
import { nombrePropio } from "./jornadas.js";

// Orden fijo: así dos colores vecinos se distinguen también con daltonismo. El de Comercialización
// va un punto más vivo que en papel, para que no se lea gris en una barra fina.
export const DEPARTAMENTOS = [
  ...["campo", "administracion", "reclamos", "comercializacion", "gerencia"].map((clave) => ({ clave, nombre: AREAS[clave].nombre, color: clave === "comercializacion" ? "#00897b" : AREAS[clave].acento })),
  { clave: "nadie", nombre: "Sin persona", color: "#8494a5" }
];
export const departamentoDe = ({ id, rol }) => (id ? claveDeRol(rol) : "nadie");

const PANTALLAS = {
  midia: "Mi día", dashboard: "Tablero", notes: "Apuntes", records: "Fichas clandestinas", inspecciones: "Inspecciones", entregas: "Control de entregas",
  reclamos: "Reclamos de entrega", servicios: "Reclamos de servicio", lookup: "Buscar clave", constancias: "Constancias", cobranza: "Cobranza", requests: "Consultas",
  padron: "Padrón", importacion: "Importación del padrón", barrioCodes: "Códigos de barrio", barriosSinAguas: "Barrios sin Aguas", sigTerritorial: "SIG Territorial",
  map: "Puntos GPS", fieldValidation: "Control territorial GPS", mapReports: "Reportes de levantamiento", planos: "Planos y croquis", pozos: "Pozos",
  executiveReport: "Mapa de operaciones", users: "Usuarios", teamActivity: "Actividad del equipo", logs: "Auditoría", fallas: "Fallas", estilosImpresion: "Impresión",
  profile: "Mi perfil y avisos", transport: "Transporte", mapas: "Cuadros del mapa", fotos: "Fotos y archivos", acceso: "Entrar y salir", otra: "Otras"
};
export const nombrePantalla = (clave) => PANTALLAS[clave] || "Otras";

const decimal = (n) => n.toLocaleString("es-HN", { maximumFractionDigits: n < 10 ? 1 : 0 });
export const textoBytes = (bytes) => (bytes < 1000 ? `${Math.round(bytes)} B` : bytes < 1e6 ? `${decimal(bytes / 1e3)} KB` : bytes < 1e9 ? `${decimal(bytes / 1e6)} MB` : `${decimal(bytes / 1e9)} GB`);
export const textoTiempo = (ms) => {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  if (ms < 60_000) return `${decimal(ms / 1000)} s`;
  const minutos = Math.floor(ms / 60_000);
  if (minutos < 60) return `${minutos} min${minutos < 10 ? ` ${Math.round((ms % 60_000) / 1000)} s` : ""}`;
  return `${Math.floor(minutos / 60)} h ${minutos % 60} min`;
};
export const textoNumero = (n) => Math.round(n).toLocaleString("es-HN");
export const MEDIDAS = {
  bytes: { nombre: "Datos enviados", corto: "Datos", frase: "de los datos enviados", ayuda: "Lo que el servidor mandó a cada teléfono o computadora, ya comprimido.", texto: textoBytes },
  ms: { nombre: "Tiempo del servidor", corto: "Tiempo", frase: "del tiempo del servidor", ayuda: "Lo que tardó el servidor en responder, incluida la base de datos.", texto: textoTiempo },
  peticiones: { nombre: "Peticiones", corto: "Peticiones", frase: "de las peticiones", ayuda: "Las veces que la app le pidió algo al servidor.", texto: textoNumero }
};
export const porciento = (parte, total) => {
  if (!total || !parte) return "0 %";
  const valor = (parte / total) * 100;
  return valor < 1 ? "< 1 %" : `${Math.round(valor)} %`;
};

const VACIO = () => ({ peticiones: 0, ms: 0, bytes: 0 });
const sumar = (destino, fila) => { destino.peticiones += fila.peticiones; destino.ms += fila.ms; destino.bytes += fila.bytes; return destino; };
const agrupar = (filas, llaveDe) => {
  const grupos = new Map();
  for (const fila of filas) grupos.set(llaveDe(fila), sumar(grupos.get(llaveDe(fila)) || VACIO(), fila));
  return grupos;
};

/** Totales del periodo: por departamento (con sus personas, de la que más usa a la que menos) y en general. */
export const resumenConsumo = ({ celdas = [], personas = [] } = {}, medida = "bytes") => {
  const nombres = new Map(personas.map(({ id, nombre }) => [id, nombrePropio(nombre)]));
  const deptos = agrupar(celdas, departamentoDe);
  const porPersona = agrupar(celdas, (fila) => `${departamentoDe(fila)}|${fila.id}`);
  const total = celdas.reduce(sumar, VACIO());
  const departamentos = DEPARTAMENTOS.filter(({ clave }) => deptos.has(clave)).map((depto) => ({
    ...depto, ...deptos.get(depto.clave),
    personas: [...porPersona].filter(([llave]) => llave.startsWith(`${depto.clave}|`))
      .map(([llave, suma]) => { const id = Number(llave.split("|")[1]); return { id, llave, nombre: id ? nombres.get(id) || "Usuario eliminado" : "Mapas e ingreso", ...suma }; })
      .sort((a, b) => b[medida] - a[medida])
  }));
  return { total, departamentos, orden: [...departamentos].sort((a, b) => b[medida] - a[medida]) };
};

/** Pantallas de la que más pesa a la que menos, con la parte de cada departamento. */
export const pantallasConsumo = (filas = [], medida = "bytes", { depto = "", persona = "" } = {}) => {
  const pantallas = new Map();
  for (const fila of filas) {
    const clave = departamentoDe(fila);
    if ((depto && clave !== depto) || (persona && `${clave}|${fila.id}` !== persona)) continue;
    const actual = pantallas.get(fila.pantalla) || { pantalla: fila.pantalla, nombre: nombrePantalla(fila.pantalla), ...VACIO(), partes: new Map() };
    sumar(actual, fila);
    actual.partes.set(clave, (actual.partes.get(clave) || 0) + fila[medida]);
    pantallas.set(fila.pantalla, actual);
  }
  return [...pantallas.values()].filter((fila) => fila[medida] > 0).sort((a, b) => b[medida] - a[medida]);
};

// Dónde se puede ahorrar: consultas que pesan o tardan mucho cada vez, o que se repiten demasiado.
export const PESADA = { bytes: 300_000, ms: 700, parte: 0.2, minimo: 500 };
export const avisoConsulta = (fila, totalPeticiones) => {
  if (fila.peticiones && fila.bytes / fila.peticiones >= PESADA.bytes) return `Pesa ${textoBytes(fila.bytes / fila.peticiones)} cada vez`;
  if (fila.peticiones && fila.ms / fila.peticiones >= PESADA.ms) return `Tarda ${textoTiempo(fila.ms / fila.peticiones)} cada vez`;
  if (fila.peticiones >= PESADA.minimo && fila.peticiones / totalPeticiones >= PESADA.parte) return "Se repite mucho";
  return "";
};

// "12 % más que los 7 días anteriores"; con menos de 1 % de diferencia, "igual".
export const cambio = (actual, antes) => {
  if (!antes) return null;
  const diferencia = Math.round(((actual - antes) / antes) * 100);
  return { diferencia, texto: diferencia === 0 ? "igual que" : `${Math.abs(diferencia).toLocaleString("es-HN")} % ${diferencia > 0 ? "más" : "menos"} que` };
};
