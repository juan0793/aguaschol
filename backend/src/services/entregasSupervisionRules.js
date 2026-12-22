// Reglas puras del supervisor de entregas (perfil "Reclamos"): comentarios por lote y
// cuadre de facturas por técnico. Sin base de datos, para probarlas con node --test.
import { fail, toEntero, toIsoDate } from "./entregasRules.js";

export const MAX_COMENTARIO = 600;

const limpio = (valor) => String(valor ?? "").trim();

// Conserva los saltos de línea (una lista de claves se lee mejor así) pero no los
// espacios repetidos ni más de una línea en blanco seguida.
export const normalizarComentario = (texto) => {
  const valor = limpio(texto).replace(/\r\n?/g, "\n").split("\n")
    .map((linea) => linea.replace(/[ \t]+/g, " ").trim()).join("\n").replace(/\n{3,}/g, "\n\n");
  if (valor.length < 2) throw fail("Escribe el comentario.");
  if (valor.length > MAX_COMENTARIO) throw fail(`El comentario admite ${MAX_COMENTARIO} caracteres como máximo.`);
  return valor;
};

// A quién le llega un comentario: al técnico del lote y a quienes ya escribieron en él.
// Si el técnico abre la conversación, le llega a los supervisores para que alguien lo lea.
export const destinatariosComentario = ({ autorId, responsableUserId = null, autoresPrevios = [], supervisores = [] } = {}) => {
  const autor = toEntero(autorId);
  const responsable = toEntero(responsableUserId);
  const previos = autoresPrevios.map(toEntero).filter(Boolean);
  const ids = new Set(previos);
  if (responsable) ids.add(responsable);
  const otrosPrevios = previos.filter((id) => id !== autor && id !== responsable);
  if (autor && autor === responsable && !otrosPrevios.length) supervisores.map(toEntero).filter(Boolean).forEach((id) => ids.add(id));
  ids.delete(autor);
  return [...ids].sort((a, b) => a - b);
};

const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
const fechaCorta = (valor) => {
  const iso = toIsoDate(valor);
  if (!iso) return "";
  const [, mes, dia] = iso.split("-").map(Number);
  return `${dia} ${MESES[mes - 1]}`;
};

// Lo que se lee en la campana y en la notificación del teléfono.
export const textoComentario = ({ autor = "", lote = {}, texto = "" } = {}) => {
  const datos = [lote.barrio_nombre, fechaCorta(lote.fecha)].filter(Boolean).join(", ");
  const cuerpo = limpio(texto).replace(/\s+/g, " ");
  const corto = cuerpo.length > 360 ? `${cuerpo.slice(0, 357)}…` : cuerpo;
  return `${limpio(autor) || "Alguien"} comentó el lote #${toEntero(lote.id)}${datos ? ` (${datos})` : ""}: ${corto}`;
};

// Cuadre de facturas del ciclo, sin anotar nada a mano: el sistema ya sabe cuántas
// facturas salen por barrio (una por cuenta del padrón, menos las que entrega otro
// departamento según Exclusiones) y lo compara con lo que los técnicos registraron en
// sus lotes de facturas del ciclo. Un barrio grande se reparte en varios días, un lote
// por día: se suman todos.
//   PENDIENTE   todavía no hay lote del barrio en el ciclo
//   EN_RUTA     algún lote del barrio sigue abierto
//   CUADRA      lo registrado es igual a las facturas del barrio
//   FALTAN      registraron menos facturas que las del barrio
//   DE_MAS      registraron más facturas que las del barrio
//   SIN_PADRON  hay lotes, pero el barrio no tiene cuentas en el padrón
export const ESTADOS_CUADRE = ["DE_MAS", "FALTAN", "SIN_PADRON", "EN_RUTA", "PENDIENTE", "CUADRA"];

export const estadoBarrioCuadre = ({ facturas = 0, registradas = 0, lotes = 0, abiertos = 0 } = {}) => {
  if (!lotes) return "PENDIENTE";
  if (abiertos) return "EN_RUTA";
  if (!facturas) return "SIN_PADRON";
  if (registradas === facturas) return "CUADRA";
  return registradas < facturas ? "FALTAN" : "DE_MAS";
};

const contarEstados = (filas) => Object.fromEntries(ESTADOS_CUADRE.map((estado) => [estado, filas.filter((fila) => fila.estado === estado).length]));
const sumar = (filas, campo) => filas.reduce((suma, fila) => suma + (fila[campo] || 0), 0);

// barrios: los del reparto ({ codigo, nombre, claves, responsable_id, orden_ruta }).
// excluidas: Map codigo → cuentas del padrón de ese barrio que están en Exclusiones.
// totales: Map codigo → { facturas, nota, por, en } corregido a mano; manda sobre el padrón.
// lotes: lotes de facturas del ciclo ({ id, fecha, barrio_codigo, barrio_nombre,
//   responsable_id, tecnico, estado, total_asignadas, total_sobrantes }).
// nombres: Map id de personal → nombre.
export const armarCuadreCiclo = ({ barrios = [], excluidas = new Map(), totales = new Map(), lotes = [], nombres = new Map() } = {}) => {
  const filas = new Map();
  const fila = (codigo, datos = {}) => {
    if (!filas.has(codigo)) {
      filas.set(codigo, { codigo, nombre: "", padron: 0, excluidas: 0, responsable_id: null, orden_ruta: null, lotes: [] });
    }
    const actual = filas.get(codigo);
    for (const [campo, valor] of Object.entries(datos)) if (valor !== undefined && valor !== null && valor !== "") actual[campo] = valor;
    return actual;
  };
  for (const barrio of barrios) {
    const codigo = String(barrio.codigo || "");
    if (!codigo) continue;
    // Un barrio sin técnico en el reparto solo aparece si alguien le hizo lote.
    if (!toEntero(barrio.responsable_id)) continue;
    fila(codigo, {
      nombre: barrio.nombre,
      padron: toEntero(barrio.claves) || 0,
      excluidas: toEntero(excluidas.get(codigo)) || 0,
      responsable_id: toEntero(barrio.responsable_id),
      orden_ruta: barrio.orden_ruta == null ? null : toEntero(barrio.orden_ruta)
    });
  }
  const repartoPorCodigo = new Map(barrios.map((barrio) => [String(barrio.codigo || ""), barrio]));
  for (const lote of lotes) {
    const codigo = String(lote.barrio_codigo || "") || `sin-codigo:${String(lote.barrio_nombre || "").trim().toLowerCase()}`;
    const reparto = repartoPorCodigo.get(codigo);
    const actual = fila(codigo, {
      nombre: lote.barrio_nombre,
      padron: reparto ? toEntero(reparto.claves) || 0 : undefined,
      excluidas: toEntero(excluidas.get(codigo)) || undefined
    });
    if (reparto && !actual.nombre) actual.nombre = reparto.nombre;
    actual.lotes.push({
      id: toEntero(lote.id),
      fecha: toIsoDate(lote.fecha),
      responsable_id: toEntero(lote.responsable_id),
      tecnico: lote.tecnico || nombres.get(toEntero(lote.responsable_id)) || "",
      estado: lote.estado,
      asignadas: toEntero(lote.total_asignadas) || 0,
      sobrantes: lote.estado === "ABIERTO" ? null : toEntero(lote.total_sobrantes) || 0
    });
  }

  const resultado = [...filas.values()].map((barrio) => {
    barrio.lotes.sort((a, b) => a.fecha.localeCompare(b.fecha) || a.id - b.id);
    const cerrados = barrio.lotes.filter((lote) => lote.estado !== "ABIERTO");
    const automatico = Math.max(barrio.padron - barrio.excluidas, 0);
    const corregido = totales.get(barrio.codigo) || null;
    const facturas = corregido ? corregido.facturas : automatico;
    const registradas = barrio.lotes.reduce((suma, lote) => suma + lote.asignadas, 0);
    const sobrantes = cerrados.reduce((suma, lote) => suma + lote.sobrantes, 0);
    const abiertos = barrio.lotes.length - cerrados.length;
    // El técnico del barrio es el del reparto; si no tiene, el que más lotes le hizo.
    const veces = new Map();
    for (const lote of barrio.lotes) veces.set(lote.responsable_id, (veces.get(lote.responsable_id) || 0) + 1);
    const responsableId = barrio.responsable_id || [...veces.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    return {
      ...barrio,
      nombre: barrio.nombre || `Barrio ${barrio.codigo}`,
      responsable_id: responsableId,
      facturas,
      automatico,
      corregido,
      registradas,
      entregadas: cerrados.reduce((suma, lote) => suma + lote.asignadas, 0) - sobrantes,
      sobrantes,
      abiertos,
      dias: new Set(barrio.lotes.map((lote) => lote.fecha)).size,
      diferencia: barrio.lotes.length ? registradas - facturas : null,
      estado: estadoBarrioCuadre({ facturas, registradas, lotes: barrio.lotes.length, abiertos })
    };
  });

  const grupos = new Map();
  for (const barrio of resultado) {
    const id = barrio.responsable_id || 0;
    if (!grupos.has(id)) grupos.set(id, { responsable_id: id || null, tecnico: id ? nombres.get(id) || barrio.lotes.find((lote) => lote.responsable_id === id)?.tecnico || "Sin nombre" : "Sin técnico", barrios: [] });
    grupos.get(id).barrios.push(barrio);
  }
  const tecnicos = [...grupos.values()].map((grupo) => {
    grupo.barrios.sort((a, b) => (a.orden_ruta ?? 9999) - (b.orden_ruta ?? 9999) || a.nombre.localeCompare(b.nombre, "es"));
    const trabajados = grupo.barrios.filter((barrio) => barrio.lotes.length);
    return {
      ...grupo,
      facturas: sumar(grupo.barrios, "facturas"),
      facturas_trabajadas: sumar(trabajados, "facturas"),
      registradas: sumar(grupo.barrios, "registradas"),
      entregadas: sumar(grupo.barrios, "entregadas"),
      sobrantes: sumar(grupo.barrios, "sobrantes"),
      estados: contarEstados(grupo.barrios)
    };
  }).sort((a, b) => (a.responsable_id ? 0 : 1) - (b.responsable_id ? 0 : 1) || a.tecnico.localeCompare(b.tecnico, "es"));

  return {
    tecnicos,
    resumen: {
      barrios: resultado.length,
      facturas: sumar(resultado, "facturas"),
      registradas: sumar(resultado, "registradas"),
      excluidas: sumar(resultado, "excluidas"),
      corregidos: resultado.filter((barrio) => barrio.corregido).length,
      estados: contarEstados(resultado)
    }
  };
};
