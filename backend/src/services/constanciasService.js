// Constancias que extiende Comercialización. Cada una queda guardada para volver a imprimirla.
// El texto de la hoja vive en frontend/src/modules/constancias/constanciaTexto.js.
import { getPool } from "../config/db.js";
import { assertOperationalWrite } from "../utils/permissions.js";
import { createAuditLog } from "./auditService.js";
import { resolveBarrioNameFromClave } from "./barrioCodeService.js";
import { loteDeClave } from "../utils/claveCanonica.js";
import { getAlcaldiaRecords, getMasterRecords } from "./claveLookupService.js";
import { buscarEnPadrones } from "./consultaCuentas.js";
import { abonadosDeClave, cuentasEnContra, desmentida, filtroConstancias, leerBusqueda, leerClave, nombresDeClave, normalizarConstancia } from "./constanciasRules.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";

const POR_PAGINA = 15;
const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const assertPerfil = (user) => {
  if (!["admin", "comercializacion"].includes(user?.role)) throw fail("Tu perfil no extiende constancias.", 403);
};
const COLUMNAS = "id, tipo, clave_catastral, nombre, barrio, DATE_FORMAT(fecha, '%Y-%m-%d') AS fecha, created_by_nombre, created_at";
const mapConstancia = (fila) => ({
  id: Number(fila.id), tipo: fila.tipo, clave: fila.clave_catastral, nombre: fila.nombre, barrio: fila.barrio,
  fecha: fila.fecha, creada_por: fila.created_by_nombre, creada_en: new Date(fila.created_at).toISOString()
});

// Una unidad ("113-101-19-01") que no está en los padrones se busca por su lote.
const buscar = (clave) => {
  const exacta = buscarEnPadrones(clave);
  if (exacta.resultados.length || !/^\d+(-\d+){3}$/.test(clave)) return { ...exacta, lote: "" };
  const lote = loteDeClave(clave);
  const { resultados } = buscarEnPadrones(lote);
  return { ...exacta, resultados, lote: resultados.length ? lote : "" };
};

// El caserío que la Alcaldía más repite en cada código. Se calcula una vez por padrón.
const caserios = new WeakMap();
const caserioDeCodigo = (codigo) => {
  const filas = getAlcaldiaRecords({ reload: false });
  if (!caserios.has(filas)) {
    const cuenta = new Map();
    for (const { clave_catastral: clave, caserio } of filas) {
      if (!caserio) continue;
      const zona = codigoBarrioDeClave(clave);
      if (!cuenta.has(zona)) cuenta.set(zona, new Map());
      cuenta.get(zona).set(caserio, (cuenta.get(zona).get(caserio) || 0) + 1);
    }
    caserios.set(filas, new Map([...cuenta].map(([zona, nombres]) => [zona, [...nombres].sort((a, b) => b[1] - a[1])[0][0]])));
  }
  return caserios.get(filas).get(codigo) || "";
};

// El barrio como se escribió la última vez en esa zona (así una corrección se hace una sola
// vez); si no hay, el del catálogo, el del padrón de Aguas y al final el caserío de la Alcaldía.
const barrioDe = async (clave) => {
  const codigo = codigoBarrioDeClave(clave);
  const lote = loteDeClave(clave);
  const municipal = () => getAlcaldiaRecords({ reload: false }).find((fila) => fila.caserio && [clave, lote].includes(fila.clave_catastral))?.caserio;
  if (!codigo) return municipal() || ""; // aldeas: las dos letras no son un barrio
  const [[previa]] = await getPool().query("SELECT barrio FROM constancias WHERE clave_catastral LIKE ? ORDER BY id DESC LIMIT 1", [`${clave.split("-")[0]}-%`]);
  return previa?.barrio || resolveBarrioNameFromClave(clave)
    || getMasterRecords().find((fila) => fila.barrio_colonia && codigoBarrioDeClave(fila.clave_catastral) === codigo)?.barrio_colonia
    || municipal() || caserioDeCodigo(codigo);
};

// Lo que hace falta para llenar la hoja con solo escribir la clave.
export const revisarClave = async (texto, user) => {
  assertPerfil(user);
  const clave = leerClave(texto);
  if (!clave) throw fail("Escribe la clave catastral completa, por ejemplo 113-101-19.");
  const { resultados, disponible, lote } = buscar(clave);
  const [barrio, [previas]] = await Promise.all([
    barrioDe(clave),
    getPool().query(`SELECT ${COLUMNAS} FROM constancias WHERE clave_catastral = ? ORDER BY id DESC LIMIT 1`, [clave])
  ]);
  const anterior = previas[0] ? mapConstancia(previas[0]) : null;
  const nombres = nombresDeClave(resultados, anterior, Boolean(lote));
  return {
    clave,
    nombre: nombres[0]?.nombre || "",
    nombres,
    barrio: anterior?.barrio || barrio,
    lote,
    en_padron: resultados.length > 0,
    padron_disponible: disponible,
    abonados: abonadosDeClave(resultados),
    cuentas: cuentasEnContra(resultados),
    anterior
  };
};

export const crearConstancia = async (payload, user) => {
  assertPerfil(user);
  assertOperationalWrite(user);
  const datos = normalizarConstancia(payload);
  const { resultados, disponible, lote } = buscar(datos.clave);
  const conCuenta = cuentasEnContra(resultados).length > 0;
  const enContra = desmentida(datos.tipo, resultados, lote);
  if ((enContra || !disponible) && payload.confirmada !== true) {
    throw fail(disponible
      ? datos.tipo === "CON_AGUA" ? "Esta clave no tiene una cuenta con agua activa en Aguas. Revísala y confirma antes de extender la constancia."
        : "Esta clave tiene una cuenta con servicios o saldo en Aguas. Revísala y confirma antes de extender la constancia."
      : "El padrón de Aguas no está disponible y no se pudo revisar la clave. Confirma que la revisaste.", 409);
  }
  const valores = [datos.tipo, datos.clave, datos.nombre, datos.barrio, datos.fecha];
  // Volver a imprimir lo mismo (o reintentar tras un corte de red) no crea otra.
  const [[igual]] = await getPool().query(
    `SELECT ${COLUMNAS} FROM constancias WHERE tipo = ? AND clave_catastral = ? AND nombre = ? AND barrio = ? AND fecha = ? LIMIT 1`, valores);
  if (igual) return mapConstancia(igual);
  const autor = String(user.full_name || user.username || "").slice(0, 180);
  const [{ insertId }] = await getPool().query(
    "INSERT INTO constancias (tipo, clave_catastral, nombre, barrio, fecha, con_cuenta, created_by, created_by_nombre) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
    [...valores, conCuenta ? 1 : 0, user.id, autor]);
  try {
    await createAuditLog({ actorUserId: user.id, actorName: autor, action: "constancia.emitida", entityType: "constancia", entityId: insertId,
      summary: `Constancia de la clave ${datos.clave}`, details: { tipo: datos.tipo, con_cuenta: conCuenta, desmentida: enContra } });
  } catch (error) { console.error("Auditoría de constancia fallida:", error.message); }
  const [[fila]] = await getPool().query(`SELECT ${COLUMNAS} FROM constancias WHERE id = ?`, [insertId]);
  return mapConstancia(fila);
};

// Las claves de un número de abonado (con su lote), para encontrar sus constancias.
const clavesDeAbonado = (q) => {
  const { numero } = leerBusqueda(q);
  if (!numero) return [];
  const claves = buscarEnPadrones(numero).resultados.map((fila) => leerClave(fila.aguas?.clave)).filter(Boolean);
  return [...new Set(claves.flatMap((clave) => [clave, loteDeClave(clave)]).filter(Boolean))];
};

// La lista va por la fecha de la constancia. `ultima` es la que se extendió al final, aunque
// lleve otra fecha, y `primero` la fecha más vieja (de ahí arranca el calendario).
export const listConstancias = async (query = {}, user) => {
  assertPerfil(user);
  const pagina = Math.max(Math.trunc(Number(query.pagina)) || 1, 1);
  const { donde, params } = filtroConstancias({ q: query.q, fecha: query.fecha, claves: clavesDeAbonado(query.q) });
  const sentido = query.orden === "ANTIGUAS" ? "ASC" : "DESC";
  const [[filas], [[{ total }]], [ultimas], [[{ primero }]]] = await Promise.all([
    getPool().query(`SELECT ${COLUMNAS} FROM constancias ${donde} ORDER BY constancias.fecha ${sentido}, id ${sentido} LIMIT ? OFFSET ?`, [...params, POR_PAGINA, (pagina - 1) * POR_PAGINA]),
    getPool().query(`SELECT COUNT(*) AS total FROM constancias ${donde}`, params),
    getPool().query(`SELECT ${COLUMNAS} FROM constancias ORDER BY id DESC LIMIT 1`),
    getPool().query("SELECT DATE_FORMAT(MIN(fecha), '%Y-%m-%d') AS primero FROM constancias")
  ]);
  return { items: filas.map(mapConstancia), total: Number(total), pagina, por_pagina: POR_PAGINA, paginas: Math.max(Math.ceil(total / POR_PAGINA), 1),
    ultima: ultimas[0] ? mapConstancia(ultimas[0]) : null, primero };
};

// Sale de la lista; en Auditoría queda qué decía y quién la eliminó.
export const eliminarConstancia = async (id, user) => {
  assertPerfil(user);
  assertOperationalWrite(user);
  const [[fila]] = await getPool().query(`SELECT ${COLUMNAS} FROM constancias WHERE id = ?`, [Number(id) || 0]);
  if (!fila) throw fail("Esta constancia ya no está en la lista.", 404);
  const autor = String(user.full_name || user.username || "").slice(0, 180);
  const conexion = await getPool().getConnection();
  try {
    await conexion.beginTransaction();
    await conexion.query("DELETE FROM constancias WHERE id = ?", [fila.id]);
    await createAuditLog({ actorUserId: user.id, actorName: autor, action: "constancia.eliminada", entityType: "constancia", entityId: fila.id,
      summary: `Constancia eliminada de la clave ${fila.clave_catastral}`, details: mapConstancia(fila), executor: conexion });
    await conexion.commit();
  } catch (error) { await conexion.rollback(); throw error; } finally { conexion.release(); }
  return { id: Number(fila.id) };
};
