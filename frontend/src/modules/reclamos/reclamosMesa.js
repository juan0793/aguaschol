// Reglas puras de la mesa de Reclamos (oficina): espera, línea de espera y totales del reporte.
import { diasCalendario } from "../midia/miDiaDatos.js";
import { DIAS_ATRASO, modoFecha, nombrePropio, plural, tituloPeriodo } from "./reclamosFormato.js";

export const TOPE_ESPERA = 30;

// Los días se cuentan por calendario de Honduras, igual que en la pantalla del técnico.
export const diasDe = (reclamo, ahora = new Date()) => diasCalendario(reclamo.created_at, ahora);

export const tonoDe = (reclamo, ahora = new Date()) => {
  if (reclamo.estado === "CERRADO") return "verde";
  if (reclamo.estado === "RESPONDIDO") return "azul";
  return diasDe(reclamo, ahora) > DIAS_ATRASO ? "rojo" : "ocre";
};

export const nombreDe = (reclamo) => (reclamo.abonado_nombre ? nombrePropio(reclamo.abonado_nombre) : "Sin nombre en el padrón");
export const tecnicoDe = (reclamo) => reclamo.responsable?.nombre || "Sin técnico";
export const textoDias = (dias) => (dias === 0 ? "hoy" : plural(dias, "día", "días"));

// Una columna por día, de hoy hasta el más antiguo (mínimo 7 para que la escala no baile).
// Lo que pasa del tope se junta en la última columna.
export const columnasEspera = (abiertos = [], ahora = new Date()) => {
  const dias = abiertos.map((reclamo) => Math.min(diasDe(reclamo, ahora), TOPE_ESPERA));
  const columnas = Array.from({ length: Math.max(7, ...dias) + 1 }, (_, dia) => ({ dia, items: [] }));
  abiertos.forEach((reclamo, indice) => columnas[dias[indice]].items.push(reclamo));
  // Abajo, pegado al eje, lo que todavía no tiene respuesta.
  columnas.forEach((columna) => columna.items.sort((a, b) => (a.estado === "RESPONDIDO") - (b.estado === "RESPONDIDO") || a.id - b.id));
  return columnas;
};

export const gruposPorTecnico = (lista = []) => {
  const grupos = new Map();
  lista.forEach((reclamo) => {
    const llave = reclamo.responsable?.id ?? "sin";
    if (!grupos.has(llave)) grupos.set(llave, { id: llave, nombre: tecnicoDe(reclamo), items: [] });
    grupos.get(llave).items.push(reclamo);
  });
  return [...grupos.values()].sort((a, b) => (a.id === "sin") - (b.id === "sin") || a.nombre.localeCompare(b.nombre, "es"));
};

export const totalesReclamos = (lista = [], ahora = new Date()) => {
  const contar = (estado) => lista.filter((reclamo) => reclamo.estado === estado).length;
  const espera = lista.filter((reclamo) => reclamo.estado === "SIN_RESPUESTA").map((reclamo) => diasDe(reclamo, ahora));
  return {
    total: lista.length,
    sin_respuesta: espera.length,
    respondidos: contar("RESPONDIDO"),
    archivados: contar("CERRADO"),
    mas_antiguo: espera.length ? Math.max(...espera) : null
  };
};

export const TITULOS_ESTADO = { TODOS: "Todos", ABIERTOS: "Abiertos", SIN_RESPUESTA: "Sin respuesta", RESPONDIDO: "Respondidos", CERRADO: "Archivados" };
export const filtrosEnPalabras = ({ estado, q, registro, fecha }, tecnico) =>
  [TITULOS_ESTADO[estado], fecha ? `entraron: ${tituloPeriodo(fecha, modoFecha(fecha)).replace(" · ", ", ").toLowerCase()}` : "", tecnico, registro ? `registrados por ${registro}` : "", q ? `búsqueda “${q}”` : ""].filter(Boolean).join(" · ");
