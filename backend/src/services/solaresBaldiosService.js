// Solares baldíos (2026-12-03): lista de administración y Gerencia con cada solar, su
// saldo en el padrón y lo que se sabe de él (facturas no entregadas, puntos de campo,
// altas de administración). Reglas en solaresBaldiosRules.js.

import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { createAuditLog } from "./auditService.js";
import { getMasterRecords, getMasterVersion } from "./claveLookupService.js";
import { indexarCuentas } from "./entregasExclusionesRules.js";
import { armarSolares, identidadSolar, inspeccionesPorClave, llaveSolar, MOTIVO_SOLAR, normalizarEnvioSolares, SQL_TEXTO_SOLAR } from "./solaresBaldiosRules.js";
import { assertOperationalWrite } from "../utils/permissions.js";
import { isGisConfigured } from "../config/gisDb.js";
import { ubicarClaves } from "../modules/gis/gis.repository.js";
import { armarCiclosSolar, franjaSolar, resumenCiclos, versionHasta } from "./solaresFichaRules.js";
import { saldosEnVersiones, versionesPadron } from "./padronSaldosHistoricos.js";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const PUEDEN_VER = ["admin", "gerente"];
const memoria = [];

const auditar = async ({ user, action, entityId = null, summary, details }) => {
  try {
    await createAuditLog({ actorUserId: user?.id ?? null, actorName: user?.full_name || user?.username || "", action, entityType: "entrega", entityId, summary, details });
  } catch (error) {
    console.error(`Auditoria de solares (${action}) fallida:`, error.message);
  }
};

let padron = { version: null, indice: null };
const indiceCuentas = () => {
  const version = getMasterVersion();
  if (padron.version !== version) padron = { version, indice: indexarCuentas(getMasterRecords()) };
  return padron.indice;
};

const oNada = (valores) => (valores.length ? valores : ["\u0000"]);

const DOCUMENTO_SQL = `SELECT documento.id, documento.lote_id, documento.numero_abonado, documento.clave_catastral, documento.motivo,
    documento.observacion, documento.estado, entrega_lotes.fecha, entrega_lotes.tipo_documento, personal_campo.nombre_completo AS tecnico
  FROM entrega_no_entregadas AS documento
  INNER JOIN entrega_lotes ON entrega_lotes.id = documento.lote_id
  LEFT JOIN personal_campo ON personal_campo.id = entrega_lotes.responsable_id
  WHERE documento.estado <> 'CANCELADA'`;

const leerOrigenes = async () => {
  if (env.useMemoryDb) return { manuales: [...memoria], detectados: [], campo: [] };
  const pool = getPool();
  const [[manuales], [detectados], [campo]] = await Promise.all([
    pool.query("SELECT * FROM solares_baldios ORDER BY created_at DESC, id DESC"),
    pool.query(`${DOCUMENTO_SQL} AND (documento.motivo = ? OR LOWER(COALESCE(documento.observacion, '')) REGEXP ?)`, [MOTIVO_SOLAR, SQL_TEXTO_SOLAR]),
    pool.query(`SELECT id, clave_catastral, aguas_abonado, barrio_colonia, comentario_campo, latitude, longitude, estado, origen, created_at
      FROM banco_clandestinos WHERE lote_baldio = 1 AND duplicado_de IS NULL`)
  ]);
  return { manuales, detectados, campo };
};

// El resto del historial de entregas de esas cuentas (cualquier motivo), para que la
// ficha del solar diga todo lo que pasó con sus facturas.
const historial = async (solares) => {
  if (env.useMemoryDb || !solares.length) return [];
  const abonados = new Set();
  const claves = new Set();
  for (const solar of solares) {
    if (solar.abonado) abonados.add(solar.abonado);
    if (solar.clave) claves.add(llaveSolar("CLAVE", solar.clave));
    for (const cuenta of solar.cuentas) {
      if (cuenta.abonado) abonados.add(llaveSolar("ABONADO", cuenta.abonado));
      if (cuenta.clave_catastral) claves.add(llaveSolar("CLAVE", cuenta.clave_catastral));
    }
  }
  const [filas] = await getPool().query(
    `${DOCUMENTO_SQL} AND (TRIM(LEADING '0' FROM REPLACE(documento.numero_abonado, ' ', '')) IN (?)
       OR REPLACE(REPLACE(documento.clave_catastral, '-', ''), ' ', '') IN (?))`,
    [oNada([...abonados].filter(Boolean)), oNada([...claves].filter(Boolean))]
  );
  return filas;
};

// Lotes de los barrios de la lista (últimos 8 meses) y cortes, para la franja de ciclos.
const lotesDeBarrios = async (solares) => {
  if (env.useMemoryDb) return { porBarrio: new Map(), cortes: [] };
  const barrios = [...new Set(solares.map((solar) => solar.barrio_codigo).filter(Boolean))];
  const pool = getPool();
  const [[lotes], [cortes]] = await Promise.all([
    barrios.length
      ? pool.query(`SELECT entrega_lotes.id, entrega_lotes.fecha, entrega_lotes.estado, entrega_lotes.barrio_codigo, entrega_lotes.tipo_documento,
            personal_campo.nombre_completo AS tecnico
          FROM entrega_lotes LEFT JOIN personal_campo ON personal_campo.id = entrega_lotes.responsable_id
          WHERE entrega_lotes.barrio_codigo IN (?) AND entrega_lotes.fecha >= DATE_SUB(CURDATE(), INTERVAL 8 MONTH)`, [barrios])
      : [[]],
    pool.query("SELECT fecha_corte FROM entrega_ciclos ORDER BY fecha_corte")
  ]);
  const porBarrio = new Map();
  for (const lote of lotes) {
    const codigo = String(lote.barrio_codigo);
    if (!porBarrio.has(codigo)) porBarrio.set(codigo, []);
    porBarrio.get(codigo).push(lote);
  }
  return { porBarrio, cortes: cortes.map((fila) => fila.fecha_corte) };
};

// Inspecciones de esas claves: dice cuáles ya se mandaron a verificar y qué se encontró.
const inspeccionesDe = async (solares) => {
  const claves = [...new Set(solares.flatMap((solar) => [solar.clave, ...solar.cuentas.map((cuenta) => cuenta.clave_catastral)])
    .map((clave) => llaveSolar("CLAVE", clave)).filter(Boolean))];
  if (env.useMemoryDb || !claves.length) return new Map();
  const [filas] = await getPool().query(
    `SELECT inspecciones.id, inspecciones.numero_inspeccion, inspecciones.clave_catastral, inspecciones.estado, inspecciones.fecha_asignacion,
        inspecciones.fecha_finalizacion, inspecciones.informacion_encontrada, app_users.full_name AS tecnico
      FROM inspecciones LEFT JOIN app_users ON app_users.id = inspecciones.tecnico_responsable_id
      WHERE REPLACE(REPLACE(inspecciones.clave_catastral, '-', ''), ' ', '') IN (?)`, [claves]);
  return inspeccionesPorClave(filas);
};

export const listSolares = async (user) => {
  if (!PUEDEN_VER.includes(user?.role)) throw fail("Solo administración y Gerencia ven los solares baldíos.", 403);
  const indice = indiceCuentas();
  const conSaldo = PUEDEN_VER.includes(user?.role);
  const { manuales, detectados, campo } = await leerOrigenes();
  const primera = armarSolares({ manuales, documentos: detectados, campo, indice, conSaldo });
  const otros = await historial(primera);
  const armados = otros.length ? armarSolares({ manuales, documentos: [...detectados, ...otros], campo, indice, conSaldo }) : primera;
  const [{ porBarrio, cortes }, inspecciones] = await Promise.all([lotesDeBarrios(armados), inspeccionesDe(armados)]);
  const hoy = new Date().toISOString().slice(0, 10);
  const solares = armados.map((solar) => ({ ...solar, inspeccion: inspecciones.get(llaveSolar("CLAVE", solar.clave)) || null, franja: franjaSolar({ solar, lotes: porBarrio.get(String(solar.barrio_codigo)) || [], cortes, hoy }) }));
  const descartados = manuales.filter((fila) => fila.estado === "DESCARTADO").map((fila) => ({
    id: Number(fila.id), tipo: fila.tipo, valor: fila.valor, nota: fila.nota || "", quien: fila.created_by_nombre || "", fecha: fila.updated_at || fila.created_at
  }));
  return { solares, descartados, generado: new Date().toISOString() };
};

const soloAdmin = (user) => {
  assertOperationalWrite(user);
  if (user?.role !== "admin") throw fail("Solo administración edita los solares baldíos.", 403);
};

const guardar = async (items, estado, user) => {
  if (env.useMemoryDb) {
    for (const item of items) {
      const actual = memoria.find((fila) => fila.tipo === item.tipo && fila.llave === item.llave);
      if (actual) Object.assign(actual, { estado, nota: item.nota ?? actual.nota, updated_at: new Date().toISOString() });
      else memoria.push({ id: memoria.length + 1, ...item, estado, created_by_nombre: user?.full_name || "", created_at: new Date().toISOString() });
    }
    return;
  }
  await getPool().query(
    `INSERT INTO solares_baldios (tipo, valor, llave, estado, nota, created_by, created_by_nombre) VALUES ?
     ON DUPLICATE KEY UPDATE estado = VALUES(estado), nota = COALESCE(VALUES(nota), nota), valor = VALUES(valor)`,
    [items.map((item) => [item.tipo, item.valor, item.llave, estado, item.nota, user?.id ?? null, user?.full_name || user?.username || null])]
  );
};

// Agregar claves o abonados. Una que estaba como "no es solar" vuelve a la lista.
export const agregarSolares = async (payload = {}, user) => {
  soloAdmin(user);
  const { tipo, items, invalidos } = normalizarEnvioSolares(payload);
  const antes = await listSolares(user);
  const indice = indiceCuentas();
  const yaEstaban = new Set(antes.solares.filter((solar) => solar.manual).map((solar) => solar.llave));
  const nuevas = items.filter((item) => !yaEstaban.has(identidadSolar(tipo === "CLAVE" ? { clave: item.valor } : { abonado: item.valor }, indice).llave));
  if (nuevas.length) {
    await guardar(nuevas, "CONFIRMADO", user);
    await auditar({ user, action: "SOLARES_AGREGADOS", summary: `${nuevas.length} ${tipo === "CLAVE" ? "claves" : "abonados"} marcados como solar baldío`, details: { tipo, valores: nuevas.map((item) => item.valor), nota: nuevas[0].nota } });
  }
  return { agregadas: nuevas.length, repetidas: items.length - nuevas.length, invalidos, ...(await listSolares(user)) };
};

// "No es solar baldío": sale de la lista aunque un origen lo vuelva a detectar.
export const descartarSolar = async (payload = {}, user) => {
  soloAdmin(user);
  const tipo = String(payload.tipo || "").toUpperCase();
  const valor = String(payload.valor || "").trim();
  const llave = llaveSolar(tipo, valor);
  if (!["CLAVE", "ABONADO"].includes(tipo) || !llave) throw fail("Falta la clave o el abonado del solar.");
  const nota = String(payload.nota || "").trim().slice(0, 200) || null;
  await guardar([{ tipo, valor, llave, nota }], "DESCARTADO", user);
  await auditar({ user, action: "SOLAR_DESCARTADO", summary: `${tipo === "CLAVE" ? "Clave" : "Abonado"} ${valor}: no es solar baldío`, details: { tipo, valor, nota } });
  return listSolares(user);
};

// Quita una fila de administración: un alta manual o un "no es solar" (la clave vuelve a
// depender solo de lo que detecten las entregas y el campo).
export const quitarSolar = async (id, user) => {
  soloAdmin(user);
  const numero = Number.parseInt(id, 10) || 0;
  if (env.useMemoryDb) {
    const indice = memoria.findIndex((fila) => Number(fila.id) === numero);
    if (indice === -1) throw fail("Ese registro ya no existe.", 404);
    memoria.splice(indice, 1);
    return listSolares(user);
  }
  const pool = getPool();
  const [filas] = await pool.query("SELECT * FROM solares_baldios WHERE id = ?", [numero]);
  if (!filas.length) throw fail("Ese registro ya no existe.", 404);
  await pool.query("DELETE FROM solares_baldios WHERE id = ?", [numero]);
  await auditar({ user, action: "SOLAR_QUITADO", entityId: numero, summary: `${filas[0].tipo === "CLAVE" ? "Clave" : "Abonado"} ${filas[0].valor}: se quitó de solares (${filas[0].estado === "DESCARTADO" ? "vuelve a detectarse" : "alta manual"})`, details: filas[0] });
  return listSolares(user);
};

// Ubicación del solar: el punto marcado en campo y, si no hay, el SIG (punto de catastro
// o lote; "aproximada" si solo se conoce el predio). El SIG es opcional.
const ubicacionSolar = async (solar) => {
  const punto = solar.campo.find((item) => Number.isFinite(item.latitude) && Number.isFinite(item.longitude));
  if (punto) return { lat: punto.latitude, lng: punto.longitude, fuente: "campo", aproximada: false, fecha: punto.fecha };
  if (!solar.clave || !isGisConfigured()) return null;
  try {
    const encontrada = (await ubicarClaves([solar.clave]))[solar.clave];
    return encontrada ? { ...encontrada, fuente: encontrada.fuente === "lote" ? "sig_lote" : "sig_catastro" } : null;
  } catch (error) {
    console.error("Ubicación del solar en el SIG fallida:", error.message);
    return null;
  }
};

// Ficha de un solar: ciclo por ciclo, la factura (sin entregar, con técnico y motivo, o
// entregada en el lote del barrio) y la deuda de la cuenta en el padrón de ese ciclo.
export const fichaSolar = async (query = {}, user) => {
  const llave = String(query.llave || "").trim();
  if (!llave) throw fail("Falta el solar.");
  const { solares } = await listSolares(user);
  const solar = solares.find((item) => item.llave === llave);
  if (!solar) throw fail("Ese solar ya no está en la lista.", 404);
  const abonados = solar.cuentas.map((cuenta) => llaveSolar("ABONADO", cuenta.abonado)).filter(Boolean);
  const hoy = new Date().toISOString().slice(0, 10);

  let lotes = [];
  let cortes = [];
  let versiones = [];
  if (!env.useMemoryDb) {
    const pool = getPool();
    const [[filasLotes], [filasCortes], todas] = await Promise.all([
      solar.barrio_codigo
        ? pool.query(`SELECT entrega_lotes.id, entrega_lotes.fecha, entrega_lotes.estado, entrega_lotes.tipo_documento, personal_campo.nombre_completo AS tecnico
            FROM entrega_lotes LEFT JOIN personal_campo ON personal_campo.id = entrega_lotes.responsable_id
            WHERE entrega_lotes.barrio_codigo = ? AND entrega_lotes.fecha >= DATE_SUB(CURDATE(), INTERVAL 18 MONTH)`, [solar.barrio_codigo])
        : [[]],
      pool.query("SELECT fecha_corte FROM entrega_ciclos ORDER BY fecha_corte"),
      versionesPadron({ pool })
    ]);
    lotes = filasLotes;
    cortes = filasCortes.map((fila) => fila.fecha_corte);
    versiones = todas;
  }

  // Primero se arman los ciclos sin montos para saber qué copias del padrón hacen falta;
  // se bajan con las cuentas de todos los solares, así la siguiente ficha sale de la caché.
  const base = armarCiclosSolar({ solar, lotes, cortes, versiones, hoy });
  const necesarias = [...new Map(base.filter((ciclo) => !ciclo.en_curso)
    .map((ciclo) => versionHasta(versiones, ciclo.fin)).filter(Boolean)
    .map((version) => [version.codigo_lote, version])).values()];
  const todasLasCuentas = solares.flatMap((item) => item.cuentas.map((cuenta) => llaveSolar("ABONADO", cuenta.abonado)));
  const saldos = abonados.length && necesarias.length ? await saldosEnVersiones(necesarias, [...abonados, ...todasLasCuentas]) : new Map();
  const ciclos = armarCiclosSolar({ solar, lotes, cortes, versiones, hoy, abonados, saldosDe: (version) => saldos.get(version.codigo_lote) || null });

  return {
    solar,
    ciclos,
    resumen: resumenCiclos(ciclos),
    ubicacion: await ubicacionSolar(solar),
    padron: { copias: versiones.length, primera: versiones[0]?.fecha || "", sin_copia: ciclos.filter((ciclo) => !ciclo.en_curso && !ciclo.deuda).length },
    generado: new Date().toISOString()
  };
};
