import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { createAuditLog } from "./auditService.js";
import { buildAvisoHtml } from "../utils/avisoTemplate.js";
import { deleteStoredPhoto, saveUploadedPhoto } from "./fileStorageService.js";
import { getBarrioByClave } from "./barrioCodeService.js";
import { likeValue, normalizeDateField, normalizeKey } from "../utils/normalize.js";
import { claveCanonica } from "../utils/claveCanonica.js";
import { getAnalistaDatos } from "./clandestinosAjustesService.js";

const memoryRecords = [
  {
    id: 1,
    clave_catastral: "10-22-23",
    clave_norm: "10-22-23",
    abonado: "",
    nombre_catastral: "10-22-23",
    inquilino: "",
    barrio_colonia: "Barrio San Juan Bosco",
    identidad: "",
    telefono: "",
    accion_inspeccion:
      "Inspeccion realizada por Oscar Ivan Alvarez, tiene activos los tres servicios y se visualiza la conexion de agua potable y alcantarillado sanitario.",
    situacion_inmueble: "Habitado",
    tendencia_inmueble: "",
    uso_suelo: "Residencial",
    actividad: "Vivienda",
    codigo_sector: "",
    comentarios: "Clandestino",
    estado_padron: "clandestino",
    clave_alcaldia: "",
    nombre_alcaldia: "",
    barrio_alcaldia: "",
    conexion_agua: "Si",
    conexion_alcantarillado: "Si",
    recoleccion_desechos: "Si",
    foto_path: "",
    fecha_aviso: "2026-03-17",
    firmante_aviso: "Maria Eugenia Berrios",
    cargo_firmante: "Jefe de Facturacion",
    levantamiento_datos: "LUIS FERNANDO HERRERA SOLIZ",
    analista_datos: "Ing. Juan Ordoñez Bonilla",
    printed_at: null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString()
  }
];

const padronStatuses = new Set(["clandestino", "varios_padrones", "reportada"]);

// clave_catastral queda como se escribió (sale en documentos impresos); clave_norm es la
// clave canónica con la que se compara el caso entre el banco, la Alcaldía y las fichas.
const mapPayload = (payload) => ({
  clave_catastral: normalizeKey(payload.clave_catastral),
  clave_norm: claveCanonica(payload.clave_catastral),
  abonado: payload.abonado?.trim() ?? "",
  nombre_catastral: payload.nombre_catastral?.trim() ?? "",
  inquilino: payload.inquilino?.trim() ?? "",
  barrio_colonia: payload.barrio_colonia?.trim() ?? "",
  identidad: payload.identidad?.trim() ?? "",
  telefono: payload.telefono?.trim() ?? "",
  accion_inspeccion: payload.accion_inspeccion?.trim() ?? "",
  situacion_inmueble: payload.situacion_inmueble?.trim() ?? "",
  tendencia_inmueble: payload.tendencia_inmueble?.trim() ?? "",
  uso_suelo: payload.uso_suelo?.trim() ?? "",
  actividad: payload.actividad?.trim() ?? "",
  codigo_sector: payload.codigo_sector?.trim() ?? "",
  comentarios: payload.comentarios?.trim() ?? "",
  estado_padron: padronStatuses.has(payload.estado_padron) ? payload.estado_padron : "clandestino",
  clave_alcaldia: payload.clave_alcaldia?.trim() ?? "",
  nombre_alcaldia: payload.nombre_alcaldia?.trim() ?? "",
  barrio_alcaldia: payload.barrio_alcaldia?.trim() ?? "",
  conexion_agua: payload.conexion_agua?.trim() || "Por verificar",
  conexion_alcantarillado: payload.conexion_alcantarillado?.trim() || "Por verificar",
  recoleccion_desechos: payload.recoleccion_desechos?.trim() || "Por verificar",
  fecha_aviso: normalizeDateField(payload.fecha_aviso),
  firmante_aviso: payload.firmante_aviso?.trim() ?? "",
  cargo_firmante: payload.cargo_firmante?.trim() ?? "",
  levantamiento_datos: payload.levantamiento_datos?.trim() ?? "",
  analista_datos: payload.analista_datos?.trim() ?? ""
});

const applyBarrioFromClave = async (data) => {
  if (data.barrio_colonia) {
    return data;
  }

  const match = await getBarrioByClave(data.clave_catastral);
  return match?.barrio ? { ...data, barrio_colonia: match.barrio } : data;
};

const mapArchivePayload = (payload = {}) => ({
  archived_reason: payload.archived_reason?.trim() ?? ""
});

const ensureKey = (payload) => {
  if (!payload.clave_catastral) {
    const error = new Error("La clave catastral es obligatoria.");
    error.status = 400;
    throw error;
  }
};

const fechaCorta = (value) => {
  const date = value ? new Date(value) : null;
  if (!date || Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("es-HN", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "America/Tegucigalpa" });
};

// Aviso para quien intenta registrar una clave que ya tiene ficha: dice cuándo y quién la
// ingresó y qué hacer, en lugar del "Duplicate entry" de MySQL.
export const mensajeClaveRepetida = (clave, existente = null) => {
  const escrita = existente?.clave_catastral || clave;
  const base = !clave || escrita === clave
    ? `La clave catastral ${escrita} ya se ingresó`
    : `La clave catastral ${clave} ya se ingresó como ${escrita}`;
  if (existente?.archived_at) return `${base} y su ficha está archivada. Restáurala desde Archivados en lugar de crearla de nuevo.`;
  const fecha = fechaCorta(existente?.created_at);
  const tecnico = String(existente?.levantamiento_datos || "").trim();
  const detalle = [fecha && `el ${fecha}`, tecnico && `por ${tecnico}`].filter(Boolean).join(" ");
  return `${base}${detalle ? ` ${detalle}` : ""}. Búscala en el listado de fichas para revisarla o editarla.`;
};

const claveRepetidaError = (clave, existente) => {
  const error = new Error(mensajeClaveRepetida(clave, existente));
  error.status = 409;
  error.code = "CLAVE_REPETIDA";
  return error;
};

// Ficha (activa o archivada) que ya usa esta clave, escrita igual o con la misma clave
// canónica ("89-13-5" = "89-13-05"). excludeId deja fuera la ficha que se está editando.
const findFichaConClave = async (data, excludeId = null) => {
  const exclude = excludeId == null ? null : Number(excludeId);
  if (env.useMemoryDb) {
    const coincide = (item) =>
      item.id !== exclude &&
      (item.clave_catastral === data.clave_catastral ||
        (data.clave_norm && (item.clave_norm || claveCanonica(item.clave_catastral)) === data.clave_norm));
    const matches = memoryRecords.filter(coincide);
    return matches.find((item) => !item.archived_at) ?? matches[0] ?? null;
  }

  const [rows] = await getPool().query(
    `SELECT id, clave_catastral, archived_at, created_at, levantamiento_datos
     FROM inmuebles_clandestinos
     WHERE (clave_catastral = ?${data.clave_norm ? " OR clave_norm = ?" : ""})${exclude == null ? "" : " AND id <> ?"}
     ORDER BY (archived_at IS NULL) DESC, (clave_catastral = ?) DESC, id
     LIMIT 1`,
    [data.clave_catastral, ...(data.clave_norm ? [data.clave_norm] : []), ...(exclude == null ? [] : [exclude]), data.clave_catastral]
  );
  return rows[0] ?? null;
};

const ensureClaveLibre = async (data, excludeId = null) => {
  const existente = await findFichaConClave(data, excludeId);
  if (existente) throw claveRepetidaError(data.clave_catastral, existente);
};

// Si otra persona guarda la misma clave entre la comprobación y el INSERT/UPDATE, MySQL
// responde ER_DUP_ENTRY; se responde con el mismo aviso.
const traducirDuplicado = async (error, data, excludeId = null) => {
  if (error?.code !== "ER_DUP_ENTRY") return error;
  const existente = await findFichaConClave(data, excludeId).catch(() => null);
  return claveRepetidaError(data.clave_catastral, existente);
};

const sortByUpdatedAt = (items) =>
  [...items].sort((a, b) => new Date(b.updated_at) - new Date(a.updated_at));

export const listInmuebles = async ({ query = "", archived = false } = {}) => {
  if (env.useMemoryDb) {
    const term = query.trim().toLowerCase();
    const scoped = memoryRecords.filter((item) => Boolean(item.archived_at) === archived);
    const filtered = term
      ? scoped.filter((item) =>
          [item.clave_catastral, item.abonado, item.barrio_colonia]
            .join(" ")
            .toLowerCase()
            .includes(term)
        )
      : scoped;

    return sortByUpdatedAt(filtered);
  }

  const pool = getPool();
  const sql = `
    SELECT *
    FROM inmuebles_clandestinos
    WHERE archived_at IS ${archived ? "NOT NULL" : "NULL"}
      AND (? = '' OR clave_catastral LIKE ? OR abonado LIKE ? OR barrio_colonia LIKE ?)
    ORDER BY updated_at DESC
  `;
  const term = query.trim();
  const [rows] = await pool.query(sql, [term, likeValue(term), likeValue(term), likeValue(term)]);
  return rows;
};

export const listInmuebleSummary = async () => {
  const fields = [
    "id",
    "clave_catastral",
    "barrio_colonia",
    "estado_padron",
    "estado_operativo",
    "aviso_plazo_tipo",
    "fecha_limite_aviso",
    "foto_path",
    "fecha_aviso",
    "levantamiento_datos",
    "analista_datos",
    "created_at",
    "updated_at"
  ];

  if (env.useMemoryDb) {
    return sortByUpdatedAt(memoryRecords.filter((item) => !item.archived_at))
      .map((item) => Object.fromEntries(fields.map((field) => [field, item[field] ?? null])));
  }

  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT ${fields.join(", ")}
     FROM inmuebles_clandestinos
     WHERE archived_at IS NULL
     ORDER BY updated_at DESC`
  );
  return rows;
};

// Busca la ficha activa de una clave. Compara por clave canónica, así "89-13-5" y
// "89-13-05" son la misma ficha; si varias coinciden, gana la escrita igual. Una clave
// que no se puede leer como clave solo coincide con su texto exacto.
export const getByClave = async (clave) => {
  const normalized = normalizeKey(clave);
  const canonica = claveCanonica(clave);
  const coincide = (item) => item.clave_catastral === normalized || (canonica && (item.clave_norm || claveCanonica(item.clave_catastral)) === canonica);

  if (env.useMemoryDb) {
    const activas = memoryRecords.filter((item) => !item.archived_at && coincide(item));
    return activas.find((item) => item.clave_catastral === normalized) ?? activas[0] ?? null;
  }

  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT * FROM inmuebles_clandestinos
     WHERE archived_at IS NULL AND (clave_catastral = ?${canonica ? " OR clave_norm = ?" : ""})
     ORDER BY (clave_catastral = ?) DESC, id LIMIT 1`,
    [normalized, ...(canonica ? [canonica] : []), normalized]
  );
  return rows[0] ?? null;
};

// Lo mínimo de cada ficha para el seguimiento de casos: todas, también las archivadas
// (archivar no cambia la etapa del caso).
export const listFichasSeguimiento = async () => {
  if (env.useMemoryDb) {
    return memoryRecords.map((item) => ({
      id: item.id,
      clave_catastral: item.clave_catastral,
      clave_norm: item.clave_norm || claveCanonica(item.clave_catastral),
      estado_operativo: item.estado_operativo || "pending",
      archived_at: item.archived_at || null
    }));
  }

  const [rows] = await getPool().query(
    "SELECT id, clave_catastral, clave_norm, COALESCE(estado_operativo, 'pending') AS estado_operativo, archived_at FROM inmuebles_clandestinos"
  );
  return rows.map((row) => ({ ...row, id: Number(row.id), clave_norm: row.clave_norm || claveCanonica(row.clave_catastral) }));
};

export const findByAbonadoOrClave = async (value) => {
  const term = String(value ?? "").trim();
  const clave = normalizeKey(term);
  if (!term) return [];

  if (env.useMemoryDb) {
    return memoryRecords.filter(
      (item) => !item.archived_at && (item.clave_catastral === clave || item.abonado === term)
    );
  }

  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT * FROM inmuebles_clandestinos
     WHERE archived_at IS NULL AND (clave_catastral = ? OR abonado = ?)
     ORDER BY updated_at DESC`,
    [clave, term]
  );
  return rows;
};

export const getById = async (id, { includeArchived = true } = {}) => {
  if (env.useMemoryDb) {
    return (
      memoryRecords.find(
        (item) => item.id === Number(id) && (includeArchived ? true : !item.archived_at)
      ) ?? null
    );
  }

  const pool = getPool();
  const [rows] = await pool.query(
    `SELECT * FROM inmuebles_clandestinos WHERE id = ? ${
      includeArchived ? "" : "AND archived_at IS NULL"
    } LIMIT 1`,
    [id]
  );
  return rows[0] ?? null;
};

export const createInmueble = async (payload, options = {}) => {
  const data = await applyBarrioFromClave(mapPayload(payload));
  ensureKey(data);
  // Sin analista escrito, firma el "Analista de datos" configurado en el módulo.
  if (!data.analista_datos) data.analista_datos = await getAnalistaDatos().catch(() => "");

  await ensureClaveLibre(data);

  if (env.useMemoryDb) {
    const record = {
      id: memoryRecords.length + 1,
      ...data,
      foto_path: "",
      printed_at: null,
      archived_at: null,
      archived_reason: "",
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString()
    };
    memoryRecords.unshift(record);
    return record;
  }

  const pool = getPool();
  const [result] = await pool.query(
    `
      INSERT INTO inmuebles_clandestinos (
        clave_catastral, clave_norm, abonado, nombre_catastral, inquilino, barrio_colonia,
        identidad, telefono, accion_inspeccion, situacion_inmueble, tendencia_inmueble,
        uso_suelo, actividad, codigo_sector, comentarios, estado_padron,
        clave_alcaldia, nombre_alcaldia, barrio_alcaldia, conexion_agua,
        conexion_alcantarillado, recoleccion_desechos, fecha_aviso, firmante_aviso,
        cargo_firmante, levantamiento_datos, analista_datos
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `,
    [
      data.clave_catastral,
      data.clave_norm,
      data.abonado,
      data.nombre_catastral,
      data.inquilino,
      data.barrio_colonia,
      data.identidad,
      data.telefono,
      data.accion_inspeccion,
      data.situacion_inmueble,
      data.tendencia_inmueble,
      data.uso_suelo,
      data.actividad,
      data.codigo_sector,
      data.comentarios,
      data.estado_padron,
      data.clave_alcaldia,
      data.nombre_alcaldia,
      data.barrio_alcaldia,
      data.conexion_agua,
      data.conexion_alcantarillado,
      data.recoleccion_desechos,
      data.fecha_aviso,
      data.firmante_aviso,
      data.cargo_firmante,
      data.levantamiento_datos,
      data.analista_datos
    ]
  ).catch(async (error) => {
    throw await traducirDuplicado(error, data);
  });

  const record = await getById(result.insertId);
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.created",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha ${record.clave_catastral} creada`
  });
  return record;
};

export const updateInmueble = async (id, payload, options = {}) => {
  const data = await applyBarrioFromClave(mapPayload(payload));
  ensureKey(data);
  // Solo se comprueba si la clave cambia: hay fichas antiguas que comparten clave canónica
  // ("89-13-5" y "89-13-05") y deben poder seguir editándose.
  const actual = await getById(id);
  if (actual && actual.clave_catastral !== data.clave_catastral) await ensureClaveLibre(data, id);

  if (env.useMemoryDb) {
    const index = memoryRecords.findIndex((item) => item.id === Number(id));
    if (index === -1) {
      const error = new Error("Inmueble no encontrado.");
      error.status = 404;
      throw error;
    }

    memoryRecords[index] = {
      ...memoryRecords[index],
      ...data,
      archived_at: memoryRecords[index].archived_at ?? null,
      archived_reason: memoryRecords[index].archived_reason ?? "",
      printed_at: memoryRecords[index].printed_at ?? null,
      updated_at: new Date().toISOString()
    };

    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.updated",
      entityType: "inmueble",
      entityId: memoryRecords[index].id,
      summary: `Ficha ${memoryRecords[index].clave_catastral} actualizada`
    });
    return memoryRecords[index];
  }

  const pool = getPool();
  const [result] = await pool.query(
    `
      UPDATE inmuebles_clandestinos
      SET clave_catastral = ?, clave_norm = ?, abonado = ?, nombre_catastral = ?, inquilino = ?,
          barrio_colonia = ?, identidad = ?, telefono = ?, accion_inspeccion = ?,
          situacion_inmueble = ?, tendencia_inmueble = ?, uso_suelo = ?,
          actividad = ?, codigo_sector = ?, comentarios = ?, estado_padron = ?,
          clave_alcaldia = ?, nombre_alcaldia = ?, barrio_alcaldia = ?, conexion_agua = ?,
          conexion_alcantarillado = ?, recoleccion_desechos = ?, fecha_aviso = ?,
          firmante_aviso = ?, cargo_firmante = ?, levantamiento_datos = ?, analista_datos = ?
      WHERE id = ?
    `,
    [
      data.clave_catastral,
      data.clave_norm,
      data.abonado,
      data.nombre_catastral,
      data.inquilino,
      data.barrio_colonia,
      data.identidad,
      data.telefono,
      data.accion_inspeccion,
      data.situacion_inmueble,
      data.tendencia_inmueble,
      data.uso_suelo,
      data.actividad,
      data.codigo_sector,
      data.comentarios,
      data.estado_padron,
      data.clave_alcaldia,
      data.nombre_alcaldia,
      data.barrio_alcaldia,
      data.conexion_agua,
      data.conexion_alcantarillado,
      data.recoleccion_desechos,
      data.fecha_aviso,
      data.firmante_aviso,
      data.cargo_firmante,
      data.levantamiento_datos,
      data.analista_datos,
      id
    ]
  ).catch(async (error) => {
    throw await traducirDuplicado(error, data, id);
  });

  if (result.affectedRows === 0) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const record = await getById(id);
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.updated",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha ${record.clave_catastral} actualizada`
  });
  return record;
};

export const markInmueblePrinted = async (id, options = {}) => {
  const now = new Date().toISOString();

  if (env.useMemoryDb) {
    const index = memoryRecords.findIndex((item) => item.id === Number(id) && !item.archived_at);
    if (index === -1) {
      const error = new Error("Inmueble no encontrado.");
      error.status = 404;
      throw error;
    }

    memoryRecords[index] = {
      ...memoryRecords[index],
      estado_padron: "reportada",
      printed_at: memoryRecords[index].printed_at || now,
      comentarios: memoryRecords[index].comentarios || "Ficha impresa y retirada del tablero operativo",
      updated_at: now
    };

    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.printed",
      entityType: "inmueble",
      entityId: memoryRecords[index].id,
      summary: `Ficha ${memoryRecords[index].clave_catastral} impresa`
    });
    return memoryRecords[index];
  }

  const existingRecord = await getById(id, { includeArchived: false });
  if (!existingRecord) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const pool = getPool();
  const [result] = await pool.query(
    `
      UPDATE inmuebles_clandestinos
      SET estado_padron = 'reportada',
          printed_at = COALESCE(printed_at, CURRENT_TIMESTAMP),
          comentarios = IF(TRIM(comentarios) = '', 'Ficha impresa y retirada del tablero operativo', comentarios)
      WHERE id = ? AND archived_at IS NULL
    `,
    [id]
  );

  if (result.affectedRows === 0) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const record = await getById(id);
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.printed",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha ${record.clave_catastral} impresa`
  });
  return record;
};

export const attachPhoto = async (id, photoFile, options = {}) => {
  if (env.useMemoryDb) {
    const record = memoryRecords.find((item) => item.id === Number(id));
    if (!record) {
      const error = new Error("Inmueble no encontrado.");
      error.status = 404;
      throw error;
    }

    const previousPhotoPath = record.foto_path;
    const storedPhoto = await saveUploadedPhoto(photoFile);
    record.foto_path = storedPhoto.photoPath;
    record.updated_at = new Date().toISOString();
    if (previousPhotoPath && previousPhotoPath !== record.foto_path) {
      await deleteStoredPhoto(previousPhotoPath);
    }
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.photo_attached",
      entityType: "inmueble",
      entityId: record.id,
      summary: `Fotografia actualizada para ${record.clave_catastral}`,
      details: {
        foto_path: record.foto_path,
        storage: storedPhoto.storage
      }
    });
    return record;
  }

  const previousRecord = await getById(id);
  if (!previousRecord) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const storedPhoto = await saveUploadedPhoto(photoFile);
  const pool = getPool();
  const [result] = await pool.query(
    "UPDATE inmuebles_clandestinos SET foto_path = ? WHERE id = ?",
    [storedPhoto.photoPath, id]
  );

  if (result.affectedRows === 0) {
    await deleteStoredPhoto(storedPhoto.photoPath);
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const record = await getById(id);
  if (previousRecord.foto_path && previousRecord.foto_path !== record.foto_path) {
    await deleteStoredPhoto(previousRecord.foto_path);
  }
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.photo_attached",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Fotografia actualizada para ${record.clave_catastral}`,
    details: {
      foto_path: record.foto_path,
      storage: storedPhoto.storage
    }
  });
  return record;
};

export const archiveInmueble = async (id, payload = {}, options = {}) => {
  const archiveData = mapArchivePayload(payload);

  if (env.useMemoryDb) {
    const record = memoryRecords.find((item) => item.id === Number(id));
    if (!record) {
      const error = new Error("Inmueble no encontrado.");
      error.status = 404;
      throw error;
    }

    if (record.archived_at) {
      return record;
    }

    record.archived_at = new Date().toISOString();
    record.archived_reason = archiveData.archived_reason;
    record.updated_at = new Date().toISOString();
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.archived",
      entityType: "inmueble",
      entityId: record.id,
      summary: `Ficha ${record.clave_catastral} archivada`,
      details: { archived_reason: record.archived_reason }
    });
    return record;
  }

  const pool = getPool();
  const existingRecord = await getById(id);
  if (!existingRecord) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  if (existingRecord.archived_at) {
    return existingRecord;
  }

  const [result] = await pool.query(
    `
      UPDATE inmuebles_clandestinos
      SET archived_at = CURRENT_TIMESTAMP, archived_reason = ?
      WHERE id = ? AND archived_at IS NULL
    `,
    [archiveData.archived_reason, id]
  );

  if (result.affectedRows === 0) {
    const currentRecord = await getById(id);
    if (currentRecord?.archived_at) {
      return currentRecord;
    }

    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  const record = await getById(id);
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.archived",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha ${record.clave_catastral} archivada`,
    details: { archived_reason: record.archived_reason }
  });
  return record;
};

export const restoreInmueble = async (id, options = {}) => {
  if (env.useMemoryDb) {
    const record = memoryRecords.find((item) => item.id === Number(id));
    if (!record || !record.archived_at) {
      const error = new Error("Inmueble archivado no encontrado.");
      error.status = 404;
      throw error;
    }

    record.archived_at = null;
    record.archived_reason = "";
    record.updated_at = new Date().toISOString();
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.restored",
      entityType: "inmueble",
      entityId: record.id,
      summary: `Ficha ${record.clave_catastral} restaurada`
    });
    return record;
  }

  const pool = getPool();
  const [result] = await pool.query(
    `
      UPDATE inmuebles_clandestinos
      SET archived_at = NULL, archived_reason = ''
      WHERE id = ? AND archived_at IS NOT NULL
    `,
    [id]
  );

  if (result.affectedRows === 0) {
    const error = new Error("Inmueble archivado no encontrado.");
    error.status = 404;
    throw error;
  }

  const record = await getById(id);
  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.restored",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha ${record.clave_catastral} restaurada`
  });
  return record;
};

export const deleteArchivedInmueble = async (id, options = {}) => {
  if (env.useMemoryDb) {
    const index = memoryRecords.findIndex((item) => item.id === Number(id) && item.archived_at);
    if (index === -1) {
      const error = new Error("Ficha archivada no encontrada.");
      error.status = 404;
      throw error;
    }

    const [record] = memoryRecords.splice(index, 1);
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "inmueble.deleted",
      entityType: "inmueble",
      entityId: record.id,
      summary: `Ficha archivada ${record.clave_catastral} eliminada`,
      details: { archived_reason: record.archived_reason }
    });
    return record;
  }

  const record = await getById(id);
  if (!record || !record.archived_at) {
    const error = new Error("Ficha archivada no encontrada.");
    error.status = 404;
    throw error;
  }

  const pool = getPool();
  const [result] = await pool.query("DELETE FROM inmuebles_clandestinos WHERE id = ? AND archived_at IS NOT NULL", [id]);

  if (result.affectedRows === 0) {
    const error = new Error("Ficha archivada no encontrada.");
    error.status = 404;
    throw error;
  }

  if (record.foto_path) {
    await deleteStoredPhoto(record.foto_path);
  }

  await createAuditLog({
    actorUserId: options.actorUserId ?? null,
    action: "inmueble.deleted",
    entityType: "inmueble",
    entityId: record.id,
    summary: `Ficha archivada ${record.clave_catastral} eliminada`,
    details: { archived_reason: record.archived_reason }
  });

  return record;
};

export const buildAviso = async (id) => {
  const record = await getById(id, { includeArchived: false });

  if (!record) {
    const error = new Error("Inmueble no encontrado.");
    error.status = 404;
    throw error;
  }

  return {
    ...record,
    aviso_html: buildAvisoHtml(record)
  };
};

export const buildAvisoPreview = async (payload) => {
  const data = mapPayload(payload);

  return {
    ...data,
    foto_path: payload.foto_path ?? "",
    aviso_html: buildAvisoHtml(data)
  };
};
