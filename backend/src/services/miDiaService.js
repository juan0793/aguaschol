import { getPool } from "../config/db.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { leerRepartoBarrios } from "./entregasRepartoService.js";
import { etiquetaMotivo } from "./entregasReclamosRules.js";
import { fail, proximaJornada } from "./entregasRules.js";
import { contarMios } from "./entregasReclamosService.js";
import { armarPrimeros } from "./entregasCompletadoRules.js";
import { getCicloVigente, getCompletados } from "./entregasService.js";
import { queryInspecciones } from "./inspeccionesService.js";
import { TECNICO_ROLES } from "./bancoClandestinosService.js";
import { personalDe, tecnicoObservado } from "./tecnicoObservado.js";
import { armarClandestinos, armarEntregas, armarInspecciones, armarReclamos, inicioDelDiaHn } from "./miDiaRules.js";

// "Mi día": la portada de los técnicos. Junta en una consulta lo que cada quien tiene
// pendiente en Reclamos, Entregas, Inspecciones y el banco de clandestinos. Solo lectura.

const leerReclamos = async (personal, hoy) => {
  const pool = getPool();
  const ciclo = await getCicloVigente();
  const desde = ciclo.fecha_inicio || `${hoy.slice(0, 7)}-01`;
  const propio = personal?.id || 0;
  const [[filas], mios, [[equipo]]] = await Promise.all([
    pool.query(
      `SELECT id, abonado_nombre, numero_abonado, clave_catastral, barrio_nombre, motivo, created_at
       FROM entrega_reclamos WHERE responsable_id = ? AND estado = 'SIN_RESPUESTA' ORDER BY created_at, id LIMIT 3`,
      [propio]
    ),
    contarMios(propio, desde),
    pool.query("SELECT COUNT(*) AS total FROM entrega_reclamos WHERE estado = 'SIN_RESPUESTA' AND (responsable_id IS NULL OR responsable_id <> ?)", [propio])
  ]);
  return armarReclamos({ filas: filas.map((fila) => ({ ...fila, motivo_etiqueta: etiquetaMotivo(fila.motivo) })), mios, equipo: equipo?.total }, hoy);
};

const leerEntregas = async (personal, hoy) => {
  const manana = proximaJornada(hoy);
  if (!personal) return armarEntregas({}, { hoy, manana });
  const [[lotes], [plan], { barrios }] = await Promise.all([
    getPool().query(
      `SELECT id, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, barrio_codigo, barrio_nombre, tipo_documento, total_asignadas, estado
       FROM entrega_lotes WHERE responsable_id = ? AND (estado = 'ABIERTO' OR fecha = ?)`,
      [personal.id, hoy]
    ),
    getPool().query(
      "SELECT DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, barrio_codigo FROM entrega_plan_barrios WHERE responsable_id = ? AND fecha IN (?, ?) ORDER BY id",
      [personal.id, hoy, manana]
    ),
    leerRepartoBarrios()
  ]);
  return armarEntregas({ lotes, plan, barrios, responsableId: personal.id }, { hoy, manana });
};

const leerInspecciones = async (tecnico, hoy) =>
  armarInspecciones(await queryInspecciones({}, { id: tecnico.id || -1, role: "operator" }), hoy);

const leerClandestinos = async (tecnico) => {
  const [filas] = await getPool().query(
    "SELECT estado, barrio_colonia, COUNT(*) AS total FROM banco_clandestinos WHERE asignado_a = ? GROUP BY estado, barrio_colonia",
    [tecnico.id]
  );
  return armarClandestinos(filas);
};

// Lo que ya se hizo en la jornada: la línea "Hoy llevas…".
const leerHecho = async (tecnico, personal, hoy) => {
  const desde = inicioDelDiaHn(hoy);
  const [[fila]] = await getPool().query(
    `SELECT
       (SELECT COUNT(*) FROM entrega_reclamos WHERE respondido_por = ? AND respondido_en >= ?) AS reclamos,
       (SELECT COUNT(*) FROM inspecciones WHERE finalizada_por_usuario_id = ? AND fecha_finalizacion >= ?) AS inspecciones,
       (SELECT COALESCE(SUM(GREATEST(CAST(total_asignadas AS SIGNED) - CAST(total_sobrantes AS SIGNED), 0)), 0) FROM entrega_lotes
         WHERE responsable_id = ? AND estado <> 'ABIERTO' AND closed_at >= ?) AS facturas,
       (SELECT COUNT(*) FROM map_points WHERE created_by = ? AND created_at >= ?) AS puntos,
       (SELECT COUNT(*) FROM banco_clandestinos WHERE procesado_por = ? AND procesado_at >= ?) AS candidatos`,
    [tecnico.id, desde, tecnico.id, desde, personal?.id || 0, desde, tecnico.id, desde, tecnico.id, desde]
  );
  return Object.fromEntries(Object.entries(fila).map(([clave, valor]) => [clave, Number(valor) || 0]));
};

export const getMiDia = async (query = {}, user) => {
  if (!TECNICO_ROLES.includes(user?.role)) throw fail("Mi día es la portada del equipo de campo.", 403);
  const { tecnico, tecnicos } = await tecnicoObservado(query, user);
  const personal = await personalDe(tecnico.id);
  const { fecha: hoy } = jornadaEntregas();
  // Si un área falla, las demás igual se muestran y la pantalla dice cuál faltó.
  const areas = {
    reclamos: () => leerReclamos(personal, hoy),
    entregas: () => leerEntregas(personal, hoy),
    inspecciones: () => leerInspecciones(tecnico, hoy),
    clandestinos: () => leerClandestinos(tecnico),
    hecho: () => leerHecho(tecnico, personal, hoy)
  };
  const claves = Object.keys(areas);
  // Los primeros en terminar son un extra: si fallan, no se muestran y ya.
  const completados = getCompletados().then((avance) => armarPrimeros(avance, personal?.id)).catch((error) => {
    console.error("Mi día (completados) falló:", error.message);
    return null;
  });
  const resultados = await Promise.allSettled(claves.map((clave) => areas[clave]()));
  const fallas = [];
  const datos = Object.fromEntries(claves.map((clave, indice) => {
    const resultado = resultados[indice];
    if (resultado.status === "fulfilled") return [clave, resultado.value];
    console.error(`Mi día (${clave}) falló:`, resultado.reason?.message);
    fallas.push(clave);
    return [clave, null];
  }));
  if (fallas.length === claves.length) throw fail("No se pudo cargar tu día. Intenta de nuevo.", 503);
  return { hoy, tecnico, tecnicos, vinculado: Boolean(personal), fallas, ...datos, completados: await completados };
};
