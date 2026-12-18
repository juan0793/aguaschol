// Reglas puras del supervisor de entregas (perfil "Reclamos"): comentarios por lote y
// cuadre de documentos por técnico. Sin base de datos, para probarlas con node --test.
import { TIPOS_DOCUMENTO, fail, toEntero, toIsoDate } from "./entregasRules.js";

export const MAX_COMENTARIO = 600;
export const MAX_NOTA_CUADRE = 300;
export const MAX_DOCUMENTOS_CUADRE = 5000;
export const MAX_DIAS_CUADRE = 62;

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

const cantidad = (valor, rotulo, { opcional = false } = {}) => {
  if (opcional && (valor === null || valor === undefined || limpio(valor) === "")) return null;
  const texto = limpio(valor);
  if (!/^\d+$/.test(texto)) throw fail(`${rotulo}: escribe un número entero.`);
  const numero = Number(texto);
  if (numero > MAX_DOCUMENTOS_CUADRE) throw fail(`${rotulo}: el máximo es ${MAX_DOCUMENTOS_CUADRE}.`);
  return numero;
};

export const normalizarCuadre = (payload = {}, { hoy } = {}) => {
  const fecha = toIsoDate(payload.fecha);
  if (!fecha) throw fail("Elige la fecha del cuadre.");
  if (hoy && fecha > hoy) throw fail("El cuadre no puede ser de un día que todavía no llega.");
  const responsableId = toEntero(payload.responsable_id);
  if (!responsableId) throw fail("Elige el técnico.");
  const tipo = limpio(payload.tipo_documento || "FACTURA").toUpperCase();
  if (!TIPOS_DOCUMENTO.includes(tipo)) throw fail("El tipo de documento no es válido.");
  const entregadas = cantidad(payload.entregadas, "Le diste");
  const devueltas = cantidad(payload.devueltas, "Te devolvió", { opcional: true });
  if (devueltas !== null && devueltas > entregadas) throw fail("No puede devolver más documentos de los que recibió.");
  const nota = limpio(payload.nota).replace(/\s+/g, " ");
  if (nota.length > MAX_NOTA_CUADRE) throw fail(`La nota admite ${MAX_NOTA_CUADRE} caracteres como máximo.`);
  return { fecha, responsable_id: responsableId, tipo_documento: tipo, entregadas, devueltas, nota: nota || null };
};

export const rangoCuadre = ({ desde, hasta } = {}, hoy) => {
  const fin = toIsoDate(hasta) || toIsoDate(desde) || hoy;
  const inicio = toIsoDate(desde) || fin;
  if (inicio > fin) throw fail("La fecha inicial es posterior a la final.");
  const dias = Math.round((Date.parse(`${fin}T00:00:00Z`) - Date.parse(`${inicio}T00:00:00Z`)) / 86400000) + 1;
  if (dias > MAX_DIAS_CUADRE) throw fail(`Consulta como máximo ${MAX_DIAS_CUADRE} días.`);
  return { desde: inicio, hasta: fin };
};

// Estado de un cuadre frente a lo que el técnico registró en sus lotes de ese día.
//   SIN_CUADRE        el técnico tuvo lotes y el supervisor no anotó nada
//   SIN_LOTE          el supervisor anotó, pero no hay lote de ese técnico ese día
//   DIFERENCIA        lo que le dio no coincide con lo asignado, o lo devuelto con los sobrantes
//   EN_RUTA           cuadra lo entregado, pero algún lote sigue abierto
//   FALTA_DEVOLUCION  lotes cerrados y todavía no se anotó lo que devolvió
//   CUADRA            todo coincide
export const compararCuadre = (cuadre, registro = {}) => {
  const lotes = toEntero(registro.lotes) || 0;
  const abiertos = toEntero(registro.abiertos) || 0;
  const asignadas = toEntero(registro.asignadas) || 0;
  const sobrantes = toEntero(registro.sobrantes) || 0;
  if (!cuadre) return { estado: lotes ? "SIN_CUADRE" : null, dif_entregadas: null, dif_devueltas: null };
  if (!lotes) return { estado: "SIN_LOTE", dif_entregadas: null, dif_devueltas: null };
  const difEntregadas = Number(cuadre.entregadas) - asignadas;
  const conDevolucion = cuadre.devueltas !== null && cuadre.devueltas !== undefined;
  const difDevueltas = conDevolucion && !abiertos ? Number(cuadre.devueltas) - sobrantes : null;
  let estado = "CUADRA";
  if (difEntregadas !== 0 || (difDevueltas !== null && difDevueltas !== 0)) estado = "DIFERENCIA";
  else if (abiertos) estado = "EN_RUTA";
  else if (!conDevolucion) estado = "FALTA_DEVOLUCION";
  return { estado, dif_entregadas: difEntregadas, dif_devueltas: difDevueltas };
};

export const ESTADOS_CUADRE = ["DIFERENCIA", "SIN_CUADRE", "FALTA_DEVOLUCION", "SIN_LOTE", "EN_RUTA", "CUADRA"];

// Una fila por día, técnico y tipo de documento: lo que registró en sus lotes y lo anotado.
export const armarCuadre = ({ lotes = [], cuadres = [] } = {}) => {
  const filas = new Map();
  const llave = (fecha, responsable, tipo) => `${fecha}|${responsable}|${tipo}`;
  const fila = (fecha, responsableId, tecnico, tipo) => {
    const clave = llave(fecha, responsableId, tipo);
    if (!filas.has(clave)) {
      filas.set(clave, { fecha, responsable_id: responsableId, tecnico: tecnico || "", tipo_documento: tipo,
        registro: { lotes: 0, abiertos: 0, asignadas: 0, sobrantes: 0, lote_ids: [] }, cuadre: null });
    }
    const actual = filas.get(clave);
    if (!actual.tecnico && tecnico) actual.tecnico = tecnico;
    return actual;
  };
  for (const lote of lotes) {
    const fecha = toIsoDate(lote.fecha);
    const responsable = toEntero(lote.responsable_id);
    if (!fecha || !responsable) continue;
    const { registro } = fila(fecha, responsable, lote.tecnico, lote.tipo_documento || "FACTURA");
    registro.lotes += 1;
    registro.lote_ids.push(toEntero(lote.id));
    registro.asignadas += toEntero(lote.total_asignadas) || 0;
    if (lote.estado === "ABIERTO") registro.abiertos += 1;
    else registro.sobrantes += toEntero(lote.total_sobrantes) || 0;
  }
  for (const cuadre of cuadres) {
    const fecha = toIsoDate(cuadre.fecha);
    const responsable = toEntero(cuadre.responsable_id);
    if (!fecha || !responsable) continue;
    fila(fecha, responsable, cuadre.tecnico, cuadre.tipo_documento || "FACTURA").cuadre = {
      id: toEntero(cuadre.id),
      entregadas: toEntero(cuadre.entregadas) ?? 0,
      devueltas: cuadre.devueltas === null || cuadre.devueltas === undefined ? null : toEntero(cuadre.devueltas) ?? 0,
      nota: cuadre.nota || null,
      actualizado_por_nombre: cuadre.actualizado_por_nombre || "",
      updated_at: cuadre.updated_at || null
    };
  }
  const resultado = [...filas.values()].map((item) => ({ ...item, ...compararCuadre(item.cuadre, item.registro) }));
  resultado.sort((a, b) => b.fecha.localeCompare(a.fecha) || a.tecnico.localeCompare(b.tecnico, "es") || a.tipo_documento.localeCompare(b.tipo_documento));
  const resumen = Object.fromEntries(ESTADOS_CUADRE.map((estado) => [estado, resultado.filter((item) => item.estado === estado).length]));
  return { filas: resultado, resumen };
};
