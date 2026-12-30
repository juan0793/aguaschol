import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import mysql from "mysql2/promise";
import { env } from "./env.js";
import { hashPassword } from "../utils/password.js";
import { claveCanonica } from "../utils/claveCanonica.js";

let pool;
let initializationPromise = null;
let retryTimer = null;

const dbStatus = {
  ready: env.useMemoryDb,
  mode: env.useMemoryDb ? "memory" : "mysql",
  lastError: null,
  attempts: 0,
  connectedAt: env.useMemoryDb ? new Date().toISOString() : null
};

const schemaPath = path.resolve(env.dbRoot, "backend", "sql", "schema.sql");
const planosManifestPath = path.resolve(env.dbRoot, "backend", "data", "planos-manifest.json");

const escapeIdentifier = (value) => `\`${String(value).replace(/`/g, "``")}\``;

const connectionConfig = (includeDatabase = true, multipleStatements = false) => ({
  host: env.dbHost,
  port: env.dbPort,
  user: env.dbUser,
  password: env.dbPassword,
  ...(includeDatabase ? { database: env.dbName } : {}),
  multipleStatements
});

// Para el hilo que lee cortes viejos del padrón, que abre su propia conexión.
export const configConexion = () => connectionConfig();

const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const createConfigError = (message) => {
  const error = new Error(message);
  error.status = 503;
  return error;
};

const getMissingDatabaseFields = () => {
  const missing = [];

  if (!env.dbHost) {
    missing.push("DB_HOST o MYSQLHOST o DATABASE_URL");
  }

  if (!env.dbUser) {
    missing.push("DB_USER o MYSQLUSER o DATABASE_URL");
  }

  if (!env.dbName) {
    missing.push("DB_NAME o MYSQLDATABASE o DATABASE_URL");
  }

  return missing;
};

const canConnect = async (includeDatabase = true) => {
  let connection;

  try {
    connection = await mysql.createConnection(connectionConfig(includeDatabase));
    await connection.query("SELECT 1");
    return true;
  } catch {
    return false;
  } finally {
    await connection?.end().catch(() => {});
  }
};

const ensureIndex = async (connection, { tableName, indexName, columns, unique = false }) => {
  const [rows] = await connection.query(
    `
      SELECT 1
      FROM information_schema.statistics
      WHERE table_schema = ?
        AND table_name = ?
        AND index_name = ?
      LIMIT 1
    `,
    [env.dbName, tableName, indexName]
  );

  if (rows.length) {
    return;
  }

  const safeColumns = columns.map((column) => escapeIdentifier(column)).join(", ");
  const uniqueKeyword = unique ? "UNIQUE " : "";

  try {
    await connection.query(
      `CREATE ${uniqueKeyword}INDEX ${escapeIdentifier(indexName)} ON ${escapeIdentifier(tableName)} (${safeColumns})`
    );
  } catch (error) {
    if (error?.code !== "ER_DUP_KEYNAME") {
      throw error;
    }
  }
};

// Agranda una columna VARCHAR que quedó corta; no hace nada si ya mide eso o más.
const ensureVarcharLength = async (connection, { tableName, columnName, length, definition }) => {
  const [rows] = await connection.query(
    "SELECT character_maximum_length AS largo FROM information_schema.columns WHERE table_schema = ? AND table_name = ? AND column_name = ? LIMIT 1",
    [env.dbName, tableName, columnName]
  );
  if (!rows.length || Number(rows[0].largo) >= length) return;
  await connection.query(`ALTER TABLE ${escapeIdentifier(tableName)} MODIFY COLUMN ${escapeIdentifier(columnName)} VARCHAR(${Number(length)}) ${definition}`);
};

const ensureColumn = async (connection, { tableName, columnName, definition }) => {
  const [rows] = await connection.query(
    `
      SELECT 1
      FROM information_schema.columns
      WHERE table_schema = ?
        AND table_name = ?
        AND column_name = ?
      LIMIT 1
    `,
    [env.dbName, tableName, columnName]
  );

  if (rows.length) {
    return;
  }

  try {
    await connection.query(
      `ALTER TABLE ${escapeIdentifier(tableName)} ADD COLUMN ${escapeIdentifier(columnName)} ${definition}`
    );
  } catch (error) {
    if (error?.code !== "ER_DUP_FIELDNAME") {
      throw error;
    }
  }
};

const ensureRoleEnum = async (connection) => {
  await connection.query(
    `
      ALTER TABLE ${escapeIdentifier("app_users")}
      MODIFY COLUMN ${escapeIdentifier("role")} ENUM('admin', 'operator', 'transport', 'validadora_campo', 'gerente', 'comercializacion', 'reclamos') NOT NULL DEFAULT 'operator'
    `
  );
};

const seedPlanosBarrios = async (connection) => {
  let planos = [];

  try {
    planos = JSON.parse(await fs.readFile(planosManifestPath, "utf8"));
  } catch {
    return;
  }

  if (!Array.isArray(planos) || !planos.length) {
    return;
  }

  const rows = planos.map((item) => [
    String(item.codigo_barrio || "").trim(),
    String(item.nombre_barrio || "").trim(),
    String(item.archivo_pdf || "").trim(),
    "pendiente"
  ]).filter(([codigo, nombre, archivo]) => codigo && nombre && archivo);

  if (!rows.length) {
    return;
  }

  await connection.query(
    `
      INSERT INTO planos_barrios (codigo_barrio, nombre_barrio, archivo_pdf, estado)
      VALUES ?
      ON DUPLICATE KEY UPDATE
        nombre_barrio = VALUES(nombre_barrio),
        archivo_pdf = VALUES(archivo_pdf)
    `,
    [rows]
  );
};

const ensurePlanoElementTypeEnum = async (connection) => {
  await connection.query(
    `
      ALTER TABLE ${escapeIdentifier("planos_elementos")}
      MODIFY COLUMN ${escapeIdentifier("tipo_elemento")} ENUM('linea', 'poligono', 'texto', 'codigo', 'punto', 'tapado', 'foto', 'observacion') NOT NULL
    `
  );
};

// El estado VENCIDA se agrego con el ciclo mensual de facturacion; las bases ya
// creadas no lo reciben por schema.sql (CREATE TABLE IF NOT EXISTS).
const ensureEntregaEstadoEnum = async (connection) => {
  await connection.query(
    `
      ALTER TABLE ${escapeIdentifier("entrega_no_entregadas")}
      MODIFY COLUMN ${escapeIdentifier("estado")} ENUM('PENDIENTE', 'REENTREGADA', 'NO_LOCALIZADA', 'CANCELADA', 'VENCIDA') NOT NULL DEFAULT 'PENDIENTE'
    `
  );
};

const findLocalMariaDbBin = async () => {
  try {
    const entries = await fs.readdir(path.resolve(env.dbWorkspaceDir, "mariadb"), {
      withFileTypes: true
    });
    const folder = entries.find((entry) => entry.isDirectory() && entry.name.startsWith("mariadb-"));
    return folder
      ? path.resolve(env.dbWorkspaceDir, "mariadb", folder.name, "bin")
      : null;
  } catch {
    return null;
  }
};

const initializeLocalMariaDb = async (binDir) => {
  await fs.mkdir(env.dbDataDir, { recursive: true });
  await fs.mkdir(env.dbRunDir, { recursive: true });

  const myIniPath = path.resolve(env.dbDataDir, "my.ini");

  try {
    await fs.access(myIniPath);
    return myIniPath;
  } catch {
    // Continue with initialization.
  }

  const installDb = path.resolve(binDir, "mariadb-install-db.exe");

  await new Promise((resolve, reject) => {
    const child = spawn(
      installDb,
      [
        `--datadir=${env.dbDataDir}`,
        `--port=${env.dbPort}`,
        `--password=${env.dbPassword}`,
        "--default-user"
      ],
      {
        cwd: env.dbRoot,
        stdio: "pipe",
        windowsHide: true
      }
    );

    let stderr = "";
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("error", reject);
    child.on("close", (code) => {
      if (code === 0) {
        resolve();
        return;
      }

      reject(new Error(stderr || "No fue posible inicializar MariaDB local."));
    });
  });

  return myIniPath;
};

const startLocalMariaDb = async () => {
  if (await canConnect(false)) {
    return;
  }

  if (!env.dbAutoStart) {
    throw new Error("MySQL no esta disponible y DB_AUTO_START esta deshabilitado.");
  }

  const binDir = await findLocalMariaDbBin();
  if (!binDir) {
    throw new Error(
      "No se encontro MariaDB local en .db/mariadb. Descarga o instala la version portable para activar el guardado persistente."
    );
  }

  const myIniPath = await initializeLocalMariaDb(binDir);
  const mariaDbExe = path.resolve(binDir, "mariadbd.exe");

  const child = spawn(mariaDbExe, [`--defaults-file=${myIniPath}`, "--console"], {
    cwd: env.dbRoot,
    detached: true,
    stdio: "ignore",
    windowsHide: true
  });

  child.unref();

  for (let attempt = 0; attempt < 30; attempt += 1) {
    if (await canConnect(false)) {
      return;
    }

    await delay(1000);
  }

  throw new Error("MariaDB local no logro iniciar en el tiempo esperado.");
};

const closePool = async () => {
  if (!pool) {
    return;
  }

  const currentPool = pool;
  pool = null;
  await currentPool.end().catch(() => {});
};

const ensureSchema = async () => {
  const admin = await mysql.createConnection(connectionConfig(false, true));

  try {
    await admin.query(
      `CREATE DATABASE IF NOT EXISTS ${escapeIdentifier(env.dbName)} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );
    await admin.query(`USE ${escapeIdentifier(env.dbName)}`);

    const schemaSql = await fs.readFile(schemaPath, "utf8");
    await admin.query(schemaSql);
    // Situación legal: se separa del inventario regenerable de pozos.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS pozos_situacion_legal (
          pozo_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
          pozo_codigo VARCHAR(80) NOT NULL DEFAULT '',
          pozo_nombre VARCHAR(180) NOT NULL DEFAULT '',
          uso ENUM('domiciliario', 'comunitario', 'industrial_comercial', 'purificadora', 'agroforestal', 'sanitario', 'turistico', 'otro', 'sin_dato') NOT NULL DEFAULT 'sin_dato',
          tamano_empresa ENUM('micro_pequena', 'mediana_grande', 'no_aplica') NOT NULL DEFAULT 'no_aplica',
          clave_catastral VARCHAR(80) NOT NULL DEFAULT '',
          titular VARCHAR(180) NOT NULL DEFAULT '',
          permiso_tipo ENUM('ninguno', 'permiso_municipal', 'licencia_municipal', 'concesion', 'en_tramite', 'sin_dato') NOT NULL DEFAULT 'sin_dato',
          permiso_numero VARCHAR(120) NOT NULL DEFAULT '',
          permiso_fecha DATE NULL,
          permiso_vence DATE NULL,
          caudal_autorizado_lps DECIMAL(12,3) NULL,
          caudal_lps DECIMAL(12,3) NULL,
          horas_bombeo_dia DECIMAL(5,2) NULL,
          dias_mes DECIMAL(5,2) NULL,
          volumen_declarado_m3 DECIMAL(14,2) NULL,
          anio_declarado SMALLINT UNSIGNED NULL,
          notas TEXT NULL,
          actualizado_por INT UNSIGNED NULL,
          actualizado_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        )
      `
    );
    // El id del pozo sale del orden del shapefile: el código y el nombre guardados permiten
    // detectar un registro que quedó pegado a otro pozo al regenerar el inventario.
    await ensureColumn(admin, { tableName: "cobranza_impresos", columnName: "instantanea", definition: "TEXT NULL" });
    await ensureColumn(admin, { tableName: "pozos_situacion_legal", columnName: "pozo_codigo", definition: "VARCHAR(80) NOT NULL DEFAULT '' AFTER pozo_id" });
    await ensureColumn(admin, { tableName: "pozos_situacion_legal", columnName: "pozo_nombre", definition: "VARCHAR(180) NOT NULL DEFAULT '' AFTER pozo_codigo" });
    await seedPlanosBarrios(admin);
    await ensureRoleEnum(admin);
    await ensureColumn(admin, { tableName: "auth_sessions", columnName: "preview_role", definition: "VARCHAR(32) NULL" });
    await ensureColumn(admin, { tableName: "auth_sessions", columnName: "preview_expires_at", definition: "TIMESTAMP NULL" });
    await ensurePlanoElementTypeEnum(admin);
    // La ficha se quedaba corta al describir la vivienda o anotar varios teléfonos (2026-11-03).
    for (const [columnName, length] of [["actividad", 500], ["telefono", 80], ["identidad", 80], ["codigo_sector", 80]]) {
      await ensureVarcharLength(admin, { tableName: "inmuebles_clandestinos", columnName, length, definition: "NOT NULL DEFAULT ''" });
    }
    await ensureEntregaEstadoEnum(admin);
    await ensureColumn(admin, {
      tableName: "app_users",
      columnName: "full_name",
      definition: "VARCHAR(180) NOT NULL DEFAULT 'Usuario'"
    });
    await ensureColumn(admin, {
      tableName: "app_users",
      columnName: "force_password_change",
      definition: "TINYINT(1) NOT NULL DEFAULT 0"
    });
    // Hasta cuándo vio cada administrador la actividad del equipo (campana).
    await ensureColumn(admin, {
      tableName: "app_users",
      columnName: "team_activity_seen_at",
      definition: "TIMESTAMP NULL DEFAULT NULL"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "archived_at",
      definition: "TIMESTAMP NULL DEFAULT NULL"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "archived_reason",
      definition: "VARCHAR(255) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "estado_padron",
      definition: "VARCHAR(40) NOT NULL DEFAULT 'clandestino'"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "printed_at",
      definition: "TIMESTAMP NULL DEFAULT NULL"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "clave_alcaldia",
      definition: "VARCHAR(40) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "nombre_alcaldia",
      definition: "VARCHAR(180) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "barrio_alcaldia",
      definition: "VARCHAR(180) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "estado_operativo",
      definition: "VARCHAR(40) NOT NULL DEFAULT 'pending'"
    });
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "observaciones_internas",
      definition: "TEXT NULL"
    });
    // Plazo del aviso al abonado (tipo + valor; la fecha límite la calcula utils/avisoPlazo.js).
    for (const [columnName, definition] of [["aviso_plazo_tipo", "VARCHAR(10) NULL"], ["aviso_plazo_valor", "SMALLINT NULL"], ["fecha_limite_aviso", "DATE NULL"], ["aviso_instrucciones", "TEXT NULL"], ["aviso_impreso_at", "TIMESTAMP NULL"]]) {
      await ensureColumn(admin, { tableName: "inmuebles_clandestinos", columnName, definition });
    }
    await ensureColumn(admin, {
      tableName: "audit_logs",
      columnName: "actor_name_snapshot",
      definition: "VARCHAR(180) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "audit_logs",
      columnName: "actor_email_snapshot",
      definition: "VARCHAR(180) NOT NULL DEFAULT ''"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "marker_color",
      definition: "VARCHAR(20) NOT NULL DEFAULT '#1576d1'"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "is_terminal_point",
      definition: "TINYINT(1) NOT NULL DEFAULT 0"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "housing_units",
      definition: "INT UNSIGNED NOT NULL DEFAULT 1"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "diary_date",
      definition: "DATE NULL DEFAULT NULL"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "validation_status",
      definition: "ENUM('pending', 'approved', 'needs_correction', 'corrected') NOT NULL DEFAULT 'pending'"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "validated_by",
      definition: "INT UNSIGNED NULL"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "validated_at",
      definition: "TIMESTAMP NULL DEFAULT NULL"
    });
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "validation_notes",
      definition: "TEXT NULL"
    });
    for (const [tableName, columnName, definition] of [
      ["padron_maestro_snapshot", "r2_active_key", "VARCHAR(500) NULL"],
      ["padron_maestro_snapshot", "r2_active_etag", "VARCHAR(160) NULL"],
      ["padron_maestro_snapshot", "r2_active_verified_at", "DATETIME NULL"],
      ["padron_maestro_snapshot", "r2_history_key", "VARCHAR(500) NULL"],
      ["padron_maestro_snapshot", "r2_history_etag", "VARCHAR(160) NULL"],
      ["padron_maestro_snapshot", "r2_history_verified_at", "DATETIME NULL"],
      ["importacion_padron_lotes", "r2_historico_key", "VARCHAR(500) NULL"],
      ["importacion_padron_lotes", "r2_historico_etag", "VARCHAR(160) NULL"],
      ["importacion_padron_lotes", "r2_historico_verificado_at", "DATETIME NULL"]
    ]) {
      await ensureColumn(admin, { tableName, columnName, definition });
    }
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "correction_notes",
      definition: "TEXT NULL"
    });
    // Referencia del celular para no duplicar puntos capturados sin señal al reenviarlos.
    await ensureColumn(admin, {
      tableName: "map_points",
      columnName: "client_ref",
      definition: "VARCHAR(64) NULL DEFAULT NULL"
    });
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS map_point_validation_logs (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          map_point_id INT UNSIGNED NOT NULL,
          validator_user_id INT UNSIGNED NULL,
          previous_status VARCHAR(40) NOT NULL DEFAULT '',
          next_status VARCHAR(40) NOT NULL DEFAULT '',
          previous_payload_json LONGTEXT NULL,
          next_payload_json LONGTEXT NULL,
          notes TEXT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT fk_map_point_validation_logs_point
            FOREIGN KEY (map_point_id) REFERENCES map_points(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_map_point_validation_logs_validator
            FOREIGN KEY (validator_user_id) REFERENCES app_users(id)
            ON DELETE SET NULL
        )
      `
    );
    // El mapa del equipo se quitó: ya no se guarda GPS. Lo que quede en la base sigue
    // venciendo a los 30 días, como antes; en una base nueva la tabla no existe.
    await admin.query("DELETE FROM tecnico_ubicaciones WHERE created_at < (CURRENT_TIMESTAMP - INTERVAL 30 DAY)").catch(() => {});
    // Web Push: un navegador o teléfono por fila; se borra cuando el servicio responde 404/410.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS push_subscriptions (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          user_id INT UNSIGNED NOT NULL,
          endpoint_hash CHAR(64) NOT NULL,
          endpoint VARCHAR(1000) NOT NULL,
          p256dh VARCHAR(200) NOT NULL,
          auth VARCHAR(80) NOT NULL,
          user_agent VARCHAR(255) NOT NULL DEFAULT '',
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          last_success_at TIMESTAMP NULL DEFAULT NULL,
          UNIQUE KEY uq_push_subscriptions_endpoint (endpoint_hash),
          KEY idx_push_subscriptions_usuario (user_id),
          CONSTRAINT fk_push_subscriptions_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
        )
      `
    );
    // Comentarios por lote: el supervisor (o la oficina) y el técnico conversan sobre un lote.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS entrega_lote_comentarios (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          lote_id INT UNSIGNED NOT NULL,
          autor_user_id INT UNSIGNED NULL,
          autor_nombre VARCHAR(160) NOT NULL DEFAULT '',
          texto VARCHAR(600) NOT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          KEY idx_entrega_lote_comentarios_lote (lote_id, id),
          CONSTRAINT fk_entrega_lote_comentarios_lote FOREIGN KEY (lote_id) REFERENCES entrega_lotes(id) ON DELETE CASCADE,
          CONSTRAINT fk_entrega_lote_comentarios_autor FOREIGN KEY (autor_user_id) REFERENCES app_users(id) ON DELETE SET NULL
        )
      `
    );
    // Cada aviso de la campana que salió de un comentario: al tocarlo se abre el lote.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS entrega_lote_comentario_avisos (
          message_id INT UNSIGNED NOT NULL PRIMARY KEY,
          comentario_id INT UNSIGNED NOT NULL,
          lote_id INT UNSIGNED NOT NULL,
          KEY idx_entrega_lote_comentario_avisos_lote (lote_id),
          CONSTRAINT fk_entrega_lote_comentario_avisos_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
          CONSTRAINT fk_entrega_lote_comentario_avisos_comentario FOREIGN KEY (comentario_id) REFERENCES entrega_lote_comentarios(id) ON DELETE CASCADE
        )
      `
    );
    // Técnicos que completaron sus barrios del ciclo (aviso a administración y Mi día).
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS entrega_completados (
          ciclo_desde DATE NOT NULL,
          responsable_id INT UNSIGNED NOT NULL,
          completado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (ciclo_desde, responsable_id),
          CONSTRAINT fk_entrega_completados_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE CASCADE
        )
      `
    );
    // Total de facturas de un barrio corregido a mano; sin fila, lo calcula el sistema.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS entrega_barrio_facturas (
          barrio_codigo VARCHAR(10) NOT NULL PRIMARY KEY,
          facturas INT UNSIGNED NOT NULL,
          nota VARCHAR(200) NOT NULL DEFAULT '',
          actualizado_por INT UNSIGNED NULL,
          actualizado_por_nombre VARCHAR(160) NOT NULL DEFAULT '',
          updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          CONSTRAINT fk_entrega_barrio_facturas_usuario FOREIGN KEY (actualizado_por) REFERENCES app_users(id) ON DELETE SET NULL
        )
      `
    );
    // Difusión: un mensaje para todos los técnicos; una copia por persona en la campana.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS difusiones (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        autor_user_id INT UNSIGNED NULL,
        body TEXT NOT NULL,
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_difusiones_autor (autor_user_id, created_at),
        CONSTRAINT fk_difusiones_autor FOREIGN KEY (autor_user_id) REFERENCES app_users(id) ON DELETE SET NULL
      )
    `);
    await admin.query(`
      CREATE TABLE IF NOT EXISTS difusion_avisos (
        message_id INT UNSIGNED NOT NULL PRIMARY KEY,
        difusion_id INT UNSIGNED NOT NULL,
        KEY idx_difusion_avisos_difusion (difusion_id),
        CONSTRAINT fk_difusion_avisos_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
        CONSTRAINT fk_difusion_avisos_difusion FOREIGN KEY (difusion_id) REFERENCES difusiones(id) ON DELETE CASCADE
      )
    `);
    // Reclamos de servicio: uno por abonado y problema mientras siga abierto (llave_abierta).
    await admin.query(`
      CREATE TABLE IF NOT EXISTS servicio_reclamos (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        tipo VARCHAR(20) NOT NULL,
        barrio_codigo VARCHAR(10) NOT NULL,
        barrio_nombre VARCHAR(180) NOT NULL DEFAULT '',
        numero_abonado VARCHAR(80) NOT NULL DEFAULT '',
        clave_catastral VARCHAR(30) NOT NULL DEFAULT '',
        abonado_nombre VARCHAR(180) NOT NULL DEFAULT '',
        telefono VARCHAR(40) NOT NULL DEFAULT '',
        detalle TEXT NULL,
        estado ENUM('PENDIENTE', 'EN_ATENCION', 'RESUELTO') NOT NULL DEFAULT 'PENDIENTE',
        llamadas SMALLINT UNSIGNED NOT NULL DEFAULT 1,
        ultima_llamada TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        llave_abierta VARCHAR(110) NULL,
        nota VARCHAR(500) NOT NULL DEFAULT '',
        atendido_en TIMESTAMP NULL DEFAULT NULL,
        resuelto_en TIMESTAMP NULL DEFAULT NULL,
        resuelto_por_nombre VARCHAR(180) NOT NULL DEFAULT '',
        created_by INT UNSIGNED NULL,
        created_by_nombre VARCHAR(180) NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_servicio_reclamos_abierto (llave_abierta),
        KEY idx_servicio_reclamos_estado (estado, created_at),
        KEY idx_servicio_reclamos_barrio (barrio_codigo, tipo, estado),
        KEY idx_servicio_reclamos_fecha (created_at),
        CONSTRAINT fk_servicio_reclamos_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL
      )
    `);
    // Constancias que extiende Comercialización.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS constancias (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        tipo VARCHAR(20) NOT NULL,
        clave_catastral VARCHAR(30) NOT NULL,
        nombre VARCHAR(180) NOT NULL,
        barrio VARCHAR(180) NOT NULL,
        fecha DATE NOT NULL,
        con_cuenta TINYINT(1) NOT NULL DEFAULT 0,
        created_by INT UNSIGNED NULL,
        created_by_nombre VARCHAR(180) NOT NULL DEFAULT '',
        created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        KEY idx_constancias_clave (clave_catastral),
        CONSTRAINT fk_constancias_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL
      )
    `);
    // Sistema > Impresión: una sola fila.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS impresion_ajustes (
        id TINYINT UNSIGNED PRIMARY KEY,
        datos MEDIUMTEXT NOT NULL,
        updated_by INT UNSIGNED NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        CONSTRAINT fk_impresion_ajustes_usuario FOREIGN KEY (updated_by) REFERENCES app_users(id) ON DELETE SET NULL
      )
    `);
    // Consumo de la app en totales por hora, persona y pantalla (user_id 0 = sin sesión) y por consulta;
    // se borra a los 90 días. Sin llave foránea: un usuario eliminado no debe impedir guardar.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS consumo_uso (
        dia DATE NOT NULL,
        hora TINYINT UNSIGNED NOT NULL,
        user_id INT UNSIGNED NOT NULL DEFAULT 0,
        pantalla VARCHAR(20) CHARACTER SET ascii NOT NULL,
        rol VARCHAR(20) CHARACTER SET ascii NOT NULL DEFAULT '',
        peticiones INT UNSIGNED NOT NULL DEFAULT 0,
        ms INT UNSIGNED NOT NULL DEFAULT 0,
        bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (dia, hora, user_id, pantalla)
      )
    `);
    await admin.query(`
      CREATE TABLE IF NOT EXISTS consumo_consultas (
        dia DATE NOT NULL,
        consulta VARCHAR(90) NOT NULL,
        peticiones INT UNSIGNED NOT NULL DEFAULT 0,
        ms INT UNSIGNED NOT NULL DEFAULT 0,
        bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
        max_ms INT UNSIGNED NOT NULL DEFAULT 0,
        PRIMARY KEY (dia, consulta)
      )
    `);
    // Abonados de tercera edad según el SIACH: se reemplazan completos al subir un Excel en Padrón.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS tercera_edad_abonados (
        abonado VARCHAR(10) CHARACTER SET ascii NOT NULL PRIMARY KEY
      )
    `);
    await admin.query(`
      CREATE TABLE IF NOT EXISTS tercera_edad_lista (
        id TINYINT UNSIGNED PRIMARY KEY,
        corte DATE NULL,
        archivo VARCHAR(180) NOT NULL DEFAULT '',
        updated_by INT UNSIGNED NULL,
        updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
        CONSTRAINT fk_tercera_edad_usuario FOREIGN KEY (updated_by) REFERENCES app_users(id) ON DELETE SET NULL
      )
    `);
    // La alerta diaria de reclamos de servicio atrasados: una por persona y día.
    await admin.query(`
      CREATE TABLE IF NOT EXISTS servicio_alertas (
        message_id INT UNSIGNED NOT NULL PRIMARY KEY,
        recipient_user_id INT UNSIGNED NOT NULL,
        jornada DATE NOT NULL,
        UNIQUE KEY uq_servicio_alertas_dia (recipient_user_id, jornada),
        CONSTRAINT fk_servicio_alertas_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
        CONSTRAINT fk_servicio_alertas_usuario FOREIGN KEY (recipient_user_id) REFERENCES app_users(id) ON DELETE CASCADE
      )
    `);
    // Barrio y referencia de Nominatim por celda de ~11 m: se consulta una sola vez.
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS map_point_contexts (
          cell_key VARCHAR(32) NOT NULL PRIMARY KEY,
          zone VARCHAR(255) NOT NULL DEFAULT '',
          reference VARCHAR(255) NOT NULL DEFAULT '',
          display_name VARCHAR(600) NOT NULL DEFAULT '',
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
        )
      `
    );
    await admin.query(
      `
        UPDATE map_points
        SET diary_date = DATE(created_at)
        WHERE diary_date IS NULL
      `
    );
    await admin.query(
      `
        UPDATE audit_logs
        LEFT JOIN app_users ON app_users.id = audit_logs.actor_user_id
        SET
          audit_logs.actor_name_snapshot = CASE
            WHEN audit_logs.actor_name_snapshot = '' THEN COALESCE(app_users.full_name, audit_logs.actor_name_snapshot)
            ELSE audit_logs.actor_name_snapshot
          END,
          audit_logs.actor_email_snapshot = CASE
            WHEN audit_logs.actor_email_snapshot = '' THEN COALESCE(app_users.email, audit_logs.actor_email_snapshot)
            ELSE audit_logs.actor_email_snapshot
          END
      `
    );
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS user_profile_messages (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          sender_user_id INT UNSIGNED NULL,
          recipient_user_id INT UNSIGNED NOT NULL,
          parent_message_id INT UNSIGNED NULL,
          body TEXT NOT NULL,
          titulo VARCHAR(80) NULL,
          detalle VARCHAR(200) NULL,
          read_at TIMESTAMP NULL DEFAULT NULL,
          quitado_at TIMESTAMP NULL DEFAULT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT fk_user_profile_messages_sender
            FOREIGN KEY (sender_user_id) REFERENCES app_users(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_user_profile_messages_recipient
            FOREIGN KEY (recipient_user_id) REFERENCES app_users(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_user_profile_messages_parent
            FOREIGN KEY (parent_message_id) REFERENCES user_profile_messages(id)
            ON DELETE SET NULL
        )
      `
    );
    // Texto corto de la campana y si la persona ya quitó el aviso (el mensaje no se borra).
    await ensureColumn(admin, { tableName: "user_profile_messages", columnName: "titulo", definition: "VARCHAR(80) NULL AFTER body" });
    await ensureColumn(admin, { tableName: "user_profile_messages", columnName: "detalle", definition: "VARCHAR(200) NULL AFTER titulo" });
    await ensureColumn(admin, { tableName: "user_profile_messages", columnName: "quitado_at", definition: "TIMESTAMP NULL DEFAULT NULL AFTER read_at" });
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS user_achievements (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          user_id INT UNSIGNED NOT NULL,
          achievement_code VARCHAR(80) NULL,
          awarded_by INT UNSIGNED NULL,
          title VARCHAR(120) NOT NULL,
          description VARCHAR(255) NOT NULL DEFAULT '',
          icon VARCHAR(40) NOT NULL DEFAULT 'success',
          badge_color VARCHAR(20) NOT NULL DEFAULT '#1576d1',
          awarded_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT fk_user_achievements_user
            FOREIGN KEY (user_id) REFERENCES app_users(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_user_achievements_awarded_by
            FOREIGN KEY (awarded_by) REFERENCES app_users(id)
            ON DELETE SET NULL
        )
      `
    );
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS profile_general_messages (
          id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
          sender_user_id INT UNSIGNED NULL,
          reply_to_message_id INT UNSIGNED NULL,
          channel VARCHAR(40) NOT NULL DEFAULT 'general',
          body TEXT NOT NULL,
          attachment_url VARCHAR(500) NOT NULL DEFAULT '',
          attachment_type VARCHAR(40) NOT NULL DEFAULT '',
          pinned_at TIMESTAMP NULL DEFAULT NULL,
          pinned_by INT UNSIGNED NULL,
          deleted_at TIMESTAMP NULL DEFAULT NULL,
          created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          CONSTRAINT fk_profile_general_messages_sender
            FOREIGN KEY (sender_user_id) REFERENCES app_users(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_profile_general_messages_reply
            FOREIGN KEY (reply_to_message_id) REFERENCES profile_general_messages(id)
            ON DELETE SET NULL,
          CONSTRAINT fk_profile_general_messages_pinned_by
            FOREIGN KEY (pinned_by) REFERENCES app_users(id)
            ON DELETE SET NULL
        )
      `
    );
    await admin.query(
      `
        CREATE TABLE IF NOT EXISTS profile_general_message_reads (
          message_id INT UNSIGNED NOT NULL,
          user_id INT UNSIGNED NOT NULL,
          read_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (message_id, user_id),
          CONSTRAINT fk_profile_general_message_reads_message
            FOREIGN KEY (message_id) REFERENCES profile_general_messages(id)
            ON DELETE CASCADE,
          CONSTRAINT fk_profile_general_message_reads_user
            FOREIGN KEY (user_id) REFERENCES app_users(id)
            ON DELETE CASCADE
        )
      `
    );
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "channel",
      definition: "VARCHAR(40) NOT NULL DEFAULT 'general' AFTER sender_user_id"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "reply_to_message_id",
      definition: "INT UNSIGNED NULL AFTER sender_user_id"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "attachment_url",
      definition: "VARCHAR(500) NOT NULL DEFAULT '' AFTER body"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "attachment_type",
      definition: "VARCHAR(40) NOT NULL DEFAULT '' AFTER attachment_url"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "pinned_at",
      definition: "TIMESTAMP NULL DEFAULT NULL AFTER body"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "pinned_by",
      definition: "INT UNSIGNED NULL AFTER pinned_at"
    });
    await ensureColumn(admin, {
      tableName: "profile_general_messages",
      columnName: "deleted_at",
      definition: "TIMESTAMP NULL DEFAULT NULL AFTER pinned_by"
    });
    await ensureColumn(admin, {
      tableName: "user_achievements",
      columnName: "achievement_code",
      definition: "VARCHAR(80) NULL AFTER user_id"
    });
    // Banco de clandestinos: asignacion de candidatos a tecnicos.
    for (const [columnName, definition] of [
      ["asignado_a", "INT UNSIGNED NULL AFTER procesado_at"],
      ["asignado_por", "INT UNSIGNED NULL AFTER asignado_a"],
      ["asignado_at", "TIMESTAMP NULL DEFAULT NULL AFTER asignado_por"],
      // Copias de la misma clave: apuntan al candidato principal (ver agruparDuplicadosBanco).
      ["duplicado_de", "INT UNSIGNED NULL"],
      ["no_duplicado", "TINYINT(1) NOT NULL DEFAULT 0"]
    ]) {
      await ensureColumn(admin, { tableName: "banco_clandestinos", columnName, definition });
    }
    await ensureIndex(admin, {
      tableName: "banco_clandestinos",
      indexName: "idx_banco_clandestinos_asignado",
      columns: ["asignado_a", "estado"]
    });
    await ensureIndex(admin, {
      tableName: "banco_clandestinos",
      indexName: "idx_banco_clandestinos_duplicado",
      columns: ["duplicado_de"]
    });
    // Ajustes del módulo Clandestinos (p. ej. el Analista de datos de la ficha técnica).
    await admin.query(
      `CREATE TABLE IF NOT EXISTS clandestinos_ajustes (
         clave VARCHAR(80) NOT NULL PRIMARY KEY,
         valor VARCHAR(255) NOT NULL DEFAULT '',
         updated_by INT UNSIGNED NULL,
         updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
       )`
    );
    // Una sola vez (marca "relleno_analista_datos"): las fichas activas sin "Analista de
    // datos" quedan con el configurado (o el de siempre si todavía no se configuró).
    const [[rellenoHecho]] = await admin.query("SELECT COUNT(*) AS n FROM clandestinos_ajustes WHERE clave = 'relleno_analista_datos'");
    if (!Number(rellenoHecho?.n)) {
      await admin.query(
        `UPDATE inmuebles_clandestinos SET analista_datos = COALESCE((SELECT valor FROM clandestinos_ajustes WHERE clave = 'analista_datos' AND valor <> ''), 'Ing. Juan Ordoñez Bonilla')
         WHERE archived_at IS NULL AND analista_datos = ''`
      );
      await admin.query("INSERT INTO clandestinos_ajustes (clave, valor) VALUES ('relleno_analista_datos', NOW())");
    }
    // Fichas que salieron del banco sin "Levantamiento de datos": queda quien la mandó a
    // ficha (o el técnico asignado si la mandó administración). Solo llena las vacías.
    await admin.query(
      `UPDATE inmuebles_clandestinos
         JOIN banco_clandestinos ON banco_clandestinos.inmueble_id = inmuebles_clandestinos.id AND banco_clandestinos.estado = 'enviado'
         LEFT JOIN app_users AS procesador ON procesador.id = banco_clandestinos.procesado_por
         LEFT JOIN app_users AS asignado ON asignado.id = banco_clandestinos.asignado_a
       SET inmuebles_clandestinos.levantamiento_datos = LEFT(COALESCE(
             CASE WHEN procesador.role = 'admin' AND asignado.id IS NOT NULL THEN COALESCE(NULLIF(asignado.full_name, ''), asignado.username) END,
             NULLIF(procesador.full_name, ''), procesador.username), 180)
       WHERE inmuebles_clandestinos.levantamiento_datos = '' AND banco_clandestinos.procesado_por IS NOT NULL`
    );
    // Clandestino = no aparece en Aguas: el viejo dictamen "probable" pasa a clandestino.
    // Solo "probable": "sin determinar" con clave es un dictamen vigente (posible
    // desmembración, el propietario ya tiene cuenta en Aguas). Antes esta migración
    // también lo tomaba y, en cada arranque, lo devolvía a clandestino.
    await admin.query(
      `UPDATE banco_clandestinos SET
         motivo_dictamen = CONCAT('No aparece en Aguas; el lote sí (', aguas_clave, ')'),
         dictamen = 'clandestino'
       WHERE dictamen = 'probable'`
    );
    await ensureIndex(admin, {
      tableName: "auth_sessions",
      indexName: "idx_auth_sessions_user",
      columns: ["user_id"]
    });
    await ensureIndex(admin, {
      tableName: "auth_sessions",
      indexName: "idx_auth_sessions_expires_at",
      columns: ["expires_at"]
    });
    await ensureIndex(admin, {
      tableName: "audit_logs",
      indexName: "idx_audit_logs_created_at",
      columns: ["created_at"]
    });
    await ensureIndex(admin, {
      tableName: "audit_logs",
      indexName: "idx_audit_logs_entity",
      columns: ["entity_type", "entity_id"]
    });
    await ensureIndex(admin, {
      tableName: "user_profile_messages",
      indexName: "idx_user_profile_messages_recipient",
      columns: ["recipient_user_id", "created_at"]
    });
    await ensureIndex(admin, {
      tableName: "user_profile_messages",
      indexName: "idx_user_profile_messages_sender",
      columns: ["sender_user_id", "created_at"]
    });
    await ensureIndex(admin, {
      tableName: "user_profile_messages",
      indexName: "idx_user_profile_messages_parent",
      columns: ["parent_message_id"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_messages",
      indexName: "idx_profile_general_messages_created_at",
      columns: ["created_at"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_messages",
      indexName: "idx_profile_general_messages_channel_created",
      columns: ["channel", "created_at"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_messages",
      indexName: "idx_profile_general_messages_deleted_at",
      columns: ["deleted_at"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_messages",
      indexName: "idx_profile_general_messages_sender",
      columns: ["sender_user_id", "created_at"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_messages",
      indexName: "idx_profile_general_messages_reply",
      columns: ["reply_to_message_id"]
    });
    await ensureIndex(admin, {
      tableName: "profile_general_message_reads",
      indexName: "idx_profile_general_message_reads_user",
      columns: ["user_id", "read_at"]
    });
    await ensureIndex(admin, {
      tableName: "user_achievements",
      indexName: "idx_user_achievements_user",
      columns: ["user_id", "awarded_at"]
    });
    await ensureIndex(admin, {
      tableName: "user_achievements",
      indexName: "idx_user_achievements_user_code",
      columns: ["user_id", "achievement_code"]
    });
    await ensureIndex(admin, {
      tableName: "inmuebles_clandestinos",
      indexName: "idx_inmuebles_barrio_colonia",
      columns: ["barrio_colonia"]
    });
    await ensureIndex(admin, {
      tableName: "inmuebles_clandestinos",
      indexName: "idx_inmuebles_archived_at",
      columns: ["archived_at"]
    });
    await ensureIndex(admin, {
      tableName: "inmuebles_clandestinos",
      indexName: "idx_inmuebles_estado_padron",
      columns: ["estado_padron"]
    });
    const [serviciosFicha] = await admin.query(`SHOW COLUMNS FROM inmuebles_clandestinos
      WHERE Field IN ('conexion_agua','conexion_alcantarillado','recoleccion_desechos')`);
    const pendientesFicha = serviciosFicha.filter(c=>!c.Type.includes("Por verificar"));
    if (pendientesFicha.length) {
      const cambios = pendientesFicha.map(c=>`MODIFY COLUMN ${escapeIdentifier(c.Field)} ENUM('Si','No','Por verificar') NOT NULL DEFAULT 'Por verificar'`);
      await admin.query("ALTER TABLE inmuebles_clandestinos "+cambios.join(", "));
    }
    // Seguimiento único de clandestinos (docs/DISENO_SEGUIMIENTO_CLANDESTINOS.md): la clave
    // canónica de cada ficha. Se calcula de clave_catastral, que no se toca; por eso se
    // puede repetir en cada arranque y solo escribe las filas que no coinciden.
    await ensureColumn(admin, {
      tableName: "inmuebles_clandestinos",
      columnName: "clave_norm",
      definition: "VARCHAR(30) NOT NULL DEFAULT '' AFTER clave_catastral"
    });
    await ensureIndex(admin, {
      tableName: "inmuebles_clandestinos",
      indexName: "idx_inmuebles_clave_norm",
      columns: ["clave_norm"]
    });
    {
      const [fichas] = await admin.query("SELECT id, clave_catastral, clave_norm FROM inmuebles_clandestinos");
      for (const ficha of fichas) {
        const canonica = claveCanonica(ficha.clave_catastral);
        if (canonica !== ficha.clave_norm) await admin.query("UPDATE inmuebles_clandestinos SET clave_norm = ?, updated_at = updated_at WHERE id = ?", [canonica, ficha.id]);
      }
    }
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "idx_map_points_created_at",
      columns: ["created_at"]
    });
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "idx_map_points_creator",
      columns: ["created_by"]
    });
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "idx_map_points_diary_date",
      columns: ["diary_date"]
    });
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "idx_map_points_validation_status",
      columns: ["validation_status"]
    });
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "idx_map_points_validated_by",
      columns: ["validated_by"]
    });
    await ensureIndex(admin, {
      tableName: "map_points",
      indexName: "uq_map_points_client_ref",
      columns: ["client_ref"],
      unique: true
    });
    await ensureIndex(admin, {
      tableName: "map_point_validation_logs",
      indexName: "idx_map_point_validation_logs_point",
      columns: ["map_point_id", "created_at"]
    });
    await ensureIndex(admin, {
      tableName: "map_point_validation_logs",
      indexName: "idx_map_point_validation_logs_validator",
      columns: ["validator_user_id"]
    });
    await ensureIndex(admin, {
      tableName: "transport_routes",
      indexName: "idx_transport_routes_status",
      columns: ["status"]
    });
    await ensureIndex(admin, {
      tableName: "transport_routes",
      indexName: "idx_transport_routes_assigned_user",
      columns: ["assigned_user_id"]
    });
    await ensureIndex(admin, {
      tableName: "transport_route_positions",
      indexName: "idx_transport_route_positions_route",
      columns: ["route_id", "captured_at"]
    });
    await ensureIndex(admin, {
      tableName: "transport_route_positions",
      indexName: "idx_transport_route_positions_user",
      columns: ["created_by"]
    });
  } finally {
    await admin.end();
  }
};

const ensureDefaultAdminUser = async () => {
  const admin = await mysql.createConnection(connectionConfig(true));

  try {
    const [rows] = await admin.query("SELECT id FROM app_users WHERE username = ? LIMIT 1", [env.authUsername]);
    if (rows.length) {
      return;
    }

    if (!env.authPassword) {
      throw createConfigError("AUTH_PASSWORD es obligatoria para crear el usuario administrador inicial.");
    }

    const passwordHash = await hashPassword(env.authPassword);
    await admin.query(
      `
        INSERT INTO app_users (full_name, email, username, role, password_hash, is_active)
        VALUES (?, ?, ?, 'admin', ?, 1)
      `,
      [env.authSeedName, `${env.authUsername}@local.aguaschol`, env.authUsername, passwordHash]
    );
  } finally {
    await admin.end();
  }
};

const initializeDatabase = async () => {
  if (env.useMemoryDb) {
    dbStatus.ready = true;
    dbStatus.lastError = null;
    return "memory";
  }

  const missingFields = getMissingDatabaseFields();
  if (missingFields.length) {
    throw createConfigError(`Configuracion MySQL incompleta: falta ${missingFields.join(", ")}.`);
  }

  if (!(await canConnect(false))) {
    await startLocalMariaDb();
  }

  await closePool();
  await ensureSchema();
  await ensureDefaultAdminUser();

  pool = mysql.createPool({
    ...connectionConfig(true),
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0
  });

  await pool.query("SELECT 1");
  return "mysql";
};

export const ensureDatabaseReady = async () => {
  if (dbStatus.ready && pool) {
    return dbStatus.mode;
  }

  if (initializationPromise) {
    return initializationPromise;
  }

  initializationPromise = (async () => {
    dbStatus.attempts += 1;

    try {
      const mode = await initializeDatabase();
      dbStatus.ready = true;
      dbStatus.mode = mode;
      dbStatus.lastError = null;
      dbStatus.connectedAt = new Date().toISOString();
      return mode;
    } catch (error) {
      dbStatus.ready = false;
      dbStatus.lastError = error.message;
      throw error;
    } finally {
      initializationPromise = null;
    }
  })();

  return initializationPromise;
};

export const getDatabaseStatus = () => ({ ...dbStatus });

export const startDatabaseReconnectLoop = async () => {
  try {
    const mode = await ensureDatabaseReady();
    if (mode === "mysql") {
      const { restoreActivePadronFromDatabase } = await import("../services/foxProImportService.js");
      const restored = await restoreActivePadronFromDatabase();
      console.log(restored.restored
        ? `Padron maestro recuperado desde ${restored.source}: ${restored.meta.total_records} registros.`
        : "No hay lote FoxPro aplicado; se conserva el padron inicial.");
    }
    console.log(`Base de datos disponible en modo ${mode}.`);
    return mode;
  } catch (error) {
    console.error(`Base de datos aun no disponible: ${error.message}`);

    if (env.dbConnectRetries > 0 && dbStatus.attempts >= env.dbConnectRetries) {
      console.error("Se alcanzo el limite de reintentos de conexion a MySQL.");
      return null;
    }

    if (!retryTimer) {
      retryTimer = setTimeout(() => {
        retryTimer = null;
        startDatabaseReconnectLoop().catch(() => {});
      }, env.dbConnectRetryDelayMs);
    }

    return null;
  }
};

export const getPool = () => {
  if (!pool) {
    throw createConfigError("La base de datos aun no esta lista. Intenta de nuevo en unos segundos.");
  }

  return pool;
};
