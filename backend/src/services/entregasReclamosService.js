// Reclamos de entrega: el abonado dice que su factura o nota de cobro no le llego.
// La oficina lo registra con la clave o el abonado y el sistema anota quien entrego
// ese barrio en el ciclo. Todo el equipo de campo ve todos los reclamos; el tecnico
// escribe que paso y la oficina lo cierra. Las reglas puras viven en
// entregasReclamosRules.js.

import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { isGisConfigured } from "../config/gisDb.js";
import { ubicarClaves } from "../modules/gis/gis.repository.js";
import { createAuditLog } from "./auditService.js";
import { getMasterRecords, normalizeLookupKey } from "./claveLookupService.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { emitProfileMessage } from "./profileRealtimeService.js";
import { pushReclamoAsignado, pushReclamoDevuelto, pushReclamosPendientes } from "./pushTextos.js";
import { leerRepartoBarrios } from "./entregasRepartoService.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";
import { getCicloVigente } from "./entregasService.js";
import { TECNICO_ROLES } from "./bancoClandestinosService.js";
import { tecnicoObservado, personalDe } from "./tecnicoObservado.js";
import { fail, toEntero, toIsoDate } from "./entregasRules.js";
import {
  MAX_COINCIDENCIAS,
  MOTIVOS_RECLAMO,
  SOLUCIONES_RECLAMO,
  armarAvisosReclamo,
  armarAvisosRespuesta,
  armarHistorial,
  avisoAlTecnico,
  avisoRecordatorio,
  contarPorPeriodo,
  rangoDeFecha,
  buscarEnPadron,
  elegirResponsable,
  estadoDesdeMovimientos,
  etiquetaMotivo,
  etiquetaSolucion,
  medianocheHn,
  normalizarCierre,
  normalizarDevolucion,
  normalizarReclamo,
  normalizarRespuesta,
  resumirAbonado
} from "./entregasReclamosRules.js";
import { assertOperationalWrite } from "../utils/permissions.js";

const clean = (value) => String(value ?? "").trim();
const nombreDe = (user) => clean(user?.full_name || user?.username).slice(0, 180);
const POR_PAGINA = 30;
const POR_REPORTE = 200;
const MAX_ABIERTOS = 300;
const DIAS_ATRASO = 3; // igual que en la pantalla: más de 3 días sin respuesta
const REPETIR_RECORDATORIO_MIN = 60;

const puedeVer = (user) => ["admin", "operator", "validadora_campo", "gerente", "reclamos"].includes(user?.role);
// El supervisor de entregas (perfil "Reclamos") atiende los reclamos como la oficina.
// "Probar como otro rol" ve la misma bandeja, pero solo para leer.
const veOficina = (user) => ["admin", "reclamos"].includes(user?.role);
const esOficina = (user) => veOficina(user) && !user?.preview;
// El archivo (reclamos cerrados) es de la oficina y de Gerencia; el equipo de campo solo ve lo activo.
const veArchivo = (user) => veOficina(user) || (user?.role === "gerente" && !user?.preview);
const puedeResponder = (user) => ["admin", "operator", "validadora_campo", "reclamos"].includes(user?.role) && !user?.preview;

// Comercialización registra en su ventanilla y busca al abonado, pero no responde ni archiva.
// Su pantalla entra por reclamosComercialService.js, no por estas rutas.
const deVentanilla = (user) => user?.role === "comercializacion";
const puedeRegistrar = (user) => esOficina(user) || (deVentanilla(user) && !user?.preview);

const assertVer = (user) => {
  if (!puedeVer(user)) throw fail("Tu perfil no consulta los reclamos de entrega.", 403);
};
const assertOficina = (user) => {
  assertOperationalWrite(user);
  if (!esOficina(user)) throw fail("Solo la oficina registra, archiva o elimina reclamos.", 403);
};

const anotar = ({ user, action, entityId, summary, details }, executor) => createAuditLog({
  actorUserId: user?.id ?? null,
  actorName: nombreDe(user),
  action,
  entityType: "entrega",
  entityId,
  summary: summary.slice(0, 255),
  details,
  executor
});
const audit = async (movimiento) => {
  try {
    await anotar(movimiento);
  } catch (error) {
    console.error(`Auditoria de reclamos (${movimiento.action}) fallida:`, error.message);
  }
};

// Cerrar y devolver guardan en el historial algo que no está en otra parte (la solución, la
// nota, la respuesta anterior): el cambio y su movimiento se guardan juntos o no se guardan.
const enTransaccion = async (trabajo) => {
  const connection = await getPool().getConnection();
  try {
    await connection.beginTransaction();
    const resultado = await trabajo(connection);
    await connection.commit();
    return resultado;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
};

// Inicio del ciclo de facturacion vigente; sin cortes, el mes calendario.
const inicioDelCiclo = async () => {
  const ciclo = await getCicloVigente();
  return ciclo.fecha_inicio || `${jornadaEntregas().fecha.slice(0, 7)}-01`;
};

const leerPersonal = async () => {
  const [filas] = await getPool().query("SELECT id, nombre_completo, activo, user_id FROM personal_campo ORDER BY nombre_completo");
  return new Map(filas.map((fila) => [Number(fila.id), fila]));
};

const personaResumen = (personal, id) => {
  const fila = id ? personal.get(Number(id)) : null;
  return fila ? { id: Number(fila.id), nombre: fila.nombre_completo, activo: Boolean(fila.activo) } : null;
};

/* -------------------------------------------------------------------------- */
/* Quien entrego esta clave                                                    */
/* -------------------------------------------------------------------------- */

// Arma, para un conjunto de barrios, los lotes del ciclo, el reparto y el nombre.
const contextoDeBarrios = async (codigos) => {
  const unicos = [...new Set(codigos.filter(Boolean))];
  const [desde, { barrios }, personal] = await Promise.all([inicioDelCiclo(), leerRepartoBarrios(), leerPersonal()]);
  let lotes = [];
  if (unicos.length) {
    [lotes] = await getPool().query(
      `SELECT id, fecha, estado, responsable_id, barrio_codigo, tipo_documento
       FROM entrega_lotes
       WHERE fecha >= ? AND barrio_codigo IN (${unicos.map(() => "?").join(", ")})`,
      [desde, ...unicos]
    );
  }
  const reparto = new Map(barrios.map((barrio) => [barrio.codigo, barrio]));
  return {
    desde,
    personal,
    reparto,
    lotesDe: (codigo) => lotes
      .filter((lote) => String(lote.barrio_codigo) === codigo)
      .map((lote) => ({ ...lote, fecha: toIsoDate(lote.fecha) }))
  };
};

const resolverEntrega = (contexto, codigo, tipoDocumento) => {
  const barrio = contexto.reparto.get(codigo);
  const lotes = contexto.lotesDe(codigo);
  const eleccion = elegirResponsable({ lotes, repartoResponsableId: barrio?.responsable_id, tipoDocumento });
  const lote = eleccion.lote_id ? lotes.find((item) => toEntero(item.id) === eleccion.lote_id) : null;
  return {
    barrio_codigo: codigo,
    barrio_nombre: barrio?.nombre || (codigo ? `Barrio ${codigo}` : ""),
    origen: eleccion.origen,
    responsable: personaResumen(contexto.personal, eleccion.responsable_id),
    lote: lote ? { id: toEntero(lote.id), fecha: lote.fecha, estado: lote.estado, tipo_documento: lote.tipo_documento } : null,
    reparto: personaResumen(contexto.personal, barrio?.responsable_id),
    lotes_del_ciclo: lotes.length
  };
};

export const buscarEntrega = async (query = {}, user) => {
  if (!deVentanilla(user)) assertVer(user);
  const tipo = ["FACTURA", "NOTA_COBRO"].includes(clean(query.tipo)) ? clean(query.tipo) : "";
  const { campo, consulta, coincidencias, total = coincidencias.length } = buscarEnPadron(getMasterRecords(), query.q, normalizeLookupKey);
  const abonados = coincidencias.slice(0, MAX_COINCIDENCIAS).map(resumirAbonado);

  // Una clave valida que no esta en el padron igual dice de que barrio es.
  if (!abonados.length && campo === "clave" && codigoBarrioDeClave(consulta)) {
    abonados.push({ clave_catastral: consulta, numero_abonado: "", abonado_nombre: "", barrio_colonia: "", barrio_codigo: codigoBarrioDeClave(consulta), sin_padron: true });
  }

  const contexto = await contextoDeBarrios(abonados.map((item) => item.barrio_codigo));
  const claves = abonados.map((item) => item.clave_catastral).filter(Boolean);
  const numeros = abonados.map((item) => item.numero_abonado).filter(Boolean);
  let reclamos = [];
  let sobrantes = [];
  if (claves.length || numeros.length) {
    const condiciones = [];
    const params = [];
    if (claves.length) { condiciones.push(`clave_catastral IN (${claves.map(() => "?").join(", ")})`); params.push(...claves); }
    if (numeros.length) { condiciones.push(`numero_abonado IN (${numeros.map(() => "?").join(", ")})`); params.push(...numeros); }
    const donde = condiciones.join(" OR ");
    [[reclamos], [sobrantes]] = await Promise.all([
      getPool().query(`SELECT id, clave_catastral, numero_abonado, estado FROM entrega_reclamos WHERE estado <> 'CERRADO' AND (${donde})`, params),
      getPool().query(
        `SELECT documento.id, documento.clave_catastral, documento.numero_abonado, documento.motivo, documento.estado,
           entrega_motivos.etiqueta AS motivo_etiqueta, entrega_lotes.id AS lote_id, entrega_lotes.fecha
         FROM entrega_no_entregadas AS documento
         INNER JOIN entrega_lotes ON entrega_lotes.id = documento.lote_id
         LEFT JOIN entrega_motivos ON entrega_motivos.codigo = documento.motivo
         WHERE entrega_lotes.fecha >= ? AND (${donde.replace(/clave_catastral/g, "documento.clave_catastral").replace(/numero_abonado/g, "documento.numero_abonado")})
         ORDER BY entrega_lotes.fecha DESC, documento.id DESC`,
        [contexto.desde, ...params]
      )
    ]);
  }
  const delAbonado = (lista, item) => lista.filter((fila) =>
    (item.clave_catastral && fila.clave_catastral === item.clave_catastral) ||
    (item.numero_abonado && clean(fila.numero_abonado) === item.numero_abonado));

  return {
    campo,
    consulta,
    ciclo_desde: contexto.desde,
    total,
    coincidencias: abonados.map((item) => {
      const sobrante = delAbonado(sobrantes, item)[0];
      return {
        ...item,
        entrega: resolverEntrega(contexto, item.barrio_codigo, tipo),
        reclamos_abiertos: delAbonado(reclamos, item).map((fila) => ({ id: toEntero(fila.id), estado: fila.estado })),
        sobrante: sobrante
          ? { id: toEntero(sobrante.id), lote_id: toEntero(sobrante.lote_id), fecha: toIsoDate(sobrante.fecha), motivo: sobrante.motivo_etiqueta || sobrante.motivo, estado: sobrante.estado }
          : null
      };
    })
  };
};

/* -------------------------------------------------------------------------- */
/* Listado                                                                     */
/* -------------------------------------------------------------------------- */

const SELECT_RECLAMO = `
  SELECT reclamo.*, personal_campo.nombre_completo AS responsable_nombre, usuario.id AS responsable_user_id,
    entrega_lotes.fecha AS lote_fecha, entrega_lotes.estado AS lote_estado
  FROM entrega_reclamos AS reclamo
  LEFT JOIN personal_campo ON personal_campo.id = reclamo.responsable_id
  LEFT JOIN app_users AS usuario ON usuario.id = personal_campo.user_id AND usuario.is_active = 1
  LEFT JOIN entrega_lotes ON entrega_lotes.id = reclamo.lote_id`;

const iso = (fecha) => (fecha ? new Date(fecha).toISOString() : null);

const mapReclamo = (fila) => ({
  id: toEntero(fila.id),
  numero_abonado: fila.numero_abonado,
  clave_catastral: fila.clave_catastral,
  abonado_nombre: fila.abonado_nombre,
  barrio_codigo: fila.barrio_codigo,
  barrio_nombre: fila.barrio_nombre,
  tipo_documento: fila.tipo_documento,
  cantidad: toEntero(fila.cantidad) || 1,
  motivo: fila.motivo,
  motivo_etiqueta: etiquetaMotivo(fila.motivo),
  detalle: fila.detalle || "",
  responsable: fila.responsable_id ? { id: toEntero(fila.responsable_id), nombre: fila.responsable_nombre || "", con_usuario: Boolean(fila.responsable_user_id) } : null,
  responsable_origen: fila.responsable_origen,
  lote: fila.lote_id ? { id: toEntero(fila.lote_id), fecha: toIsoDate(fila.lote_fecha), estado: fila.lote_estado } : null,
  estado: fila.estado,
  respuesta: fila.respuesta || "",
  respondido_por_nombre: fila.respondido_por_nombre,
  respondido_en: iso(fila.respondido_en),
  cerrado_por_nombre: fila.cerrado_por_nombre,
  cerrado_en: iso(fila.cerrado_en),
  created_by_nombre: fila.created_by_nombre,
  created_at: iso(fila.created_at)
});

// Agrega a cada reclamo lo que solo está en su historial: la solución del archivado y por
// qué se devolvió el que volvió a esperar respuesta.
const MOVIMIENTOS = ["entrega_reclamo_cerrado", "entrega_reclamo_avisado", "entrega_reclamo_devuelto"];
export const conMovimientos = async (reclamos) => {
  const ids = [...new Set(reclamos.filter((item) => item.estado !== "RESPONDIDO").map((item) => String(item.id)))];
  const porId = new Map();
  if (ids.length) {
    const [filas] = await getPool().query(
      `SELECT entity_id, action, details_json, actor_name_snapshot AS actor, created_at FROM audit_logs
       WHERE entity_type = 'entrega' AND entity_id IN (?) AND action IN (?) ORDER BY id`,
      [ids, MOVIMIENTOS]
    );
    filas.forEach((fila) => {
      const id = toEntero(fila.entity_id);
      if (!porId.has(id)) porId.set(id, []);
      porId.get(id).push({ action: fila.action, actor: fila.actor, created_at: iso(fila.created_at), details: fila.details_json ? JSON.parse(fila.details_json) : null });
    });
  }
  return reclamos.map((item) => ({ ...item, solucion: null, nota_cierre: "", avisado: false, devuelto: null, ...estadoDesdeMovimientos(item.estado, porId.get(item.id)) }));
};

// Cuántas veces ha reclamado cada abonado. Una clave puede tener varios: cuenta el número
// de abonado y, solo si el reclamo no lo trae, la clave.
const vecesPorAbonado = async (reclamos) => {
  const abonados = [...new Set(reclamos.map((item) => item.numero_abonado).filter(Boolean))];
  const claves = [...new Set(reclamos.filter((item) => !item.numero_abonado).map((item) => item.clave_catastral).filter(Boolean))];
  const contar = (columna, valores, extra = "") => (valores.length
    ? getPool().query(`SELECT ${columna} AS llave, COUNT(*) AS total FROM entrega_reclamos WHERE ${columna} IN (?) ${extra} GROUP BY ${columna}`, [valores])
    : [[]]);
  const [[porNumero], [porClave]] = await Promise.all([
    contar("numero_abonado", abonados),
    contar("clave_catastral", claves, "AND numero_abonado = ''")
  ]);
  const totales = new Map([...porNumero.map((fila) => [`a${fila.llave}`, toEntero(fila.total)]), ...porClave.map((fila) => [`c${fila.llave}`, toEntero(fila.total)])]);
  return (item) => totales.get(item.numero_abonado ? `a${item.numero_abonado}` : `c${item.clave_catastral}`) || 1;
};

// Las cuatro cifras de arriba. "Este mes" es por la fecha en que se archivó.
const cifrasOficina = async () => {
  const hoy = medianocheHn();
  const mes = rangoDeFecha(jornadaEntregas().fecha.slice(0, 7)).desde;
  const [[fila]] = await getPool().query(
    `SELECT SUM(estado = 'SIN_RESPUESTA' AND created_at < ?) AS atrasados, SUM(created_at >= ?) AS hoy,
       SUM(cerrado_en >= ?) AS archivados_hoy, SUM(cerrado_en >= ?) AS archivados_mes, SUM(estado = 'CERRADO') AS archivados,
       AVG(CASE WHEN cerrado_en >= ? THEN TIMESTAMPDIFF(MINUTE, created_at, cerrado_en) END) / 1440 AS dias
     FROM entrega_reclamos`,
    [medianocheHn(-DIAS_ATRASO), hoy, hoy, mes, mes]
  );
  return {
    atrasados: toEntero(fila?.atrasados), hoy: toEntero(fila?.hoy), archivados_hoy: toEntero(fila?.archivados_hoy),
    archivados_mes: toEntero(fila?.archivados_mes), archivados: toEntero(fila?.archivados),
    dias_promedio: fila?.dias == null ? null : Math.round(Number(fila.dias) * 10) / 10
  };
};

// Lo pendiente del técnico y lo que ya respondió en el ciclo.
export const contarMios = async (personalId, desde) => {
  if (!personalId) return { pendientes: 0, respondidos: 0 };
  const inicio = new Date(`${desde}T06:00:00Z`); // medianoche de Honduras
  const [[fila]] = await getPool().query(
    `SELECT SUM(estado = 'SIN_RESPUESTA') AS pendientes, SUM(COALESCE(respuesta, '') <> '') AS respondidos
     FROM entrega_reclamos WHERE responsable_id = ? AND (estado = 'SIN_RESPUESTA' OR created_at >= ? OR respondido_en >= ?)`,
    [personalId, inicio, inicio]
  );
  return { pendientes: toEntero(fila?.pendientes), respondidos: toEntero(fila?.respondidos) };
};

export const listReclamos = async (query = {}, user) => {
  assertVer(user);
  const pagina = Math.max(toEntero(query.pagina), 1);
  // El reporte pide páginas más grandes para no hacer decenas de consultas por un año.
  const porPagina = veOficina(user) && toEntero(query.filas) > 0 ? Math.min(toEntero(query.filas), POR_REPORTE) : POR_PAGINA;
  const filtros = [];
  const params = [];
  const archivo = veArchivo(user);
  const pedido = clean(query.estado);
  const estado = !archivo && (pedido === "CERRADO" || pedido === "TODOS") ? "ABIERTOS" : pedido;
  // Lo más antiguo arriba (es lo que más espera), o lo recién registrado si la oficina lo pide.
  const recientes = clean(query.orden) === "RECIENTES";
  const agrupar = ["dia", "mes", "anio"].includes(clean(query.agrupar)) ? clean(query.agrupar) : "dia";
  if (estado === "SIN_RESPUESTA" || estado === "RESPONDIDO" || estado === "CERRADO") {
    filtros.push("reclamo.estado = ?");
    params.push(estado);
  } else if (estado !== "TODOS") {
    filtros.push("reclamo.estado <> 'CERRADO'");
  }
  const responsable = clean(query.responsable);
  if (responsable === "sin") filtros.push("reclamo.responsable_id IS NULL");
  else if (toEntero(responsable) > 0) { filtros.push("reclamo.responsable_id = ?"); params.push(toEntero(responsable)); }
  // Quién lo registró: por nombre, que se conserva aunque su usuario se elimine.
  const registro = veOficina(user) ? clean(query.registro).slice(0, 180) : "";
  if (registro) { filtros.push("reclamo.created_by_nombre = ?"); params.push(registro); }
  // Día, mes o año en que entró el reclamo o, con segun=cierre, en que se archivó.
  const rango = veOficina(user) ? rangoDeFecha(query.fecha) : null;
  const columnaFecha = clean(query.segun) === "cierre" ? "cerrado_en" : "created_at";
  if (rango) { filtros.push(`reclamo.${columnaFecha} >= ? AND reclamo.${columnaFecha} < ?`); params.push(rango.desde, rango.hasta); }
  if (veOficina(user) && clean(query.atrasados) === "1") { filtros.push("reclamo.estado = 'SIN_RESPUESTA' AND reclamo.created_at < ?"); params.push(medianocheHn(-DIAS_ATRASO)); }
  // Cada palabra en cualquier orden; el cotejo de la base no distingue tildes ni mayúsculas.
  for (const q of clean(query.q).slice(0, 80).split(/\s+/).filter(Boolean).slice(0, 6)) {
    filtros.push("(reclamo.clave_catastral LIKE ? OR reclamo.numero_abonado LIKE ? OR reclamo.abonado_nombre LIKE ? OR reclamo.barrio_nombre LIKE ?)");
    params.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const donde = filtros.length ? `WHERE ${filtros.join(" AND ")}` : "";
  const pool = getPool();
  const desde = await inicioDelCiclo();
  // Al equipo de campo se le marca lo suyo y le sale primero; la oficina y Gerencia ven el
  // orden de siempre. En la vista previa, "lo suyo" es lo del técnico que se está mirando.
  const enCampo = TECNICO_ROLES.includes(user?.role);
  // Técnicos y quiénes registraron: los de la fecha elegida o, sin fecha, lo abierto y lo
  // archivado en el ciclo.
  const [vigentes, deVigentes] = rango
    ? [`reclamo.${columnaFecha} >= ? AND reclamo.${columnaFecha} < ?`, [rango.desde, rango.hasta]]
    : ["(reclamo.estado <> 'CERRADO' OR DATE(reclamo.cerrado_en) >= ?)", [desde]];
  const observado = enCampo ? await tecnicoObservado(query, user) : null;
  const propio = observado ? (await personalDe(observado.tecnico.id))?.id || 0 : 0;
  // El equipo de campo ve lo sin respuesta primero y, dentro, lo mas viejo arriba. La lista de la
  // oficina va por tramos: atrasados sin respuesta, respondidos por archivar y lo que aún está a tiempo.
  const porTramos = veOficina(user) && !recientes && estado !== "TODOS" && estado !== "CERRADO";
  const porEntrada = estado === "TODOS" || (veOficina(user) && recientes && estado !== "CERRADO");
  const orden = porTramos
    ? `CASE WHEN reclamo.estado = 'RESPONDIDO' THEN 1 WHEN reclamo.created_at < ? THEN 0 WHEN reclamo.created_at < ? THEN 2 ELSE 3 END, reclamo.created_at, reclamo.id`
    : `${porEntrada ? `reclamo.created_at ${recientes ? "DESC" : "ASC"},` : ""} ${recientes ? "reclamo.estado = 'CERRADO'" : "FIELD(reclamo.estado, 'SIN_RESPUESTA', 'RESPONDIDO', 'CERRADO')"},
         COALESCE(reclamo.responsable_id, 0) = ? DESC,
         CASE WHEN reclamo.estado = 'CERRADO' THEN 0 ELSE UNIX_TIMESTAMP(reclamo.created_at) END ${recientes ? "DESC" : "ASC"},
         reclamo.cerrado_en DESC, reclamo.id DESC`;
  const cortes = [medianocheHn(-DIAS_ATRASO), medianocheHn()];
  const [[filas], [[cuentas]], [estados], [porTecnico], [porRegistro], [conteos]] = await Promise.all([
    pool.query(
      `${SELECT_RECLAMO} ${donde}
       ORDER BY ${orden}
       LIMIT ? OFFSET ?`,
      [...params, ...(porTramos ? cortes : [propio || -1]), porPagina, (pagina - 1) * porPagina]
    ),
    pool.query(
      `SELECT COUNT(*) AS total, SUM(reclamo.estado = 'RESPONDIDO') AS por_archivar,
         SUM(reclamo.estado = 'SIN_RESPUESTA' AND reclamo.created_at < ?) AS atrasados,
         SUM(reclamo.estado = 'SIN_RESPUESTA' AND reclamo.created_at >= ?) AS hoy
       FROM entrega_reclamos AS reclamo ${donde}`,
      [...cortes, ...params]
    ),
    pool.query(
      `SELECT estado, COUNT(*) AS total, MIN(created_at) AS mas_antiguo
       FROM entrega_reclamos WHERE estado <> 'CERRADO' OR DATE(cerrado_en) >= ? GROUP BY estado`,
      [desde]
    ),
    pool.query(
      `SELECT reclamo.responsable_id AS id, MAX(personal_campo.nombre_completo) AS nombre,
         SUM(reclamo.estado = 'SIN_RESPUESTA') AS sin_respuesta, SUM(reclamo.estado = 'RESPONDIDO') AS respondido,
         SUM(reclamo.estado = 'CERRADO') AS cerrado
       FROM entrega_reclamos AS reclamo
       LEFT JOIN personal_campo ON personal_campo.id = reclamo.responsable_id
       WHERE ${vigentes}
       GROUP BY reclamo.responsable_id`,
      deVigentes
    ),
    veOficina(user)
      ? pool.query(
        `SELECT reclamo.created_by_nombre AS nombre, COUNT(*) AS total FROM entrega_reclamos AS reclamo
         WHERE reclamo.created_by_nombre <> '' AND ${vigentes}
         GROUP BY reclamo.created_by_nombre ORDER BY reclamo.created_by_nombre`,
        deVigentes
      )
      : [[]],
    // Las cifras de las pestañas y el primer reclamo que hay (de ahí arranca la lista de meses).
    veOficina(user)
      ? pool.query(
        `SELECT estado, ${rango ? `SUM(COALESCE(${columnaFecha} >= ? AND ${columnaFecha} < ?, 0))` : "COUNT(*)"} AS total, MIN(created_at) AS primero
         FROM entrega_reclamos GROUP BY estado`,
        rango ? [rango.desde, rango.hasta] : []
      )
      : [[]]
  ]);
  const total = toEntero(cuentas.total);
  // El archivo se ordena por día, mes o año del cierre (hora de Honduras), con el total
  // de cada periodo aunque la página solo muestre una parte.
  let periodos = null;
  if (archivo && estado === "CERRADO") {
    const [cierres] = await pool.query(`SELECT reclamo.cerrado_en FROM entrega_reclamos AS reclamo ${donde}`, params);
    periodos = contarPorPeriodo(cierres.map((fila) => fila.cerrado_en), agrupar);
  }
  // El tablero de la oficina: todos los abiertos y lo archivado hoy, sin importar filtro ni página.
  const items = filas.map((fila) => (enCampo ? { ...mapReclamo(fila), mio: Boolean(propio) && toEntero(fila.responsable_id) === propio } : mapReclamo(fila)));
  let tablero = null;
  let completos = items;
  if (veOficina(user)) {
    const [[abiertos], [cerradosHoy], cifras] = await Promise.all([
      pool.query(`${SELECT_RECLAMO} WHERE reclamo.estado <> 'CERRADO' ORDER BY reclamo.created_at ASC, reclamo.id ASC LIMIT ${MAX_ABIERTOS}`),
      pool.query(`${SELECT_RECLAMO} WHERE reclamo.estado = 'CERRADO' AND reclamo.cerrado_en >= ? ORDER BY reclamo.cerrado_en DESC, reclamo.id DESC LIMIT ${MAX_ABIERTOS}`, [medianocheHn()]),
      cifrasOficina()
    ]);
    const todos = [...items, ...abiertos.map(mapReclamo), ...cerradosHoy.map(mapReclamo)];
    const [conSuHistorial, vecesDe] = await Promise.all([conMovimientos(todos), vecesPorAbonado(todos)]);
    const listos = conSuHistorial.map((item) => ({ ...item, veces: vecesDe(item) }));
    completos = listos.slice(0, items.length);
    tablero = {
      abiertos: listos.slice(items.length, items.length + abiertos.length),
      cerrados_hoy: listos.slice(items.length + abiertos.length),
      cifras,
      tramos: porTramos ? {
        atrasados: toEntero(cuentas.atrasados), por_archivar: toEntero(cuentas.por_archivar), hoy: toEntero(cuentas.hoy),
        a_tiempo: total - toEntero(cuentas.atrasados) - toEntero(cuentas.por_archivar) - toEntero(cuentas.hoy)
      } : null
    };
  } else completos = await conMovimientos(items);
  const porEstado = Object.fromEntries(estados.map((fila) => [fila.estado, fila]));
  return {
    items: completos,
    // Los reclamos propios del técnico en el ciclo: el nivel de agua de su pantalla.
    ...(enCampo ? { mios: await contarMios(propio, desde), tecnico: observado.tecnico } : {}),
    ...(tablero || {}),
    total,
    pagina,
    por_pagina: porPagina,
    ciclo_desde: desde,
    resumen: {
      sin_respuesta: toEntero(porEstado.SIN_RESPUESTA?.total),
      respondido: toEntero(porEstado.RESPONDIDO?.total),
      cerrado_ciclo: toEntero(porEstado.CERRADO?.total),
      mas_antiguo_sin_respuesta: iso(porEstado.SIN_RESPUESTA?.mas_antiguo)
    },
    por_tecnico: porTecnico
      .map((fila) => ({
        id: fila.id == null ? null : toEntero(fila.id),
        nombre: fila.id == null ? "Sin técnico" : fila.nombre || "Sin nombre",
        sin_respuesta: toEntero(fila.sin_respuesta),
        respondido: toEntero(fila.respondido),
        cerrado: toEntero(fila.cerrado)
      }))
      .sort((a, b) => (a.id == null) - (b.id == null) || b.sin_respuesta - a.sin_respuesta || b.respondido - a.respondido || a.nombre.localeCompare(b.nombre, "es")),
    ...(veOficina(user) ? {
      por_registro: porRegistro.map((fila) => ({ nombre: fila.nombre, total: toEntero(fila.total) })),
      conteos: Object.fromEntries(conteos.map((fila) => [fila.estado, toEntero(fila.total)])),
      primero: iso(conteos.map((fila) => fila.primero).sort((a, b) => a - b)[0])
    } : {}),
    estado,
    agrupar,
    periodos,
    motivos: MOTIVOS_RECLAMO,
    ...(veOficina(user) ? { soluciones: SOLUCIONES_RECLAMO } : {}),
    permisos: { registrar: esOficina(user), responder: puedeResponder(user), cerrar: esOficina(user), archivo }
  };
};

// Lo que el menú lateral muestra junto a cada tipo de reclamo: cuántos siguen sin cerrar.
export const conteoReclamos = async (user) => {
  if (!veOficina(user)) throw fail("Tu perfil no ve cuántos reclamos hay.", 403);
  const [[fila]] = await getPool().query(
    `SELECT (SELECT COUNT(*) FROM entrega_reclamos WHERE estado <> 'CERRADO') AS entrega,
       (SELECT COUNT(*) FROM servicio_reclamos WHERE estado <> 'RESUELTO') AS servicio`
  );
  return { entrega: toEntero(fila.entrega), servicio: toEntero(fila.servicio) };
};

// Ubicación de las claves para el mapita de la ficha impresa. El SIG es opcional: si no
// está configurado o falla, la ficha se imprime sin mapa.
export const ubicacionesReclamos = async (query = {}, user) => {
  assertVer(user);
  const claves = clean(query.claves).split(",").map(clean).filter(Boolean).slice(0, 60);
  if (!claves.length || !isGisConfigured()) return { ubicaciones: {} };
  try {
    return { ubicaciones: await ubicarClaves(claves) };
  } catch (error) {
    console.error("Ubicación de claves para reclamos fallida:", error.message);
    return { ubicaciones: {} };
  }
};

// Documento sobrante de cada reclamo, para la ficha impresa: el del mismo abonado o clave
// y tipo de documento que quedó sin entregar en el lote más reciente hasta el día del
// reclamo (60 días atrás como máximo). El reclamo no guarda el vínculo: se busca al imprimir.
export const sobrantesReclamos = async (query = {}, user) => {
  assertVer(user);
  const ids = [...new Set(clean(query.ids).split(",").map(toEntero).filter((id) => id > 0))].slice(0, 60);
  if (!ids.length) return { sobrantes: {} };
  const [filas] = await getPool().query(
    `SELECT reclamo.id AS reclamo_id, documento.id, documento.motivo, entrega_motivos.etiqueta AS motivo_etiqueta,
       entrega_lotes.id AS lote_id, entrega_lotes.fecha
     FROM entrega_reclamos AS reclamo
     INNER JOIN entrega_no_entregadas AS documento
       ON (reclamo.clave_catastral <> '' AND documento.clave_catastral = reclamo.clave_catastral)
       OR (reclamo.numero_abonado <> '' AND documento.numero_abonado = reclamo.numero_abonado)
     INNER JOIN entrega_lotes ON entrega_lotes.id = documento.lote_id
     LEFT JOIN entrega_motivos ON entrega_motivos.codigo = documento.motivo
     WHERE reclamo.id IN (${ids.map(() => "?").join(", ")})
       AND (entrega_lotes.tipo_documento IS NULL OR entrega_lotes.tipo_documento = reclamo.tipo_documento)
       AND entrega_lotes.fecha <= DATE(reclamo.created_at) + INTERVAL 1 DAY
       AND entrega_lotes.fecha >= DATE(reclamo.created_at) - INTERVAL 60 DAY
     ORDER BY entrega_lotes.fecha DESC, documento.id DESC`,
    ids
  );
  const sobrantes = {};
  filas.forEach((fila) => {
    const id = toEntero(fila.reclamo_id);
    if (sobrantes[id]) return;
    sobrantes[id] = { id: toEntero(fila.id), lote_id: toEntero(fila.lote_id), fecha: toIsoDate(fila.fecha), motivo: fila.motivo_etiqueta || fila.motivo || "" };
  });
  return { sobrantes };
};

/* -------------------------------------------------------------------------- */
/* Escrituras                                                                  */
/* -------------------------------------------------------------------------- */

// Para las respuestas, la campana y el cambio de estado se confirman juntos.
// Las señales WebSocket y push solo salen después del commit.
const guardarAvisos = async (pool, reclamo, user, armar) => {
  const mensajes = [];
  const [equipo] = await pool.query("SELECT id, role FROM app_users WHERE is_active = 1 AND role IN ('operator', 'validadora_campo', 'reclamos')");
  const avisos = armar(equipo);
  const remitente = nombreDe(user) || "Oficina";
  for (const aviso of avisos) {
    const [resultado] = await pool.query(
      "INSERT INTO user_profile_messages (sender_user_id, recipient_user_id, body) VALUES (?, ?, ?)",
      [user?.id ?? null, aviso.recipient_user_id, aviso.body]
    );
    await pool.query(
      "INSERT INTO entrega_reclamo_avisos (message_id, reclamo_id, recipient_user_id) VALUES (?, ?, ?)",
      [resultado.insertId, reclamo.id, aviso.recipient_user_id]
    );
    mensajes.push({
      id: resultado.insertId,
      sender_user_id: user?.id ?? null,
      sender_name: remitente,
      recipient_user_id: aviso.recipient_user_id,
      body: aviso.body,
      push: aviso.push,
      entrega_reclamo_id: reclamo.id,
      read_at: null,
      created_at: new Date().toISOString()
    });
  }
  return mensajes;
};

const avisarReclamo = async (reclamo, user, armar) => {
  if (env.useMemoryDb) return 0;
  try {
    const mensajes = await guardarAvisos(getPool(), reclamo, user, armar);
    mensajes.forEach(emitProfileMessage);
    return mensajes.length;
  } catch (error) {
    console.error(`Aviso del reclamo #${reclamo.id} fallido:`, error.message);
    return 0;
  }
};

// El reclamo como lo ve la pantalla después de una acción.
const reclamoVigente = async (id) => (await conMovimientos([mapReclamo(await leerReclamo(id))]))[0];

const leerReclamo = async (id, executor = getPool()) => {
  const [filas] = await executor.query(`${SELECT_RECLAMO} WHERE reclamo.id = ? LIMIT 1`, [toEntero(id)]);
  if (!filas[0]) throw fail("El reclamo no existe o ya fue eliminado.", 404);
  return filas[0];
};

export const crearReclamo = async (payload = {}, user) => {
  assertOperationalWrite(user);
  if (!puedeRegistrar(user)) throw fail("Solo la oficina registra reclamos.", 403);
  const datos = normalizarReclamo(payload);

  // El padron completa nombre y barrio; si la clave no esta, se guarda lo escrito.
  let abonado = null;
  try {
    const consulta = datos.clave_catastral || datos.numero_abonado;
    const { coincidencias } = buscarEnPadron(getMasterRecords(), consulta, normalizeLookupKey);
    // Dos abonados pueden compartir la clave: manda el número elegido.
    const exacta = (datos.numero_abonado && coincidencias.find((item) => clean(item.abonado) === datos.numero_abonado))
      || (datos.clave_catastral && coincidencias.find((item) => item.clave_catastral === datos.clave_catastral))
      || (coincidencias.length === 1 ? coincidencias[0] : null);
    abonado = exacta ? resumirAbonado(exacta) : null;
  } catch { abonado = null; }

  let clave = abonado?.clave_catastral || datos.clave_catastral;
  if (clave && !abonado) {
    try { clave = normalizeLookupKey(clave); } catch { throw fail("La clave catastral no tiene un formato válido."); }
  }
  const numero = abonado?.numero_abonado || datos.numero_abonado;
  const codigo = codigoBarrioDeClave(clave);
  const contexto = await contextoDeBarrios([codigo]);
  const entrega = resolverEntrega(contexto, codigo, datos.tipo_documento);

  let responsableId = entrega.responsable?.id ?? null;
  let origen = entrega.origen;
  let loteId = entrega.lote?.id ?? null;
  if (datos.responsable_id && datos.responsable_id !== responsableId) {
    const persona = contexto.personal.get(datos.responsable_id);
    if (!persona || !Number(persona.activo)) throw fail("El técnico elegido no existe o está inactivo.", 404);
    responsableId = datos.responsable_id;
    origen = "OFICINA";
    loteId = null;
  }

  const [resultado] = await getPool().query(
    `INSERT INTO entrega_reclamos (numero_abonado, clave_catastral, abonado_nombre, barrio_codigo, barrio_nombre,
       tipo_documento, cantidad, motivo, detalle, responsable_id, responsable_origen, lote_id, created_by, created_by_nombre)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      numero, clave, (abonado?.abonado_nombre || "").slice(0, 180), codigo, entrega.barrio_nombre.slice(0, 180),
      datos.tipo_documento, datos.cantidad, datos.motivo, datos.detalle || null, responsableId, origen, loteId,
      user?.id ?? null, nombreDe(user)
    ]
  );
  const reclamo = await reclamoVigente(resultado.insertId);
  const responsableUserId = responsableId ? contexto.personal.get(responsableId)?.user_id ?? null : null;
  reclamo.avisados = await avisarReclamo(reclamo, user, (tecnicos) => armarAvisosReclamo({ reclamo, responsableUserId, tecnicos, autorId: user?.id }));
  await audit({
    user,
    action: "entrega_reclamo_creado",
    entityId: reclamo.id,
    summary: `Reclamo #${reclamo.id}: ${reclamo.clave_catastral || reclamo.numero_abonado} · ${reclamo.motivo_etiqueta}${reclamo.responsable ? ` · ${reclamo.responsable.nombre}` : ""}.`,
    details: { clave: reclamo.clave_catastral, abonado: reclamo.numero_abonado, responsable_id: responsableId, origen, lote_id: loteId }
  });
  return reclamo;
};

export const responderReclamo = async (id, payload = {}, user) => {
  assertOperationalWrite(user);
  if (!puedeResponder(user)) throw fail("Tu perfil no responde reclamos.", 403);
  const respuesta = normalizarRespuesta(payload);
  const mensajes = await enTransaccion(async (connection) => {
    const [[actual]] = await connection.query("SELECT * FROM entrega_reclamos WHERE id = ? FOR UPDATE", [toEntero(id)]);
    if (!actual) throw fail("El reclamo no existe o ya fue eliminado.", 404);
    if (actual.estado === "CERRADO") throw fail("La oficina ya archivó este reclamo. Pide que lo saquen del archivo para cambiar la respuesta.", 409);
    const autor = nombreDe(user);
    await connection.query(
      `UPDATE entrega_reclamos SET respuesta = ?, estado = 'RESPONDIDO', respondido_por = ?, respondido_por_nombre = ?, respondido_en = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [respuesta, user?.id ?? null, autor, toEntero(id)]
    );
    // Un reintento del mismo autor no duplica la notificación.
    if (actual.estado === "RESPONDIDO" && clean(actual.respuesta) === respuesta && toEntero(actual.respondido_por) === toEntero(user?.id)) return [];
    const reclamo = { ...actual, respuesta, respondido_por_nombre: autor };
    return guardarAvisos(connection, reclamo, user, (equipo) => armarAvisosRespuesta({
      reclamo, supervisores: equipo.filter((fila) => fila.role === "reclamos"), autorId: user?.id
    }));
  });
  mensajes.forEach(emitProfileMessage);
  await audit({ user, action: "entrega_reclamo_respondido", entityId: toEntero(id), summary: `Reclamo #${toEntero(id)} respondido.`, details: { respuesta } });
  return reclamoVigente(id);
};

export const cerrarReclamo = async (id, payload, user) => {
  assertOficina(user);
  const cierre = normalizarCierre(payload);
  await enTransaccion(async (connection) => {
    const [resultado] = await connection.query(
      "UPDATE entrega_reclamos SET estado = 'CERRADO', cerrado_por_nombre = ?, cerrado_en = CURRENT_TIMESTAMP WHERE id = ? AND estado <> 'CERRADO'",
      [nombreDe(user), toEntero(id)]
    );
    if (!resultado.affectedRows) return; // ya estaba archivado: vale el primer cierre
    await anotar({
      user,
      action: "entrega_reclamo_cerrado",
      entityId: toEntero(id),
      summary: `Reclamo #${toEntero(id)} cerrado${cierre.solucion ? `: ${etiquetaSolucion(cierre.solucion)}` : ""}.`,
      details: cierre
    }, connection);
  });
  return reclamoVigente(id);
};

// "Deshacer" recién archivado es lo mismo que reabrir, pero no cuenta como reapertura.
export const reabrirReclamo = async (id, payload, user) => {
  assertOficina(user);
  const actual = await leerReclamo(id);
  if (actual.estado !== "CERRADO") return reclamoVigente(id);
  await getPool().query(
    `UPDATE entrega_reclamos SET estado = IF(COALESCE(respuesta, '') = '', 'SIN_RESPUESTA', 'RESPONDIDO'),
       cerrado_por_nombre = '', cerrado_en = NULL WHERE id = ?`,
    [toEntero(id)]
  );
  await audit({ user, action: "entrega_reclamo_reabierto", entityId: toEntero(id), summary: `Reclamo #${toEntero(id)} reabierto.`, details: payload?.deshacer === true ? { deshacer: true } : null });
  return reclamoVigente(id);
};

// Se archivó sin avisarle al abonado y ya se le avisó.
export const avisadoReclamo = async (id, user) => {
  assertOficina(user);
  const actual = await reclamoVigente(id);
  if (actual.estado !== "CERRADO") throw fail("Primero archiva el reclamo.", 409);
  if (actual.avisado) return actual;
  // Sin "audit": aquí el movimiento es el dato, y si no se guarda hay que decirlo.
  await anotar({ user, action: "entrega_reclamo_avisado", entityId: actual.id, summary: `Reclamo #${actual.id}: se le avisó al abonado.` });
  return reclamoVigente(id);
};

export const asignarReclamo = async (id, payload = {}, user) => {
  assertOficina(user);
  const pedido = clean(payload?.responsable_id);
  const responsableId = pedido ? toEntero(pedido) : null;
  const actual = await leerReclamo(id);
  if (actual.estado === "CERRADO") throw fail("El reclamo ya está archivado. Reábrelo para cambiar el técnico.", 409);
  const persona = responsableId ? (await leerPersonal()).get(responsableId) : null;
  if (pedido && !(persona && Number(persona.activo))) throw fail("El técnico elegido no existe o está inactivo.", 404);
  if ((toEntero(actual.responsable_id) || null) === responsableId) return reclamoVigente(id);
  await getPool().query(
    "UPDATE entrega_reclamos SET responsable_id = ?, responsable_origen = ?, lote_id = NULL WHERE id = ?",
    [responsableId, responsableId ? "OFICINA" : "NINGUNO", toEntero(id)]
  );
  const reclamo = await reclamoVigente(id);
  await audit({
    user, action: "entrega_reclamo_asignado", entityId: reclamo.id,
    summary: `Reclamo #${reclamo.id} ${persona ? `asignado a ${persona.nombre_completo}` : "sin técnico"}.`,
    details: { responsable_id: responsableId, nombre: persona?.nombre_completo || "", antes: actual.responsable_nombre || "" }
  });
  if (persona?.user_id && reclamo.estado === "SIN_RESPUESTA") {
    await avisarReclamo(reclamo, user, () => [{ recipient_user_id: persona.user_id, body: avisoAlTecnico("asignado", reclamo), push: pushReclamoAsignado(reclamo) }]);
  }
  return reclamo;
};

// La respuesta no resolvió: vuelve a esperar al técnico. Lo que había respondido y qué le
// falta quedan en el historial, y la nota le llega a él.
export const devolverReclamo = async (id, payload = {}, user) => {
  assertOficina(user);
  const nota = normalizarDevolucion(payload);
  const userId = await enTransaccion(async (connection) => {
    const [[fila]] = await connection.query("SELECT * FROM entrega_reclamos WHERE id = ? FOR UPDATE", [toEntero(id)]);
    if (!fila) throw fail("El reclamo no existe o ya fue eliminado.", 404);
    if (fila.estado !== "RESPONDIDO") throw fail("Solo se devuelve un reclamo que el técnico ya respondió.", 409);
    if (!fila.responsable_id) throw fail("Asigna primero el técnico al que se lo devuelves.", 409);
    await connection.query(
      `UPDATE entrega_reclamos SET estado = 'SIN_RESPUESTA', respuesta = NULL, respondido_por = NULL, respondido_por_nombre = '', respondido_en = NULL WHERE id = ?`,
      [fila.id]
    );
    await anotar({
      user, action: "entrega_reclamo_devuelto", entityId: toEntero(fila.id), summary: `Reclamo #${fila.id} devuelto al técnico: ${nota}`,
      details: { nota, respuesta: fila.respuesta || "", respondido_por: fila.respondido_por_nombre, respondido_en: iso(fila.respondido_en) }
    }, connection);
    return (await leerReclamo(fila.id, connection)).responsable_user_id;
  });
  const reclamo = await reclamoVigente(id);
  if (userId) await avisarReclamo(reclamo, user, () => [{ recipient_user_id: userId, body: avisoAlTecnico("devuelto", reclamo, nota), push: pushReclamoDevuelto(reclamo, nota) }]);
  return reclamo;
};

// Un solo aviso por técnico, aunque se le recuerden varios reclamos.
export const recordarReclamos = async (payload = {}, user) => {
  assertOficina(user);
  const ids = [...new Set((Array.isArray(payload?.ids) ? payload.ids : []).map(toEntero).filter((id) => id > 0))].slice(0, MAX_ABIERTOS);
  if (!ids.length) throw fail("Elige al menos un reclamo.");
  const [[filas], [recientes]] = await Promise.all([
    getPool().query(`${SELECT_RECLAMO} WHERE reclamo.id IN (?) AND reclamo.estado = 'SIN_RESPUESTA' AND reclamo.responsable_id IS NOT NULL ORDER BY reclamo.created_at, reclamo.id`, [ids]),
    getPool().query(
      `SELECT DISTINCT entity_id FROM audit_logs WHERE entity_type = 'entrega' AND entity_id IN (?) AND action = 'entrega_reclamo_recordado'
         AND created_at > CURRENT_TIMESTAMP - INTERVAL ${REPETIR_RECORDATORIO_MIN} MINUTE`,
      [ids.map(String)]
    )
  ]);
  const yaRecordados = new Set(recientes.map((fila) => toEntero(fila.entity_id)));
  const sinUsuario = [...new Set(filas.filter((fila) => !fila.responsable_user_id).map((fila) => fila.responsable_nombre))];
  const porUsuario = new Map();
  filas.filter((fila) => fila.responsable_user_id && !yaRecordados.has(toEntero(fila.id))).forEach((fila) => {
    if (!porUsuario.has(fila.responsable_user_id)) porUsuario.set(fila.responsable_user_id, []);
    porUsuario.get(fila.responsable_user_id).push(fila);
  });
  const tecnicos = [];
  let recordados = 0;
  for (const [userId, suyas] of porUsuario) {
    const enviados = await avisarReclamo(mapReclamo(suyas[0]), user, () => [{ recipient_user_id: userId, body: avisoRecordatorio(suyas), push: pushReclamosPendientes(suyas) }]);
    if (!enviados) continue;
    tecnicos.push(suyas[0].responsable_nombre);
    recordados += suyas.length;
    for (const fila of suyas) await audit({ user, action: "entrega_reclamo_recordado", entityId: toEntero(fila.id), summary: `Recordatorio a ${fila.responsable_nombre} por el reclamo #${fila.id}.`, details: { nombre: fila.responsable_nombre } });
  }
  if (!recordados) {
    if (porUsuario.size) throw fail("No se pudo enviar el recordatorio. Inténtalo otra vez.", 502);
    if (filas.some((fila) => fila.responsable_user_id)) throw fail("Ya se le recordó hace menos de una hora.", 409);
    if (sinUsuario.length) throw fail(`${sinUsuario.join(", ")} no tiene usuario en la app: hay que avisarle de otra forma.`, 409);
    throw fail("Ninguno de estos reclamos espera la respuesta de un técnico.", 409);
  }
  return { recordados, tecnicos, sin_usuario: sinUsuario, omitidos: ids.length - recordados };
};

// Todo lo que ha pasado con el reclamo, del más viejo al más nuevo.
export const historialReclamo = async (id, user) => {
  if (!veOficina(user)) throw fail("Solo la oficina ve el historial del reclamo.", 403);
  const actual = await leerReclamo(id);
  const [filas] = await getPool().query(
    `SELECT action, details_json, actor_name_snapshot AS actor, created_at FROM audit_logs
     WHERE entity_type = 'entrega' AND entity_id = ? AND action LIKE 'entrega\\_reclamo\\_%' ORDER BY id`,
    [String(toEntero(actual.id))]
  );
  return { eventos: armarHistorial(filas.map((fila) => ({ action: fila.action, actor: fila.actor, en: iso(fila.created_at), details: fila.details_json ? JSON.parse(fila.details_json) : {} }))) };
};

export const eliminarReclamo = async (id, user) => {
  assertOficina(user);
  const actual = await reclamoVigente(id);
  await getPool().query("DELETE FROM entrega_reclamos WHERE id = ?", [actual.id]);
  await audit({
    user,
    action: "entrega_reclamo_eliminado",
    entityId: actual.id,
    summary: `Reclamo #${actual.id} eliminado (${actual.clave_catastral || actual.numero_abonado}).`,
    details: actual
  });
  return { eliminado: actual.id };
};
