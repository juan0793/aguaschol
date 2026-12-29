// Reclamos de servicio: no llega el agua, alcantarillado roto, no pasa la basura… Los anota
// el perfil Reclamos (o administración) y los resuelve otro departamento; aquí se lleva el
// control: cuántos hay por barrio y problema, y cuánto llevan. Reglas en serviciosReclamosRules.js.
import { getPool } from "../config/db.js";
import { assertOperationalWrite } from "../utils/permissions.js";
import { createAuditLog } from "./auditService.js";
import { getMasterRecords, normalizeLookupKey } from "./claveLookupService.js";
import { buscarEnPadron, rangoDeFecha, resumirAbonado } from "./entregasReclamosRules.js";
import { codigoBarrioDeClave } from "./entregasRepartoRules.js";
import { leerRepartoBarrios } from "./entregasRepartoService.js";
import { fail, toEntero } from "./entregasRules.js";
import {
  SOLUCIONES_SERVICIO,
  TIPOS_SERVICIO,
  buscarPorNombre,
  esTipo,
  etiquetaTipo,
  limiteAtrasados,
  llaveAbierta,
  normalizarCambio,
  normalizarServicio,
  porDia
} from "./serviciosReclamosRules.js";

const clean = (value) => String(value ?? "").trim();
const nombreDe = (user) => clean(user?.full_name || user?.username).slice(0, 180);
const iso = (fecha) => (fecha ? new Date(fecha).toISOString() : null);
const POR_PAGINA = 30;
const MAX_COINCIDENCIAS = 8;

// Cambia con cada escritura. La pantalla pregunta una vez por minuto si es la misma y solo
// entonces vuelve a pedir la lista: esa pregunta no toca la tabla de reclamos.
const arranque = Date.now().toString(36);
let cambios = 0;
const versionActual = () => `${arranque}-${cambios}`;

const puedeVer = (user) => ["admin", "reclamos"].includes(user?.role);
const puedeAnotar = (user) => puedeVer(user) && !user?.preview;
const assertVer = (user) => { if (!puedeVer(user)) throw fail("Tu perfil no consulta los reclamos de servicio.", 403); };
const assertAnotar = (user) => {
  assertOperationalWrite(user);
  if (!puedeAnotar(user)) throw fail("Tu perfil no anota reclamos de servicio.", 403);
};

const audit = async (user, action, entityId, summary, details) => {
  try {
    await createAuditLog({ actorUserId: user?.id ?? null, actorName: nombreDe(user), action, entityType: "servicio", entityId, summary, details });
  } catch (error) {
    console.error(`Auditoría de reclamos de servicio (${action}) fallida:`, error.message);
  }
};

// Comercialización solo anota, desde su propia pantalla (reclamosComercialService.js).
const assertRegistrar = (user) => { if (user?.role === "comercializacion" && !user.preview) assertOperationalWrite(user); else assertAnotar(user); };

const mapServicio = (fila) => ({
  id: toEntero(fila.id),
  tipo: fila.tipo,
  tipo_etiqueta: etiquetaTipo(fila.tipo),
  barrio_codigo: fila.barrio_codigo,
  barrio_nombre: fila.barrio_nombre,
  numero_abonado: fila.numero_abonado,
  clave_catastral: fila.clave_catastral,
  abonado_nombre: fila.abonado_nombre,
  telefono: fila.telefono,
  detalle: fila.detalle || "",
  estado: fila.estado,
  llamadas: toEntero(fila.llamadas) || 1,
  ultima_llamada: iso(fila.ultima_llamada),
  nota: fila.nota,
  atendido_en: iso(fila.atendido_en),
  resuelto_en: iso(fila.resuelto_en),
  resuelto_por_nombre: fila.resuelto_por_nombre,
  created_by_nombre: fila.created_by_nombre,
  created_at: iso(fila.created_at)
});

export const versionServicios = (user) => { assertVer(user); return { version: versionActual() }; };

export const listServicios = async (query = {}, user) => {
  assertVer(user);
  const version = versionActual(); // antes de leer: un cambio a media consulta se nota después
  const porPagina = Math.min(Math.max(toEntero(query.filas), 0), POR_PAGINA) || POR_PAGINA;
  const pagina = Math.max(toEntero(query.pagina), 1);
  const estado = ["RESUELTO", "ATRASADOS", "TODOS"].includes(clean(query.estado)) ? clean(query.estado) : "ABIERTOS";
  // La tabla por barrio sigue a la fecha, el estado y la búsqueda; la lista, además, al
  // barrio y al problema elegidos en ella.
  // Todas las palabras, en cualquier orden y campo: "maria centro" halla a María del Bo. El Centro.
  const palabras = clean(query.q).slice(0, 80).split(/\s+/).filter(Boolean);
  const deBusqueda = palabras.map(() => "CONCAT_WS(' ', clave_catastral, numero_abonado, abonado_nombre, barrio_nombre, telefono) LIKE ?");
  const deQ = palabras.map((palabra) => `%${palabra.replace(/[\\%_]/g, "\\$&")}%`);
  const rango = rangoDeFecha(query.fecha);
  const comunes = [...(rango ? ["created_at >= ? AND created_at < ?"] : []), ...deBusqueda];
  const deComunes = [...(rango ? [rango.desde, rango.hasta] : []), ...deQ];
  const deEstado = { ABIERTOS: ["estado <> 'RESUELTO'"], ATRASADOS: ["estado <> 'RESUELTO'", "created_at < ?"], RESUELTO: ["estado = 'RESUELTO'"], TODOS: [] }[estado];
  const limite = limiteAtrasados();
  const deLimite = estado === "ATRASADOS" ? [limite] : [];
  const deTabla = [...comunes, ...deEstado];
  const paramsTabla = [...deComunes, ...deLimite];
  const deLista = [...deTabla];
  const params = [...paramsTabla];
  if (esTipo(clean(query.tipo))) { deLista.push("tipo = ?"); params.push(clean(query.tipo)); }
  if (clean(query.barrio)) { deLista.push("barrio_codigo = ?"); params.push(clean(query.barrio)); }
  const donde = (filtros) => (filtros.length ? `WHERE ${filtros.join(" AND ")}` : "");
  // Sin cuenta, los problemas de una misma llamada comparten barrio y hora: es una persona.
  const persona = "COALESCE(NULLIF(numero_abonado, ''), NULLIF(clave_catastral, ''), CONCAT('#', barrio_codigo, ' ', abonado_nombre, ' ', created_at))";

  const pool = getPool();
  const orden = estado === "RESUELTO" ? "resuelto_en DESC, id DESC" : "estado = 'RESUELTO', created_at, id";
  const leerLista = () => [
    pool.query(`SELECT * FROM servicio_reclamos ${donde(deLista)} ORDER BY ${orden} LIMIT ? OFFSET ?`, [...params, porPagina, (pagina - 1) * porPagina]),
    pool.query(`SELECT COUNT(*) AS total FROM servicio_reclamos ${donde(deLista)}`, params)
  ];
  // Las personas de un barrio: sin volver a sumar toda la tabla.
  if (clean(query.solo) === "lista") {
    const [[filas], [[{ total }]]] = await Promise.all(leerLista());
    return { items: filas.map(mapServicio), total: toEntero(total), pagina, por_pagina: porPagina, estado, version };
  }
  const [[filas], [[{ total }]], [tabla], [conteos], [tiempos], [[{ personas }]], [[{ primero }]], [dias]] = await Promise.all([
    ...leerLista(),
    pool.query(
      `SELECT barrio_codigo, tipo, MAX(barrio_nombre) AS barrio_nombre, COUNT(*) AS total,
         SUM(estado <> 'RESUELTO') AS abiertos, SUM(estado = 'EN_ATENCION') AS en_atencion,
         MIN(CASE WHEN estado <> 'RESUELTO' THEN created_at END) AS mas_antiguo, MAX(id) AS hasta_id
       FROM servicio_reclamos ${donde(deTabla)} GROUP BY barrio_codigo, tipo`,
      paramsTabla
    ),
    pool.query(`SELECT estado, COUNT(*) AS total, SUM(estado <> 'RESUELTO' AND created_at < ?) AS atrasados FROM servicio_reclamos ${donde(comunes)} GROUP BY estado`, [limite, ...deComunes]),
    pool.query(
      `SELECT tipo, COUNT(*) AS resueltos, AVG(TIMESTAMPDIFF(MINUTE, created_at, resuelto_en)) / 1440 AS dias
       FROM servicio_reclamos ${donde([...comunes, "estado = 'RESUELTO'"])} GROUP BY tipo`,
      deComunes
    ),
    pool.query(`SELECT COUNT(DISTINCT ${persona}) AS personas FROM servicio_reclamos ${donde(deTabla)}`, paramsTabla),
    pool.query("SELECT MIN(created_at) AS primero FROM servicio_reclamos"),
    // Para el calendario: cuántos entraron cada día (hora de Honduras, UTC-6), sin mirar la fecha elegida.
    pool.query(
      `SELECT FLOOR((UNIX_TIMESTAMP(created_at) - 21600) / 86400) AS dia, COUNT(*) AS total
       FROM servicio_reclamos ${donde([...deBusqueda, ...deEstado])} GROUP BY dia`,
      [...deQ, ...deLimite]
    )
  ]);
  return {
    items: filas.map(mapServicio),
    total: toEntero(total),
    pagina,
    por_pagina: porPagina,
    estado,
    version,
    por_barrio: tabla.map((fila) => ({
      barrio_codigo: fila.barrio_codigo,
      barrio_nombre: fila.barrio_nombre,
      tipo: fila.tipo,
      total: toEntero(fila.total),
      abiertos: toEntero(fila.abiertos),
      en_atencion: toEntero(fila.en_atencion),
      mas_antiguo: iso(fila.mas_antiguo),
      hasta_id: toEntero(fila.hasta_id)
    })),
    personas: toEntero(personas),
    conteos: Object.fromEntries(conteos.map((fila) => [fila.estado, toEntero(fila.total)])),
    atrasados: conteos.reduce((suma, fila) => suma + toEntero(fila.atrasados), 0),
    tiempos: tiempos.map((fila) => ({ tipo: fila.tipo, resueltos: toEntero(fila.resueltos), dias: Math.round(Number(fila.dias) * 10) / 10 })),
    primero: iso(primero),
    por_dia: porDia(dias),
    tipos: TIPOS_SERVICIO,
    soluciones: SOLUCIONES_SERVICIO,
    permisos: { anotar: puedeAnotar(user) }
  };
};

// Los nombres de los barrios casi no cambian: se guardan un minuto para no releerlos en cada letra.
let barriosGuardados = { hasta: 0, nombres: null };
const nombresDeBarrio = () => {
  if (Date.now() > barriosGuardados.hasta) {
    const nombres = leerRepartoBarrios().then(({ barrios }) => new Map(barrios.map((barrio) => [barrio.codigo, barrio.nombre])));
    barriosGuardados = { hasta: Date.now() + 60_000, nombres };
    nombres.catch(() => { barriosGuardados = { hasta: 0, nombres: null }; });
  }
  return barriosGuardados.nombres;
};

// Deja listos los nombres y los barrios antes de la primera búsqueda.
export const prepararBusqueda = async (user) => {
  assertVer(user);
  buscarPorNombre(getMasterRecords(), "preparar", 1);
  await nombresDeBarrio();
};

export const barriosServicios = async (user) => {
  assertVer(user);
  return [...(await nombresDeBarrio())].map(([codigo, nombre]) => ({ codigo, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre, "es"));
};

// Quién llama: por clave, número de abonado o nombre, con lo que ya tiene abierto.
export const buscarAbonado = async (query = {}, user) => {
  assertVer(user);
  const texto = clean(query.q).slice(0, 80);
  if (!texto) throw fail("Escribe la clave, el abonado o el nombre.");
  let hallados;
  let total;
  if (/\d/.test(texto)) {
    const { coincidencias } = buscarEnPadron(getMasterRecords(), texto, normalizeLookupKey);
    total = coincidencias.length;
    hallados = coincidencias.slice(0, MAX_COINCIDENCIAS);
  } else ({ total, hallados } = buscarPorNombre(getMasterRecords(), texto, MAX_COINCIDENCIAS));
  const barrios = await nombresDeBarrio();
  const abonados = hallados.map(resumirAbonado).map(({ barrio_colonia, ...item }) => ({
    ...item, barrio_nombre: barrios.get(item.barrio_codigo) || barrio_colonia || (item.barrio_codigo ? `Barrio ${item.barrio_codigo}` : "")
  }));
  const llaves = abonados.flatMap((item) => TIPOS_SERVICIO.map((tipo) => llaveAbierta({ ...item, tipo: tipo.codigo }))).filter(Boolean);
  const [abiertos] = llaves.length
    ? await getPool().query("SELECT llave_abierta, tipo, created_at, llamadas FROM servicio_reclamos WHERE llave_abierta IN (?)", [llaves])
    : [[]];
  return {
    total,
    coincidencias: abonados.map((item) => ({
      ...item,
      abiertos: abiertos
        .filter((fila) => fila.llave_abierta === llaveAbierta({ ...item, tipo: fila.tipo }))
        .map((fila) => ({ tipo: fila.tipo, created_at: iso(fila.created_at), llamadas: toEntero(fila.llamadas) }))
    }))
  };
};

const leer = async (id) => {
  const [[fila]] = await getPool().query("SELECT * FROM servicio_reclamos WHERE id = ?", [toEntero(id)]);
  if (!fila) throw fail("El reclamo no existe o ya fue eliminado.", 404);
  return fila;
};

export const crearServicio = async (payload = {}, user) => {
  assertRegistrar(user);
  const datos = normalizarServicio(payload);
  // El padrón manda sobre lo que mande la pantalla: nombre, clave, abonado y barrio.
  if (datos.clave_catastral || datos.numero_abonado) {
    const { coincidencias } = buscarEnPadron(getMasterRecords(), datos.clave_catastral || datos.numero_abonado, normalizeLookupKey);
    const cuenta = coincidencias.find((item) => !datos.numero_abonado || clean(item.abonado) === datos.numero_abonado);
    if (!cuenta) throw fail("Ese abonado ya no aparece en el padrón. Búscalo otra vez.");
    const { barrio_colonia, ...abonado } = resumirAbonado(cuenta);
    Object.assign(datos, abonado, { barrio_codigo: abonado.barrio_codigo || datos.barrio_codigo, barrio_nombre: barrio_colonia });
  }
  if (!datos.barrio_codigo) throw fail("La clave no dice el barrio. Elígelo en la lista.");
  const nombre = (await nombresDeBarrio()).get(datos.barrio_codigo);
  if (!nombre && !datos.clave_catastral) throw fail("Elige un barrio de la lista.");
  datos.barrio_nombre = clean(nombre || datos.barrio_nombre || `Barrio ${datos.barrio_codigo}`).slice(0, 180);

  const pool = getPool();
  const conexion = await pool.getConnection();
  const guardados = [];
  try {
    await conexion.beginTransaction();
    const ahora = Math.floor(Date.now() / 1000);
    for (const tipo of datos.tipos) {
      // Si ya está abierto, la base lo reconoce por su llave y solo suma la llamada.
      const [resultado] = await conexion.query(
        `INSERT INTO servicio_reclamos
           (tipo, barrio_codigo, barrio_nombre, numero_abonado, clave_catastral, abonado_nombre, telefono, detalle, llave_abierta, created_by, created_by_nombre, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, FROM_UNIXTIME(?))
         ON DUPLICATE KEY UPDATE id = LAST_INSERT_ID(id), llamadas = llamadas + 1, ultima_llamada = CURRENT_TIMESTAMP,
           telefono = IF(VALUES(telefono) <> '', VALUES(telefono), telefono),
           detalle = IF(VALUES(detalle) <> '', LEFT(CONCAT_WS('\\n', NULLIF(detalle, ''), VALUES(detalle)), 4000), detalle)`,
        [tipo, datos.barrio_codigo, datos.barrio_nombre, datos.numero_abonado, datos.clave_catastral, datos.abonado_nombre,
          datos.telefono, datos.detalle, llaveAbierta({ ...datos, tipo }), user.id ?? null, nombreDe(user), ahora]
      );
      guardados.push({ id: resultado.insertId, tipo, repetido: resultado.affectedRows !== 1 });
    }
    await conexion.commit();
    cambios += 1;
  } catch (error) { await conexion.rollback(); throw error; } finally { conexion.release(); }

  const [[filas], [cuentas]] = await Promise.all([
    pool.query("SELECT * FROM servicio_reclamos WHERE id IN (?)", [guardados.map((item) => item.id)]),
    pool.query("SELECT tipo, COUNT(*) AS van FROM servicio_reclamos WHERE barrio_codigo = ? AND tipo IN (?) AND estado <> 'RESUELTO' GROUP BY tipo", [datos.barrio_codigo, datos.tipos])
  ]);
  const reclamos = guardados.map(({ id, tipo, repetido }) => ({
    ...mapServicio(filas.find((fila) => toEntero(fila.id) === toEntero(id))), repetido, van: toEntero(cuentas.find((fila) => fila.tipo === tipo)?.van)
  }));
  await Promise.all(reclamos.map((item) => audit(user, item.repetido ? "SERVICIO_LLAMADA" : "SERVICIO_ANOTADO", item.id, `${item.tipo_etiqueta} en ${datos.barrio_nombre}`, { tipo: item.tipo, barrio: datos.barrio_codigo })));
  // El primero va también suelto: así lo lee una pestaña abierta con la versión anterior.
  return { ...reclamos[0], reclamos };
};

const CAMBIOS = {
  EN_ATENCION: "estado = 'EN_ATENCION', atendido_en = COALESCE(atendido_en, CURRENT_TIMESTAMP)",
  RESUELTO: "estado = 'RESUELTO', resuelto_en = CURRENT_TIMESTAMP, llave_abierta = NULL"
};

// Volver a abrir. Al deshacer un cierre, lo que ya estaba en atención sigue en atención.
const reabrir = async (conexion, filas, deshacer) => {
  let cambiados = 0;
  for (const fila of filas) {
    try {
      const [{ affectedRows }] = await conexion.query(
        `UPDATE servicio_reclamos SET estado = IF(? AND atendido_en IS NOT NULL, 'EN_ATENCION', 'PENDIENTE'), atendido_en = IF(?, atendido_en, NULL),
           resuelto_en = NULL, resuelto_por_nombre = '', nota = '', llave_abierta = ?
         WHERE id = ? AND estado ${deshacer ? "= 'RESUELTO'" : "<> 'PENDIENTE'"}`,
        [deshacer, deshacer, llaveAbierta(fila), fila.id]
      );
      cambiados += affectedRows;
    } catch (error) {
      if (error.code === "ER_DUP_ENTRY") throw fail(`${clean(fila.abonado_nombre) || "Este abonado"} ya tiene otro reclamo abierto por lo mismo.`, 409);
      throw error;
    }
  }
  return cambiados;
};

// Uno o varios reclamos, o todos los abiertos de un barrio con el mismo problema (hasta el último
// que se veía en pantalla: uno que entró después no se da por resuelto sin haberlo visto).
// Devuelve los que cambiaron, para poder deshacerlo.
export const cambiarServicio = async (payload = {}, user) => {
  assertAnotar(user);
  const { estado, nota, grupo, ids, deshacer } = normalizarCambio(payload);
  const conexion = await getPool().getConnection();
  let filas;
  let cambiados;
  try {
    await conexion.beginTransaction();
    [filas] = await conexion.query(
      `SELECT * FROM servicio_reclamos WHERE ${grupo ? "barrio_codigo = ? AND tipo = ? AND id <= ? AND estado <> 'RESUELTO'" : "id IN (?)"} FOR UPDATE`,
      grupo ? [grupo.barrio_codigo, grupo.tipo, grupo.hasta_id] : [ids]
    );
    if (!grupo && !filas.length) throw fail("El reclamo no existe o ya fue eliminado.", 404);
    if (estado === "PENDIENTE") cambiados = await reabrir(conexion, filas, deshacer);
    else {
      filas = filas.filter((fila) => fila.estado !== "RESUELTO" && fila.estado !== estado);
      cambiados = 0;
      if (filas.length) [{ affectedRows: cambiados }] = await conexion.query(
        `UPDATE servicio_reclamos SET ${CAMBIOS[estado]}, nota = IF(? <> '', ?, nota)${estado === "RESUELTO" ? ", resuelto_por_nombre = ?" : ""} WHERE id IN (?)`,
        [nota, nota, ...(estado === "RESUELTO" ? [nombreDe(user)] : []), filas.map((fila) => fila.id)]
      );
    }
    await conexion.commit();
  } catch (error) { await conexion.rollback(); throw error; } finally { conexion.release(); }
  if (cambiados) {
    cambios += 1;
    const [uno] = filas;
    await audit(user, `SERVICIO_${estado}`, filas.length === 1 ? uno.id : null,
      grupo ? `${etiquetaTipo(grupo.tipo)}: ${cambiados} reclamos del barrio ${grupo.barrio_codigo}` : filas.length === 1 ? `${etiquetaTipo(uno.tipo)} en ${uno.barrio_nombre}` : `${cambiados} reclamos de servicio`,
      { estado, cambiados, ...(nota ? { nota } : {}), ...(deshacer ? { deshacer } : {}), ...(grupo || { ids: filas.map((fila) => toEntero(fila.id)) }) });
  }
  return { cambiados, ids: cambiados ? filas.map((fila) => toEntero(fila.id)) : [] };
};

export const eliminarServicio = async (id, user) => {
  assertAnotar(user);
  const reclamo = await leer(id);
  await getPool().query("DELETE FROM servicio_reclamos WHERE id = ?", [reclamo.id]);
  cambios += 1;
  await audit(user, "SERVICIO_ELIMINADO", reclamo.id, `${etiquetaTipo(reclamo.tipo)} en ${reclamo.barrio_nombre}`, { tipo: reclamo.tipo, barrio: reclamo.barrio_codigo });
  return { eliminado: toEntero(reclamo.id) };
};
