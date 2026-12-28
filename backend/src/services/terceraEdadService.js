import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { assertOperationalWrite } from "../utils/permissions.js";
import { createAuditLog } from "./auditService.js";
import { getMasterRecords } from "./claveLookupService.js";
import { compararLista, leerListaTerceraEdad, llaveAbonado } from "./terceraEdadRules.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const VACIA = { abonados: new Set(), corte: null, archivo: "", actualizado: null, por: "" };
const POR_ENVIO = 1000;

const consultar = async () => {
  if (env.useMemoryDb) return VACIA;
  const [[lista]] = await getPool().query(
    `SELECT DATE_FORMAT(l.corte, '%Y-%m-%d') AS corte, l.archivo, l.updated_at, COALESCE(u.full_name, u.username, '') AS por
     FROM tercera_edad_lista l LEFT JOIN app_users u ON u.id = l.updated_by WHERE l.id = 1`);
  if (!lista) return VACIA;
  const [filas] = await getPool().query("SELECT abonado FROM tercera_edad_abonados");
  return { abonados: new Set(filas.map((fila) => fila.abonado)), corte: lista.corte, archivo: lista.archivo, actualizado: new Date(lista.updated_at).toISOString(), por: lista.por };
};

// Buscar clave la usa en cada búsqueda: queda en memoria y solo se vuelve a leer tras un fallo.
let carga = null;
export const leerTerceraEdad = () => {
  if (!carga) {
    const intento = consultar();
    carga = intento;
    intento.catch(() => { if (carga === intento) carga = null; });
  }
  return carga;
};

// Pone la marca en las cuentas de Aguas de una búsqueda. Devuelve la fecha de la lista.
export const marcarTerceraEdad = (resultados, lista) => {
  for (const { aguas } of resultados) if (aguas && lista.abonados.has(llaveAbonado(aguas.abonado))) aguas.terceraEdad = true;
  return lista.corte;
};

const resumen = (lista) => ({ total: lista.abonados.size, corte: lista.corte, archivo: lista.archivo, actualizado: lista.actualizado, por: lista.por });

const revisar = async (file, user) => {
  if (user?.role !== "admin") throw fail("Solo administración cambia la lista de tercera edad.", 403);
  assertOperationalWrite(user);
  if (!file) throw fail("Selecciona el Excel de tercera edad.");
  // multer entrega el nombre en latin1.
  const archivo = Buffer.from(file.originalname, "latin1").toString("utf8").slice(0, 180);
  const leida = leerListaTerceraEdad(file.buffer, archivo);
  const padron = new Set(getMasterRecords().map((fila) => llaveAbonado(fila.abonado)));
  const vigente = await leerTerceraEdad();
  return { archivo, ...leida, cambios: { ...compararLista(leida.abonados, vigente.abonados, padron), corte: leida.corte, sin_numero: leida.sin_numero, corte_vigente: vigente.corte } };
};

const guardar = async ({ archivo, abonados, corte, cambios }, user) => {
  if (!env.useMemoryDb) {
    const connection = await getPool().getConnection();
    try {
      await connection.beginTransaction();
      // La fila de la lista primero: si dos personas cargan a la vez, la segunda espera.
      await connection.query(
        `INSERT INTO tercera_edad_lista (id, corte, archivo, updated_by) VALUES (1, ?, ?, ?)
         ON DUPLICATE KEY UPDATE corte = VALUES(corte), archivo = VALUES(archivo), updated_by = VALUES(updated_by), updated_at = CURRENT_TIMESTAMP`, [corte, archivo, user.id]);
      await connection.query("DELETE FROM tercera_edad_abonados");
      for (let i = 0; i < abonados.length; i += POR_ENVIO)
        await connection.query("INSERT INTO tercera_edad_abonados (abonado) VALUES ?", [abonados.slice(i, i + POR_ENVIO).map((abonado) => [abonado])]);
      await createAuditLog({ actorUserId: user.id, actorName: user.full_name || user.username, action: "padron.tercera_edad", entityType: "padron", entityId: "tercera_edad",
        summary: `Actualizó la lista de tercera edad: ${abonados.length} abonados`, details: { archivo, corte, total: cambios.total, entran: cambios.entran, salen: cambios.salen }, executor: connection });
      await connection.commit();
    } catch (error) { await connection.rollback(); throw error; } finally { connection.release(); }
    carga = null;
    return leerTerceraEdad();
  }
  carga = Promise.resolve({ abonados: new Set(abonados), corte, archivo, actualizado: new Date().toISOString(), por: user.full_name || user.username || "" });
  return carga;
};

export const getTerceraEdad = async (_req, res, next) => {
  try { res.json(resumen(await leerTerceraEdad())); } catch (error) { next(error); }
};

// Sin "aplicar" solo dice qué cambiaría; con "aplicar=1" reemplaza la lista completa.
export const subirTerceraEdad = async (req, res, next) => {
  try {
    const leida = await revisar(req.file, req.authUser);
    if (req.body?.aplicar !== "1") return res.json({ cambios: leida.cambios });
    return res.json({ cambios: leida.cambios, lista: resumen(await guardar(leida, req.authUser)) });
  } catch (error) { return next(error); }
};
