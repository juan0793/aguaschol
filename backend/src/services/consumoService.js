import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { DIAS_GUARDADOS, crearContador, momentoHonduras, moverDia, pantallaDe, rangoConsumo } from "./consumoRules.js";

// La medición no puede costar más que lo que mide: cada petición solo suma en memoria y los
// totales se guardan juntos cada diez minutos, en una transacción, y solo si hubo movimiento.
const GUARDAR_CADA_MS = 10 * 60_000;
const contador = crearContador();
let guardando = null;
let ultimaPurga = "";

export const anotarConsumo = (dato) => { if (!env.useMemoryDb) contador.anotar({ ...momentoHonduras(), ...dato }); };

const escribir = async () => {
  if (env.useMemoryDb || !contador.pendientes()) return 0;
  const lote = contador.vaciar();
  let connection;
  try {
    connection = await getPool().getConnection();
    await connection.beginTransaction();
    await connection.query(
      `INSERT INTO consumo_uso (dia, hora, user_id, pantalla, rol, peticiones, ms, bytes) VALUES ?
       ON DUPLICATE KEY UPDATE rol = VALUES(rol), peticiones = peticiones + VALUES(peticiones), ms = ms + VALUES(ms), bytes = bytes + VALUES(bytes)`,
      [lote.uso.map((f) => [f.dia, f.hora, f.usuario, f.pantalla, f.rol, f.peticiones, Math.round(f.ms), f.bytes])]
    );
    if (lote.consultas.length) await connection.query(
      `INSERT INTO consumo_consultas (dia, consulta, peticiones, ms, bytes, max_ms) VALUES ?
       ON DUPLICATE KEY UPDATE peticiones = peticiones + VALUES(peticiones), ms = ms + VALUES(ms), bytes = bytes + VALUES(bytes), max_ms = GREATEST(max_ms, VALUES(max_ms))`,
      [lote.consultas.map((f) => [f.dia, f.consulta, f.peticiones, Math.round(f.ms), f.bytes, Math.round(f.max_ms)])]
    );
    const { dia } = momentoHonduras();
    if (ultimaPurga !== dia) {
      const limite = moverDia(dia, -DIAS_GUARDADOS);
      await connection.query("DELETE FROM consumo_uso WHERE dia < ?", [limite]);
      await connection.query("DELETE FROM consumo_consultas WHERE dia < ?", [limite]);
    }
    await connection.commit();
    ultimaPurga = dia;
    return lote.uso.length;
  } catch (error) {
    await connection?.rollback().catch(() => {});
    contador.devolver(lote);
    throw error;
  } finally { connection?.release(); }
};
export const guardarConsumo = () => (guardando ||= escribir().finally(() => { guardando = null; }));

export const iniciarConsumo = () => {
  setInterval(() => guardarConsumo().catch((error) => console.error("No se pudo guardar el consumo:", error.message)), GUARDAR_CADA_MS).unref();
  // Cada despliegue apaga el servidor: se guarda lo que falte antes de salir.
  process.once("SIGTERM", () => {
    const salir = () => process.exit(0);
    setTimeout(salir, 2500);
    guardarConsumo().catch(() => {}).finally(salir);
  });
};

const numeros = (fila) => ({ peticiones: Number(fila.peticiones || 0), ms: Number(fila.ms || 0), bytes: Number(fila.bytes || 0) });
const SUMAS = "SUM(peticiones) AS peticiones, SUM(ms) AS ms, SUM(bytes) AS bytes";

/**
 * Consumo del periodo (solo administración): por persona y día (u hora, si es un solo día), por
 * persona y pantalla, y por consulta. La pantalla filtra y suma en el navegador: una sola petición.
 */
export const getConsumo = async (filtros, user) => {
  if (user?.role !== "admin" || user?.preview) throw Object.assign(new Error("Solo administración ve el consumo de la aplicación."), { status: 403 });
  const rango = rangoConsumo(filtros);
  const respuesta = { desde: rango.desde, hasta: rango.hasta, por: rango.por, inicio: null, dias_guardados: DIAS_GUARDADOS, personas: [], celdas: [], pantallas: [], consultas: [], previo: null };
  if (env.useMemoryDb) return respuesta;
  await guardarConsumo().catch((error) => console.error("No se pudo guardar el consumo:", error.message));
  const pool = getPool();
  const entre = [rango.desde, rango.hasta];
  const { previo } = rango;
  const [[celdas], [pantallas], [consultas], [[antes]], [[primero]]] = await Promise.all([
    pool.query(`SELECT user_id, rol, ${rango.por === "hora" ? "hora" : "DATE_FORMAT(dia, '%Y-%m-%d')"} AS t, ${SUMAS} FROM consumo_uso WHERE dia BETWEEN ? AND ? GROUP BY user_id, rol, t`, entre),
    pool.query(`SELECT user_id, rol, pantalla, ${SUMAS} FROM consumo_uso WHERE dia BETWEEN ? AND ? GROUP BY user_id, rol, pantalla`, entre),
    pool.query(`SELECT consulta, ${SUMAS}, MAX(max_ms) AS max_ms FROM consumo_consultas WHERE dia BETWEEN ? AND ? GROUP BY consulta`, entre),
    pool.query(`SELECT ${SUMAS} FROM consumo_uso WHERE (dia >= ? AND dia < ?) OR (dia = ? AND hora <= ?)`, [previo.desde, previo.hasta, previo.hasta, previo.hasta_hora]),
    pool.query("SELECT DATE_FORMAT(MIN(dia), '%Y-%m-%d') AS inicio FROM consumo_uso")
  ]);
  const ids = [...new Set(celdas.map((fila) => Number(fila.user_id)).filter(Boolean))];
  const [usuarios] = ids.length ? await pool.query("SELECT id, COALESCE(NULLIF(full_name, ''), username) AS nombre FROM app_users WHERE id IN (?)", [ids]) : [[]];
  return {
    ...respuesta,
    inicio: primero?.inicio || null,
    personas: usuarios.map(({ id, nombre }) => ({ id: Number(id), nombre })),
    celdas: celdas.map((fila) => ({ id: Number(fila.user_id), rol: fila.rol, t: String(fila.t), ...numeros(fila) })),
    pantallas: pantallas.map((fila) => ({ id: Number(fila.user_id), rol: fila.rol, pantalla: fila.pantalla, ...numeros(fila) })),
    consultas: consultas.map((fila) => ({ consulta: fila.consulta, pantalla: pantallaDe("", `/api${fila.consulta.split(" ")[1]}/`), ...numeros(fila), max_ms: Number(fila.max_ms || 0) })),
    // Solo se compara si el periodo anterior se midió completo.
    previo: primero?.inicio && primero.inicio <= previo.desde && Number(antes?.peticiones) ? numeros(antes) : null
  };
};
