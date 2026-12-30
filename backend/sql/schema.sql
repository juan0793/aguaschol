CREATE TABLE IF NOT EXISTS app_users (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name VARCHAR(180) NOT NULL,
  email VARCHAR(180) NOT NULL UNIQUE,
  username VARCHAR(120) NOT NULL UNIQUE,
  role ENUM('admin', 'operator', 'transport', 'validadora_campo', 'gerente', 'comercializacion', 'reclamos') NOT NULL DEFAULT 'operator',
  password_hash VARCHAR(255) NOT NULL,
  force_password_change TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS auth_sessions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  token CHAR(64) NOT NULL UNIQUE,
  expires_at TIMESTAMP NOT NULL,
  preview_role VARCHAR(32) NULL,
  preview_expires_at TIMESTAMP NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_auth_sessions_user
    FOREIGN KEY (user_id) REFERENCES app_users(id)
    ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS audit_logs (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  actor_user_id INT UNSIGNED NULL,
  action VARCHAR(80) NOT NULL,
  entity_type VARCHAR(80) NOT NULL,
  entity_id VARCHAR(80) NOT NULL DEFAULT '',
  summary VARCHAR(255) NOT NULL DEFAULT '',
  details_json LONGTEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_audit_logs_actor
    FOREIGN KEY (actor_user_id) REFERENCES app_users(id)
  ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS report_archives (
  report_id VARCHAR(80) PRIMARY KEY,
  title VARCHAR(255) NOT NULL,
  report_type VARCHAR(120) NOT NULL DEFAULT '',
  page_size VARCHAR(80) NOT NULL DEFAULT 'Letter portrait',
  page_margin VARCHAR(40) NOT NULL DEFAULT '10mm',
  body_class_name VARCHAR(255) NOT NULL DEFAULT '',
  body_markup LONGTEXT NOT NULL,
  actor_user_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_report_archives_created_at (created_at),
  CONSTRAINT fk_report_archives_actor
    FOREIGN KEY (actor_user_id) REFERENCES app_users(id)
    ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS importacion_padron_solicitudes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  estado VARCHAR(30) NOT NULL DEFAULT 'PENDIENTE',
  solicitado_por INT UNSIGNED NULL,
  fecha_solicitud TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_inicio DATETIME NULL,
  fecha_finalizacion DATETIME NULL,
  codigo_lote VARCHAR(80) NULL,
  mensaje_error TEXT NULL,
  KEY idx_importacion_solicitudes_estado_fecha (estado, fecha_solicitud),
  CONSTRAINT fk_importacion_solicitudes_usuario FOREIGN KEY (solicitado_por) REFERENCES app_users(id) ON DELETE SET NULL
);


CREATE TABLE IF NOT EXISTS importacion_padron_lotes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo_lote VARCHAR(80) NOT NULL UNIQUE,
  origen VARCHAR(80) NOT NULL DEFAULT 'FOXPRO',
  fecha_extraccion DATETIME NULL,
  fecha_recepcion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  estado VARCHAR(40) NOT NULL DEFAULT 'RECIBIENDO',
  total_bloques INT UNSIGNED NOT NULL DEFAULT 0,
  total_registros INT UNSIGNED NOT NULL DEFAULT 0,
  registros_nuevos INT UNSIGNED NOT NULL DEFAULT 0,
  registros_modificados INT UNSIGNED NOT NULL DEFAULT 0,
  registros_sin_cambios INT UNSIGNED NOT NULL DEFAULT 0,
  registros_conflicto INT UNSIGNED NOT NULL DEFAULT 0,
  registros_error INT UNSIGNED NOT NULL DEFAULT 0,
  registros_aplicados INT UNSIGNED NOT NULL DEFAULT 0,
  registros_descartados INT UNSIGNED NOT NULL DEFAULT 0,
  r2_historico_key VARCHAR(500) NULL,
  r2_historico_etag VARCHAR(160) NULL,
  r2_historico_verificado_at DATETIME NULL,
  usuario_aplicacion INT UNSIGNED NULL,
  fecha_aplicacion DATETIME NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_importacion_lotes_estado_fecha (estado, fecha_recepcion),
  CONSTRAINT fk_importacion_lotes_usuario FOREIGN KEY (usuario_aplicacion) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS importacion_padron_registros (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id BIGINT UNSIGNED NOT NULL,
  numero_fila INT UNSIGNED NOT NULL,
  codigo_abonado VARCHAR(80) NOT NULL DEFAULT '',
  clave_catastral VARCHAR(80) NOT NULL DEFAULT '',
  nombre VARCHAR(255) NOT NULL DEFAULT '',
  colonia VARCHAR(255) NOT NULL DEFAULT '',
  agua_original VARCHAR(40) NOT NULL DEFAULT '', agua_normalizada CHAR(1) NULL,
  alcantarillado_original VARCHAR(40) NOT NULL DEFAULT '', alcantarillado_normalizado CHAR(1) NULL,
  barrido_original VARCHAR(40) NOT NULL DEFAULT '', barrido_normalizado CHAR(1) NULL,
  tren_aseo_original VARCHAR(40) NOT NULL DEFAULT '', tren_aseo_normalizado CHAR(1) NULL,
  bombeo_original VARCHAR(40) NOT NULL DEFAULT '', bombeo_normalizado CHAR(1) NULL,
  valor DECIMAL(16,2) NULL,
  intereses DECIMAL(16,2) NULL,
  saldo_total DECIMAL(16,2) NULL,
  estado VARCHAR(30) NOT NULL DEFAULT 'RECIBIDO',
  diferencias LONGTEXT NULL,
  dato_original LONGTEXT NOT NULL,
  mensaje_error TEXT NULL,
  padron_maestro_id VARCHAR(80) NULL,
  fecha_aplicacion DATETIME NULL,
  usuario_aplicacion INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_importacion_registro_fila (lote_id, numero_fila),
  KEY idx_importacion_registros_abonado (codigo_abonado),
  KEY idx_importacion_registros_clave (clave_catastral),
  KEY idx_importacion_registros_nombre (nombre),
  KEY idx_importacion_registros_colonia (colonia),
  KEY idx_importacion_registros_estado (estado),
  CONSTRAINT fk_importacion_registros_lote FOREIGN KEY (lote_id) REFERENCES importacion_padron_lotes(id) ON DELETE CASCADE,
  CONSTRAINT fk_importacion_registros_usuario FOREIGN KEY (usuario_aplicacion) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS importacion_padron_bloques (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id BIGINT UNSIGNED NOT NULL,
  numero_bloque INT UNSIGNED NOT NULL,
  total_bloques INT UNSIGNED NOT NULL,
  hash_bloque CHAR(64) NOT NULL,
  cantidad_registros INT UNSIGNED NOT NULL,
  fecha_recepcion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_importacion_bloque (lote_id, numero_bloque),
  KEY idx_importacion_bloques_hash (hash_bloque),
  CONSTRAINT fk_importacion_bloques_lote FOREIGN KEY (lote_id) REFERENCES importacion_padron_lotes(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS padron_maestro_snapshot (
  id TINYINT UNSIGNED PRIMARY KEY,
  codigo_lote VARCHAR(120) NOT NULL DEFAULT '',
  total_registros INT UNSIGNED NOT NULL,
  registros_json LONGTEXT NOT NULL,
  r2_active_key VARCHAR(500) NULL,
  r2_active_etag VARCHAR(160) NULL,
  r2_active_verified_at DATETIME NULL,
  r2_history_key VARCHAR(500) NULL,
  r2_history_etag VARCHAR(160) NULL,
  r2_history_verified_at DATETIME NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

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
);

CREATE TABLE IF NOT EXISTS telegram_chat_access (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  chat_id VARCHAR(32) NOT NULL UNIQUE,
  display_name VARCHAR(180) NOT NULL DEFAULT 'Chat de Telegram',
  username VARCHAR(120) NOT NULL DEFAULT '',
  chat_type VARCHAR(30) NOT NULL DEFAULT 'private',
  status ENUM('pending', 'allowed', 'revoked') NOT NULL DEFAULT 'pending',
  allowed_by INT UNSIGNED NULL,
  allowed_at TIMESTAMP NULL DEFAULT NULL,
  last_seen_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_telegram_chat_access_allowed_by
    FOREIGN KEY (allowed_by) REFERENCES app_users(id)
    ON DELETE SET NULL
);

-- Consultas al bot por persona y día. Solo se cuentan; lo buscado no se guarda.
CREATE TABLE IF NOT EXISTS telegram_consultas_dia (
  dia DATE NOT NULL,
  persona_id VARCHAR(32) NOT NULL,
  nombre VARCHAR(180) NOT NULL DEFAULT '',
  total INT UNSIGNED NOT NULL DEFAULT 0,
  ultima_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (dia, persona_id)
);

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
);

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
);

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
);

CREATE TABLE IF NOT EXISTS inmuebles_clandestinos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  clave_catastral VARCHAR(30) NOT NULL UNIQUE,
  -- Clave canónica (utils/claveCanonica.js): con ella se compara el caso entre el banco,
  -- la Alcaldía y las fichas. clave_catastral queda como se escribió.
  clave_norm VARCHAR(30) NOT NULL DEFAULT '',
  abonado VARCHAR(180) NOT NULL DEFAULT '',
  nombre_catastral VARCHAR(180) NOT NULL DEFAULT '',
  inquilino VARCHAR(180) NOT NULL DEFAULT '',
  barrio_colonia VARCHAR(180) NOT NULL DEFAULT '',
  identidad VARCHAR(80) NOT NULL DEFAULT '',
  telefono VARCHAR(80) NOT NULL DEFAULT '',
  accion_inspeccion TEXT NOT NULL,
  situacion_inmueble VARCHAR(80) NOT NULL DEFAULT '',
  tendencia_inmueble VARCHAR(80) NOT NULL DEFAULT '',
  uso_suelo VARCHAR(80) NOT NULL DEFAULT '',
  actividad VARCHAR(500) NOT NULL DEFAULT '',
  codigo_sector VARCHAR(80) NOT NULL DEFAULT '',
  comentarios TEXT NOT NULL,
  estado_padron VARCHAR(40) NOT NULL DEFAULT 'clandestino',
  clave_alcaldia VARCHAR(40) NOT NULL DEFAULT '',
  nombre_alcaldia VARCHAR(180) NOT NULL DEFAULT '',
  barrio_alcaldia VARCHAR(180) NOT NULL DEFAULT '',
  conexion_agua ENUM('Si', 'No', 'Por verificar') NOT NULL DEFAULT 'Por verificar',
  conexion_alcantarillado ENUM('Si', 'No', 'Por verificar') NOT NULL DEFAULT 'Por verificar',
  recoleccion_desechos ENUM('Si', 'No', 'Por verificar') NOT NULL DEFAULT 'Por verificar',
  foto_path VARCHAR(255) NOT NULL DEFAULT '',
  fecha_aviso DATE NULL,
  firmante_aviso VARCHAR(180) NOT NULL DEFAULT '',
  cargo_firmante VARCHAR(180) NOT NULL DEFAULT '',
  levantamiento_datos VARCHAR(180) NOT NULL DEFAULT '',
  analista_datos VARCHAR(180) NOT NULL DEFAULT '',
  aviso_plazo_tipo VARCHAR(10) NULL,
  aviso_plazo_valor SMALLINT NULL,
  fecha_limite_aviso DATE NULL,
  aviso_instrucciones TEXT NULL,
  aviso_impreso_at TIMESTAMP NULL,
  printed_at TIMESTAMP NULL DEFAULT NULL,
  archived_at TIMESTAMP NULL DEFAULT NULL,
  archived_reason VARCHAR(255) NOT NULL DEFAULT '',
  estado_operativo VARCHAR(40) NOT NULL DEFAULT 'pending',
  observaciones_internas TEXT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Candidatos a clandestino levantados en campo (QField u otra fuente). No son fichas:
-- se verifican contra los padrones y solo pasan a inmuebles_clandestinos cuando un tecnico los envia.
CREATE TABLE IF NOT EXISTS banco_clandestinos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  origen VARCHAR(40) NOT NULL DEFAULT 'qfield',
  origen_ref VARCHAR(80) NOT NULL,
  lote_importacion VARCHAR(120) NOT NULL DEFAULT '',
  clave_catastral VARCHAR(30) NOT NULL DEFAULT '',
  clave_origen VARCHAR(20) NOT NULL DEFAULT '',
  comentario_campo TEXT NULL,
  abonado_campo VARCHAR(80) NOT NULL DEFAULT '',
  barrio_colonia VARCHAR(180) NOT NULL DEFAULT '',
  agua TINYINT(1) NOT NULL DEFAULT 0,
  alcantarillado TINYINT(1) NOT NULL DEFAULT 0,
  desechos TINYINT(1) NOT NULL DEFAULT 0,
  lote_baldio TINYINT(1) NOT NULL DEFAULT 0,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  dictamen VARCHAR(30) NOT NULL DEFAULT 'sin_determinar',
  motivo_dictamen VARCHAR(255) NOT NULL DEFAULT '',
  aguas_clave VARCHAR(40) NOT NULL DEFAULT '',
  aguas_abonado VARCHAR(80) NOT NULL DEFAULT '',
  aguas_inquilino VARCHAR(180) NOT NULL DEFAULT '',
  alcaldia_clave VARCHAR(40) NOT NULL DEFAULT '',
  alcaldia_propietario VARCHAR(180) NOT NULL DEFAULT '',
  alcaldia_caserio VARCHAR(180) NOT NULL DEFAULT '',
  alcaldia_direccion VARCHAR(255) NOT NULL DEFAULT '',
  verificado_at TIMESTAMP NULL DEFAULT NULL,
  nota_revision VARCHAR(255) NOT NULL DEFAULT '',
  estado VARCHAR(20) NOT NULL DEFAULT 'pendiente',
  inmueble_id INT UNSIGNED NULL,
  motivo_descarte VARCHAR(255) NOT NULL DEFAULT '',
  procesado_por INT UNSIGNED NULL,
  procesado_at TIMESTAMP NULL DEFAULT NULL,
  asignado_a INT UNSIGNED NULL,
  asignado_por INT UNSIGNED NULL,
  asignado_at TIMESTAMP NULL DEFAULT NULL,
  duplicado_de INT UNSIGNED NULL,
  no_duplicado TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_banco_clandestinos_origen (origen, origen_ref),
  KEY idx_banco_clandestinos_asignado (asignado_a, estado),
  KEY idx_banco_clandestinos_estado (estado, dictamen),
  KEY idx_banco_clandestinos_clave (clave_catastral),
  CONSTRAINT fk_banco_clandestinos_inmueble FOREIGN KEY (inmueble_id) REFERENCES inmuebles_clandestinos(id) ON DELETE SET NULL,
  CONSTRAINT fk_banco_clandestinos_procesador FOREIGN KEY (procesado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Avisos que recibe un tecnico cuando le asignan candidatos del banco: la campana
-- los reconoce por aqui y abre el Banco en "Mis asignaciones".
CREATE TABLE IF NOT EXISTS banco_asignacion_avisos (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  recipient_user_id INT UNSIGNED NOT NULL,
  total INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_banco_asignacion_avisos_recipient (recipient_user_id)
);

CREATE TABLE IF NOT EXISTS barrio_codigo_catalogo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(10) NOT NULL UNIQUE,
  barrio VARCHAR(180) NOT NULL,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

INSERT INTO barrio_codigo_catalogo (codigo, barrio, activo) VALUES
  ('01', 'Barrio Suyapa', 1),
  ('02', 'Lotificacion Carranza', 1),
  ('03', 'Barrio Nueva Esperanza', 1),
  ('04', 'Brisas del Sur', 1),
  ('05', 'Barrio Campo Sol', 1),
  ('06', 'Barrio La Ceiba', 1),
  ('07', 'Barrio Campo Luna', 1),
  ('08', 'Barrio Piedras Azules', 1),
  ('09', 'Barrio Santa Lucia', 1),
  ('10', 'Barrio San Juan Bosco', 1),
  ('11', 'Barrio Los Graneros', 1),
  ('12', 'Barrio El Hospital', 1),
  ('13', 'Barrio Corbeta', 1),
  ('14', 'Barrio El Centro', 1),
  ('15', 'Barrio La Cruz', 1),
  ('16', 'Barrio Los Mangos', 1),
  ('17', 'Barrio Morazan', 1),
  ('18', 'Barrio Los Fuertes', 1),
  ('19', 'Aterrizaje', 1),
  ('20', 'Barrio Alegria', 1),
  ('21', 'Barrio El Cortijo', 1),
  ('22', 'Barrio Cabanas', 1),
  ('23', 'Barrio El Estadio', 1),
  ('24', 'La Libertad', 1),
  ('25', 'Barrio Guadalupe', 1),
  ('26', 'Barrio Tamarindo', 1),
  ('27', 'Barrio La Esperanza', 1),
  ('28', 'Barrio El Porvenir', 1),
  ('29', 'Barrio Valle', 1),
  ('30', 'Las Colinas', 1),
  ('31', 'Barrio El Brasil', 1),
  ('33', 'Colonia 9 de Enero', 1),
  ('34', 'Barrio Gracias a Dios', 1),
  ('35', 'Barrio San Pedro Sur', 1),
  ('36', 'Las Acacias', 1),
  ('37', 'Colonia Santa Marta', 1),
  ('38', 'Barrio El Recreo', 1),
  ('39', 'Buenos Aires', 1),
  ('40', 'Las Vegas', 1),
  ('42', 'Barrio El Estruendo', 1),
  ('43', 'La Venecia', 1),
  ('44', 'Colonia Monsenor Marcelo Gerin', 1),
  ('45', 'Barrio Sagrado Corazon', 1),
  ('46', 'Barrio La Providencia', 1),
  ('47', 'Colonia Iberia', 1),
  ('48', 'Colonia Victor Argenal', 1),
  ('49', 'Colonia 15 de Septiembre', 1),
  ('50', 'Las Arenas', 1),
  ('51', 'Barrio El Progreso', 1),
  ('54', 'Barrio San Fco del Palomar', 1),
  ('55', 'Colonia Miramonte', 1),
  ('56', 'Julio Midence', 1),
  ('59', 'Colonia Maria Milagrosa', 1),
  ('62', 'Barrio Los Llanos', 1),
  ('64', 'Colonia Isidro Pineda', 1),
  ('70', 'Colonia El Eden', 1),
  ('81', 'Barrio San Luis', 1),
  ('90', 'Barrio Nueva Jerusalen', 1),
  ('91', 'Villas del Cortijo', 1),
  ('96', 'Cumbre Chorotega', 1),
  ('100', 'Stybis', 1),
  ('114', 'Lotificacion Beel', 1),
  ('115', 'Barrio San Pedro del Norte', 1),
  ('117', 'Colonia Luis Alonso Narvaez', 1),
  ('125', 'Colonia Rotaria', 1),
  ('136', 'Colonia Cristo de Esquipulas', 1),
  ('141', 'Nueva Bella Vista', 1)
ON DUPLICATE KEY UPDATE
  barrio = VALUES(barrio),
  activo = VALUES(activo);

CREATE TABLE IF NOT EXISTS planos_barrios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo_barrio VARCHAR(20) NOT NULL UNIQUE,
  nombre_barrio VARCHAR(180) NOT NULL,
  archivo_pdf VARCHAR(500) NOT NULL DEFAULT '',
  estado ENUM('pendiente', 'asignado', 'en_edicion', 'borrador', 'enviado_revision', 'devuelto', 'aprobado', 'publicado') NOT NULL DEFAULT 'pendiente',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_planos_barrios_estado (estado),
  KEY idx_planos_barrios_nombre (nombre_barrio)
);

CREATE TABLE IF NOT EXISTS reportes_tecnicos (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  estado VARCHAR(40) NOT NULL DEFAULT 'new',
  inmueble_id INT UNSIGNED NULL,
  clave_consultada VARCHAR(80) NOT NULL DEFAULT '',
  abonado_consultado VARCHAR(80) NOT NULL DEFAULT '',
  inmueble_sin_registro TINYINT(1) NOT NULL DEFAULT 0,
  nombre_reportado VARCHAR(180) NOT NULL DEFAULT '',
  barrio_colonia VARCHAR(180) NOT NULL DEFAULT '',
  direccion TEXT NOT NULL,
  hallazgo TEXT NOT NULL,
  servicios_json LONGTEXT NULL,
  latitude DECIMAL(10,7) NULL,
  longitude DECIMAL(10,7) NULL,
  accuracy_meters DECIMAL(8,2) NULL,
  observaciones_internas TEXT NOT NULL,
  motivo_estado VARCHAR(255) NOT NULL DEFAULT '',
  creado_por INT UNSIGNED NULL,
  revisado_por INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reportes_tecnicos_estado_fecha (estado, created_at),
  KEY idx_reportes_tecnicos_clave (clave_consultada),
  KEY idx_reportes_tecnicos_inmueble (inmueble_id),
  CONSTRAINT fk_reportes_tecnicos_inmueble FOREIGN KEY (inmueble_id) REFERENCES inmuebles_clandestinos(id) ON DELETE SET NULL,
  CONSTRAINT fk_reportes_tecnicos_creador FOREIGN KEY (creado_por) REFERENCES app_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_reportes_tecnicos_revisor FOREIGN KEY (revisado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS reporte_evidencias (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporte_id BIGINT UNSIGNED NOT NULL,
  tipo VARCHAR(40) NOT NULL DEFAULT 'photo',
  archivo_path VARCHAR(500) NOT NULL,
  nombre_original VARCHAR(255) NOT NULL DEFAULT '',
  descripcion VARCHAR(255) NOT NULL DEFAULT '',
  creado_por INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_reporte_evidencias_reporte (reporte_id, created_at),
  CONSTRAINT fk_reporte_evidencias_reporte FOREIGN KEY (reporte_id) REFERENCES reportes_tecnicos(id) ON DELETE CASCADE,
  CONSTRAINT fk_reporte_evidencias_creador FOREIGN KEY (creado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS historial_estados (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  entidad_tipo VARCHAR(40) NOT NULL,
  entidad_id BIGINT UNSIGNED NOT NULL,
  estado_anterior VARCHAR(40) NOT NULL DEFAULT '',
  estado_nuevo VARCHAR(40) NOT NULL,
  motivo VARCHAR(255) NOT NULL DEFAULT '',
  usuario_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_historial_estados_entidad (entidad_tipo, entidad_id, created_at),
  CONSTRAINT fk_historial_estados_usuario FOREIGN KEY (usuario_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS vinculos_reportes (
  id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  reporte_id BIGINT UNSIGNED NOT NULL,
  inmueble_id INT UNSIGNED NOT NULL,
  tipo VARCHAR(40) NOT NULL DEFAULT 'linked',
  creado_por INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_vinculos_reportes (reporte_id, inmueble_id),
  CONSTRAINT fk_vinculos_reportes_reporte FOREIGN KEY (reporte_id) REFERENCES reportes_tecnicos(id) ON DELETE CASCADE,
  CONSTRAINT fk_vinculos_reportes_inmueble FOREIGN KEY (inmueble_id) REFERENCES inmuebles_clandestinos(id) ON DELETE CASCADE,
  CONSTRAINT fk_vinculos_reportes_creador FOREIGN KEY (creado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS planos_asignaciones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  barrio_id INT UNSIGNED NOT NULL,
  tecnico_id INT UNSIGNED NOT NULL,
  asignado_por INT UNSIGNED NULL,
  estado ENUM('pendiente', 'asignado', 'en_edicion', 'borrador', 'enviado_revision', 'devuelto', 'aprobado', 'publicado') NOT NULL DEFAULT 'asignado',
  fecha_asignacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_limite DATE NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_planos_asignaciones_barrio
    FOREIGN KEY (barrio_id) REFERENCES planos_barrios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_asignaciones_tecnico
    FOREIGN KEY (tecnico_id) REFERENCES app_users(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_asignaciones_asignador
    FOREIGN KEY (asignado_por) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_planos_asignaciones_barrio (barrio_id),
  KEY idx_planos_asignaciones_tecnico (tecnico_id),
  KEY idx_planos_asignaciones_estado (estado)
);

CREATE TABLE IF NOT EXISTS planos_versiones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  barrio_id INT UNSIGNED NOT NULL,
  numero_version INT UNSIGNED NOT NULL DEFAULT 1,
  estado ENUM('borrador', 'enviado_revision', 'devuelto', 'aprobado', 'publicado') NOT NULL DEFAULT 'borrador',
  creado_por INT UNSIGNED NULL,
  aprobado_por INT UNSIGNED NULL,
  observacion_revision TEXT NULL,
  fecha_envio_revision TIMESTAMP NULL DEFAULT NULL,
  fecha_aprobacion TIMESTAMP NULL DEFAULT NULL,
  archivo_pdf_final VARCHAR(500) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_planos_versiones_barrio
    FOREIGN KEY (barrio_id) REFERENCES planos_barrios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_versiones_creador
    FOREIGN KEY (creado_por) REFERENCES app_users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_planos_versiones_aprobador
    FOREIGN KEY (aprobado_por) REFERENCES app_users(id)
    ON DELETE SET NULL,
  UNIQUE KEY uq_planos_versiones_barrio_numero (barrio_id, numero_version),
  KEY idx_planos_versiones_estado (estado),
  KEY idx_planos_versiones_barrio (barrio_id)
);

CREATE TABLE IF NOT EXISTS planos_elementos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  barrio_id INT UNSIGNED NOT NULL,
  version_id INT UNSIGNED NOT NULL,
  tecnico_id INT UNSIGNED NULL,
  tipo_elemento ENUM('linea', 'poligono', 'texto', 'codigo', 'punto', 'tapado', 'foto', 'observacion') NOT NULL,
  data_json LONGTEXT NOT NULL,
  estado ENUM('pendiente', 'asignado', 'en_edicion', 'borrador', 'enviado_revision', 'devuelto', 'aprobado', 'publicado') NOT NULL DEFAULT 'borrador',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_planos_elementos_barrio
    FOREIGN KEY (barrio_id) REFERENCES planos_barrios(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_elementos_version
    FOREIGN KEY (version_id) REFERENCES planos_versiones(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_elementos_tecnico
    FOREIGN KEY (tecnico_id) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_planos_elementos_barrio (barrio_id),
  KEY idx_planos_elementos_version (version_id),
  KEY idx_planos_elementos_tipo (tipo_elemento)
);

CREATE TABLE IF NOT EXISTS planos_observaciones_revision (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  version_id INT UNSIGNED NOT NULL,
  supervisor_id INT UNSIGNED NULL,
  observacion TEXT NOT NULL,
  estado ENUM('pendiente_revision', 'aprobado', 'devuelto', 'publicado') NOT NULL DEFAULT 'pendiente_revision',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_planos_observaciones_version
    FOREIGN KEY (version_id) REFERENCES planos_versiones(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_planos_observaciones_supervisor
    FOREIGN KEY (supervisor_id) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_planos_observaciones_version (version_id)
);

CREATE TABLE IF NOT EXISTS map_points (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  point_type VARCHAR(60) NOT NULL DEFAULT 'caja_registro',
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  accuracy_meters DECIMAL(8,2) NULL DEFAULT NULL,
  description TEXT NOT NULL,
  reference_note VARCHAR(255) NOT NULL DEFAULT '',
  marker_color VARCHAR(20) NOT NULL DEFAULT '#1576d1',
  is_terminal_point TINYINT(1) NOT NULL DEFAULT 0,
  housing_units INT UNSIGNED NOT NULL DEFAULT 1,
  diary_date DATE NULL DEFAULT NULL,
  validation_status ENUM('pending', 'approved', 'needs_correction', 'corrected') NOT NULL DEFAULT 'pending',
  validated_by INT UNSIGNED NULL,
  validated_at TIMESTAMP NULL DEFAULT NULL,
  validation_notes TEXT NULL,
  correction_notes TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_map_points_creator
    FOREIGN KEY (created_by) REFERENCES app_users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_map_points_validator
    FOREIGN KEY (validated_by) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_map_points_created_at (created_at),
  KEY idx_map_points_diary_date (diary_date),
  KEY idx_map_points_creator (created_by),
  KEY idx_map_points_validation_status (validation_status),
  KEY idx_map_points_validated_by (validated_by)
);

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
    ON DELETE SET NULL,
  KEY idx_map_point_validation_logs_point (map_point_id, created_at),
  KEY idx_map_point_validation_logs_validator (validator_user_id)
);

CREATE TABLE IF NOT EXISTS map_point_contexts (
  cell_key VARCHAR(32) NOT NULL PRIMARY KEY,
  zone VARCHAR(255) NOT NULL DEFAULT '',
  reference VARCHAR(255) NOT NULL DEFAULT '',
  display_name VARCHAR(600) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS transport_routes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(180) NOT NULL,
  description TEXT NOT NULL,
  status ENUM('draft', 'active', 'completed') NOT NULL DEFAULT 'draft',
  assigned_user_id INT UNSIGNED NULL,
  route_path_json LONGTEXT NOT NULL,
  allowed_deviation_meters DECIMAL(8,2) NOT NULL DEFAULT 35.00,
  started_at TIMESTAMP NULL DEFAULT NULL,
  completed_at TIMESTAMP NULL DEFAULT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_transport_routes_assigned_user
    FOREIGN KEY (assigned_user_id) REFERENCES app_users(id)
    ON DELETE SET NULL,
  CONSTRAINT fk_transport_routes_created_by
    FOREIGN KEY (created_by) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_transport_routes_status (status),
  KEY idx_transport_routes_assigned_user (assigned_user_id)
);

CREATE TABLE IF NOT EXISTS transport_route_positions (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  route_id INT UNSIGNED NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  accuracy_meters DECIMAL(8,2) NULL DEFAULT NULL,
  deviation_meters DECIMAL(8,2) NULL DEFAULT NULL,
  is_on_route TINYINT(1) NOT NULL DEFAULT 1,
  captured_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  created_by INT UNSIGNED NULL,
  CONSTRAINT fk_transport_route_positions_route
    FOREIGN KEY (route_id) REFERENCES transport_routes(id)
    ON DELETE CASCADE,
  CONSTRAINT fk_transport_route_positions_user
    FOREIGN KEY (created_by) REFERENCES app_users(id)
    ON DELETE SET NULL,
  KEY idx_transport_route_positions_route (route_id, captured_at),
  KEY idx_transport_route_positions_user (created_by)
);

INSERT INTO inmuebles_clandestinos (
  clave_catastral,
  abonado,
  nombre_catastral,
  inquilino,
  barrio_colonia,
  identidad,
  telefono,
  accion_inspeccion,
  situacion_inmueble,
  tendencia_inmueble,
  uso_suelo,
  actividad,
  codigo_sector,
  comentarios,
  conexion_agua,
  conexion_alcantarillado,
  recoleccion_desechos,
  fecha_aviso,
  firmante_aviso,
  cargo_firmante,
  levantamiento_datos,
  analista_datos
) VALUES (
  '10-22-23',
  '',
  '10-22-23',
  '',
  'Barrio San Juan Bosco',
  '',
  '',
  'Inspeccion realizada por Oscar Ivan Alvarez, tiene activos los tres servicios y se visualiza la conexion de agua potable y alcantarillado sanitario.',
  'Habitado',
  '',
  'Residencial',
  'Vivienda',
  '',
  'Clandestino',
  'Si',
  'Si',
  'Si',
  '2026-03-17',
  'Maria Eugenia Berrios',
  'Jefe de Facturacion',
  'LUIS FERNANDO HERRERA SOLIZ',
  'Ing. Juan Ordoñez Bonilla'
)
ON DUPLICATE KEY UPDATE
  barrio_colonia = VALUES(barrio_colonia),
  accion_inspeccion = VALUES(accion_inspeccion),
  comentarios = VALUES(comentarios),
  analista_datos = VALUES(analista_datos);

CREATE TABLE IF NOT EXISTS inspecciones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  numero_inspeccion VARCHAR(40) NOT NULL UNIQUE,
  clave_catastral VARCHAR(30) NOT NULL DEFAULT '',
  inspeccion_general TINYINT(1) NOT NULL DEFAULT 0,
  abonado_numero VARCHAR(80) NOT NULL DEFAULT '',
  abonado_nombre_snapshot VARCHAR(180) NOT NULL DEFAULT '',
  barrio_snapshot VARCHAR(180) NOT NULL DEFAULT '',
  direccion_snapshot VARCHAR(255) NOT NULL DEFAULT '',
  motivo VARCHAR(180) NOT NULL DEFAULT '',
  trabajo_solicitado TEXT NOT NULL,
  informacion_encontrada TEXT NULL,
  observaciones TEXT NULL,
  estado ENUM('ASIGNADA', 'EN_PROCESO', 'SEGUIMIENTO', 'FINALIZADA') NOT NULL DEFAULT 'ASIGNADA',
  requiere_seguimiento TINYINT(1) NOT NULL DEFAULT 0,
  seguimiento_detalle TEXT NULL,
  seguimiento_fecha_sugerida DATE NULL,
  tecnico_responsable_id INT UNSIGNED NULL,
  creada_por_usuario_id INT UNSIGNED NULL,
  finalizada_por_usuario_id INT UNSIGNED NULL,
  fecha_asignacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  fecha_inicio TIMESTAMP NULL DEFAULT NULL,
  fecha_finalizacion TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_inspecciones_numero (numero_inspeccion),
  KEY idx_inspecciones_clave (clave_catastral),
  KEY idx_inspecciones_estado (estado),
  KEY idx_inspecciones_responsable (tecnico_responsable_id),
  KEY idx_inspecciones_fecha_asignacion (fecha_asignacion),
  KEY idx_inspecciones_fecha_finalizacion (fecha_finalizacion),
  KEY idx_inspecciones_estado_fecha (estado, fecha_asignacion),
  CONSTRAINT fk_inspecciones_responsable FOREIGN KEY (tecnico_responsable_id) REFERENCES app_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_inspecciones_creador FOREIGN KEY (creada_por_usuario_id) REFERENCES app_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_inspecciones_finalizador FOREIGN KEY (finalizada_por_usuario_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS inspeccion_tecnicos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inspeccion_id INT UNSIGNED NOT NULL,
  tecnico_id INT UNSIGNED NOT NULL,
  rol ENUM('RESPONSABLE', 'APOYO') NOT NULL,
  agregado_por_usuario_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  removed_at TIMESTAMP NULL DEFAULT NULL,
  KEY idx_inspeccion_tecnicos_inspeccion (inspeccion_id, tecnico_id),
  KEY idx_inspeccion_tecnicos_tecnico (tecnico_id),
  CONSTRAINT fk_inspeccion_tecnicos_inspeccion FOREIGN KEY (inspeccion_id) REFERENCES inspecciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_inspeccion_tecnicos_tecnico FOREIGN KEY (tecnico_id) REFERENCES app_users(id) ON DELETE CASCADE,
  CONSTRAINT fk_inspeccion_tecnicos_agregado_por FOREIGN KEY (agregado_por_usuario_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS inspeccion_gps (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inspeccion_id INT UNSIGNED NOT NULL,
  usuario_id INT UNSIGNED NOT NULL,
  latitude DECIMAL(10,7) NOT NULL,
  longitude DECIMAL(10,7) NOT NULL,
  accuracy_meters DECIMAL(8,2) NULL,
  tipo_punto VARCHAR(60) NOT NULL DEFAULT 'observado',
  descripcion VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_inspeccion_gps_inspeccion (inspeccion_id, created_at),
  KEY idx_inspeccion_gps_usuario (usuario_id),
  CONSTRAINT fk_inspeccion_gps_inspeccion FOREIGN KEY (inspeccion_id) REFERENCES inspecciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_inspeccion_gps_usuario FOREIGN KEY (usuario_id) REFERENCES app_users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS inspeccion_impresiones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  inspeccion_id INT UNSIGNED NOT NULL,
  tipo_documento ENUM('ORDEN', 'REPORTE') NOT NULL,
  accion ENUM('PDF_GENERADO', 'IMPRESO', 'REIMPRESO') NOT NULL,
  usuario_id INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_inspeccion_impresiones_inspeccion (inspeccion_id, created_at),
  KEY idx_inspeccion_impresiones_tipo (inspeccion_id, tipo_documento, accion),
  CONSTRAINT fk_inspeccion_impresiones_inspeccion FOREIGN KEY (inspeccion_id) REFERENCES inspecciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_inspeccion_impresiones_usuario FOREIGN KEY (usuario_id) REFERENCES app_users(id) ON DELETE SET NULL
);

-- ============================================================
-- Modulo Control de Entregas (facturas y notas de cobro)
-- ============================================================

CREATE TABLE IF NOT EXISTS personal_campo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  nombre_completo VARCHAR(180) NOT NULL,
  tipo_personal ENUM('TECNICO', 'COBRADOR', 'ENTREGA_FACTURAS', 'OTRO') NOT NULL DEFAULT 'OTRO',
  user_id INT UNSIGNED NULL,
  telefono VARCHAR(40) NOT NULL DEFAULT '',
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_personal_campo_activo (activo),
  KEY idx_personal_campo_tipo (tipo_personal),
  KEY idx_personal_campo_user (user_id),
  CONSTRAINT fk_personal_campo_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS entrega_motivos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  codigo VARCHAR(40) NOT NULL UNIQUE,
  etiqueta VARCHAR(120) NOT NULL,
  requiere_observacion TINYINT(1) NOT NULL DEFAULT 0,
  orden INT UNSIGNED NOT NULL DEFAULT 0,
  activo TINYINT(1) NOT NULL DEFAULT 1,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entrega_motivos_activo (activo, orden)
);

INSERT INTO entrega_motivos (codigo, etiqueta, requiere_observacion, orden, activo) VALUES
  ('CASA_CERRADA', 'Casa cerrada', 0, 1, 1),
  ('DIRECCION_NO_ENCONTRADA', 'Direccion no encontrada', 0, 2, 1),
  ('PREDIO_DESHABITADO', 'Predio deshabitado', 0, 3, 1),
  ('ABONADO_NO_LOCALIZADO', 'Abonado no localizado', 0, 4, 1),
  ('DATOS_INCONSISTENTES', 'Datos inconsistentes', 0, 5, 1),
  ('RECHAZO_RECEPCION', 'Rechazo de recepcion', 0, 6, 1),
  ('SOLAR_BALDIO', 'Solar baldío', 0, 7, 1),
  ('OTRO', 'Otro', 1, 8, 1)
ON DUPLICATE KEY UPDATE etiqueta = VALUES(etiqueta), orden = VALUES(orden);

CREATE TABLE IF NOT EXISTS entrega_lotes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha DATE NOT NULL,
  responsable_id INT UNSIGNED NOT NULL,
  barrio_codigo VARCHAR(10) NOT NULL DEFAULT '',
  barrio_nombre VARCHAR(180) NOT NULL DEFAULT '',
  tipo_documento ENUM('FACTURA', 'NOTA_COBRO') NOT NULL,
  total_asignadas INT UNSIGNED NOT NULL DEFAULT 0,
  total_sobrantes INT UNSIGNED NOT NULL DEFAULT 0,
  estado ENUM('ABIERTO', 'CERRADO', 'REVISADO') NOT NULL DEFAULT 'ABIERTO',
  observacion_inicial TEXT NULL,
  observacion_responsable TEXT NULL,
  created_by INT UNSIGNED NULL,
  closed_by INT UNSIGNED NULL,
  closed_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entrega_lotes_fecha (fecha),
  KEY idx_entrega_lotes_responsable_fecha (responsable_id, fecha),
  KEY idx_entrega_lotes_estado (estado),
  KEY idx_entrega_lotes_tipo_fecha (tipo_documento, fecha),
  KEY idx_entrega_lotes_barrio (barrio_codigo),
  CONSTRAINT fk_entrega_lotes_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE RESTRICT,
  CONSTRAINT fk_entrega_lotes_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_lotes_cierre FOREIGN KEY (closed_by) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS entrega_no_entregadas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id INT UNSIGNED NOT NULL,
  numero_abonado VARCHAR(80) NOT NULL DEFAULT '',
  clave_catastral VARCHAR(30) NOT NULL DEFAULT '',
  abonado_nombre VARCHAR(180) NOT NULL DEFAULT '',
  motivo VARCHAR(40) NOT NULL,
  observacion TEXT NULL,
  estado ENUM('PENDIENTE', 'REENTREGADA', 'NO_LOCALIZADA', 'CANCELADA', 'VENCIDA') NOT NULL DEFAULT 'PENDIENTE',
  fecha_ultimo_intento DATE NULL DEFAULT NULL,
  fecha_entrega_final DATE NULL DEFAULT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entrega_no_entregadas_lote (lote_id),
  KEY idx_entrega_no_entregadas_abonado (numero_abonado),
  KEY idx_entrega_no_entregadas_clave (clave_catastral),
  KEY idx_entrega_no_entregadas_motivo (motivo),
  KEY idx_entrega_no_entregadas_estado (estado),
  CONSTRAINT fk_entrega_no_entregadas_lote FOREIGN KEY (lote_id) REFERENCES entrega_lotes(id) ON DELETE CASCADE,
  CONSTRAINT fk_entrega_no_entregadas_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS entrega_intentos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  no_entregada_id INT UNSIGNED NOT NULL,
  fecha DATE NOT NULL,
  responsable_id INT UNSIGNED NULL,
  resultado ENUM('SIN_RESPUESTA', 'CASA_CERRADA', 'NO_LOCALIZADO', 'ENTREGADO', 'OTRO') NOT NULL,
  observacion TEXT NULL,
  created_by INT UNSIGNED NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_entrega_intentos_documento (no_entregada_id, fecha),
  KEY idx_entrega_intentos_responsable (responsable_id),
  CONSTRAINT fk_entrega_intentos_documento FOREIGN KEY (no_entregada_id) REFERENCES entrega_no_entregadas(id) ON DELETE CASCADE,
  CONSTRAINT fk_entrega_intentos_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_intentos_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS reportes_semanales_entregas (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha_inicio DATE NOT NULL,
  fecha_fin DATE NOT NULL,
  fecha_generacion TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  generado_por INT UNSIGNED NULL,
  generado_por_nombre VARCHAR(180) NOT NULL DEFAULT '',
  tipo_documento VARCHAR(20) NOT NULL DEFAULT '',
  total_asignadas INT UNSIGNED NOT NULL DEFAULT 0,
  total_entregadas INT UNSIGNED NOT NULL DEFAULT 0,
  total_no_entregadas INT UNSIGNED NOT NULL DEFAULT 0,
  total_reentregadas INT UNSIGNED NOT NULL DEFAULT 0,
  total_pendientes INT UNSIGNED NOT NULL DEFAULT 0,
  efectividad DECIMAL(6, 2) NOT NULL DEFAULT 0,
  resumen_json LONGTEXT NULL,
  estado ENUM('GENERADO', 'CORREGIDO', 'ANULADO') NOT NULL DEFAULT 'GENERADO',
  version INT UNSIGNED NOT NULL DEFAULT 1,
  reporte_origen_id INT UNSIGNED NULL,
  motivo_correccion VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_reportes_semanales_rango (fecha_inicio, fecha_fin),
  KEY idx_reportes_semanales_estado (estado),
  KEY idx_reportes_semanales_origen (reporte_origen_id),
  CONSTRAINT fk_reportes_semanales_generador FOREIGN KEY (generado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS entrega_recordatorios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  lote_id INT UNSIGNED NOT NULL,
  recipient_user_id INT UNSIGNED NOT NULL,
  jornada DATE NOT NULL,
  fase VARCHAR(20) NOT NULL,
  message_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_entrega_recordatorio (lote_id, recipient_user_id, jornada, fase),
  UNIQUE KEY uq_entrega_recordatorio_message (message_id),
  CONSTRAINT fk_recordatorio_lote FOREIGN KEY (lote_id) REFERENCES entrega_lotes(id) ON DELETE CASCADE,
  CONSTRAINT fk_recordatorio_usuario FOREIGN KEY (recipient_user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

-- Corte del ciclo de facturacion: lo declara un administrador cuando facturacion
-- emite los documentos del mes nuevo. El ultimo corte define desde donde corre el
-- ciclo vigente.
CREATE TABLE IF NOT EXISTS entrega_ciclos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha_corte DATE NOT NULL,
  motivo VARCHAR(255) NOT NULL DEFAULT '',
  documentos_vencidos INT UNSIGNED NOT NULL DEFAULT 0,
  declarado_por INT UNSIGNED NULL,
  declarado_por_nombre VARCHAR(180) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_entrega_ciclos_corte (fecha_corte),
  CONSTRAINT fk_entrega_ciclos_usuario FOREIGN KEY (declarado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Reparto de barrios: que persona de campo entrega cada barrio. El barrio se
-- identifica por su codigo (primer segmento de la clave catastral), el mismo que
-- guarda entrega_lotes.barrio_codigo. Sin fila = barrio sin responsable.
CREATE TABLE IF NOT EXISTS entrega_reparto_barrios (
  barrio_codigo VARCHAR(10) NOT NULL PRIMARY KEY,
  responsable_id INT UNSIGNED NULL,
  orden_ruta SMALLINT UNSIGNED NULL,
  actualizado_por INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entrega_reparto_responsable (responsable_id),
  CONSTRAINT fk_entrega_reparto_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_reparto_usuario FOREIGN KEY (actualizado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Reclamos de entrega: un abonado dice que no recibio su factura o nota de cobro.
-- La oficina lo registra con la clave o el abonado; el sistema anota quien entrego
-- ese barrio en el ciclo (o, sin lote, quien lo tiene en el reparto). Todo el equipo
-- de campo los ve y el tecnico escribe que paso; la oficina lo cierra.
CREATE TABLE IF NOT EXISTS entrega_reclamos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  numero_abonado VARCHAR(80) NOT NULL DEFAULT '',
  clave_catastral VARCHAR(30) NOT NULL DEFAULT '',
  abonado_nombre VARCHAR(180) NOT NULL DEFAULT '',
  barrio_codigo VARCHAR(10) NOT NULL DEFAULT '',
  barrio_nombre VARCHAR(180) NOT NULL DEFAULT '',
  tipo_documento ENUM('FACTURA', 'NOTA_COBRO') NOT NULL DEFAULT 'FACTURA',
  cantidad SMALLINT UNSIGNED NOT NULL DEFAULT 1,
  motivo VARCHAR(40) NOT NULL,
  detalle TEXT NULL,
  responsable_id INT UNSIGNED NULL,
  responsable_origen ENUM('LOTE', 'REPARTO', 'OFICINA', 'NINGUNO') NOT NULL DEFAULT 'NINGUNO',
  lote_id INT UNSIGNED NULL,
  estado ENUM('SIN_RESPUESTA', 'RESPONDIDO', 'CERRADO') NOT NULL DEFAULT 'SIN_RESPUESTA',
  respuesta TEXT NULL,
  respondido_por INT UNSIGNED NULL,
  respondido_por_nombre VARCHAR(180) NOT NULL DEFAULT '',
  respondido_en TIMESTAMP NULL DEFAULT NULL,
  cerrado_por_nombre VARCHAR(180) NOT NULL DEFAULT '',
  cerrado_en TIMESTAMP NULL DEFAULT NULL,
  created_by INT UNSIGNED NULL,
  created_by_nombre VARCHAR(180) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_entrega_reclamos_estado (estado, created_at),
  KEY idx_entrega_reclamos_responsable (responsable_id, estado),
  KEY idx_entrega_reclamos_clave (clave_catastral),
  KEY idx_entrega_reclamos_abonado (numero_abonado),
  CONSTRAINT fk_entrega_reclamos_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_reclamos_lote FOREIGN KEY (lote_id) REFERENCES entrega_lotes(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_reclamos_respondio FOREIGN KEY (respondido_por) REFERENCES app_users(id) ON DELETE SET NULL,
  CONSTRAINT fk_entrega_reclamos_creador FOREIGN KEY (created_by) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Avisos de reclamo: que mensaje de la campana corresponde a que reclamo, para que
-- al tocarlo se abra la pantalla de reclamos y no el perfil de quien lo envio.
CREATE TABLE IF NOT EXISTS entrega_reclamo_avisos (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  reclamo_id INT UNSIGNED NOT NULL,
  recipient_user_id INT UNSIGNED NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_entrega_reclamo_avisos_reclamo (reclamo_id),
  KEY idx_entrega_reclamo_avisos_recipient (recipient_user_id)
);

-- Administracion o Gerencia avisan al tecnico del lote con un mensaje predefinido:
-- que mensaje de la campana corresponde a que documento, quien lo mando y con que plantilla.
CREATE TABLE IF NOT EXISTS entrega_documento_avisos (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  no_entregada_id INT UNSIGNED NOT NULL,
  recipient_user_id INT UNSIGNED NOT NULL,
  sender_user_id INT UNSIGNED NULL,
  plantilla VARCHAR(30) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_entrega_documento_avisos_documento (no_entregada_id),
  KEY idx_entrega_documento_avisos_recipient (recipient_user_id)
);

-- Exclusiones de entrega (2026-10-28): claves catastrales y numeros de abonado cuya
-- factura la entrega otro departamento. El cierre avisa al tecnico si anota uno como
-- sobrante. llave es lo que se compara: cifras de la clave o abonado sin ceros iniciales.
CREATE TABLE IF NOT EXISTS entrega_exclusiones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('CLAVE', 'ABONADO') NOT NULL,
  valor VARCHAR(40) NOT NULL,
  llave VARCHAR(40) NOT NULL,
  nota VARCHAR(120) NULL,
  created_by INT UNSIGNED NULL,
  created_by_nombre VARCHAR(160) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_entrega_exclusiones_tipo_llave (tipo, llave)
);

-- Solares baldíos (2026-12-03): claves y abonados que administración marcó como solar
-- baldío, o que descartó ("no es solar"). Lo detectado en las facturas no entregadas
-- (motivo SOLAR_BALDIO u observación) y en el banco (lote baldío en campo) no se
-- guarda aquí: se lee de su origen y esta tabla solo agrega o corrige.
CREATE TABLE IF NOT EXISTS solares_baldios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  tipo ENUM('CLAVE', 'ABONADO') NOT NULL,
  valor VARCHAR(40) NOT NULL,
  llave VARCHAR(40) NOT NULL,
  estado ENUM('CONFIRMADO', 'DESCARTADO') NOT NULL DEFAULT 'CONFIRMADO',
  nota VARCHAR(200) NULL,
  created_by INT UNSIGNED NULL,
  created_by_nombre VARCHAR(160) NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_solares_baldios_tipo_llave (tipo, llave)
);

-- Plan del dia siguiente: al cerrar un lote, el tecnico anota que barrios trabajara
-- en la proxima jornada. Una fila por dia, responsable y barrio; guardar reemplaza
-- lo anotado para ese dia. El Avance del mes marca esos barrios.
CREATE TABLE IF NOT EXISTS entrega_plan_barrios (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  fecha DATE NOT NULL,
  responsable_id INT UNSIGNED NOT NULL,
  barrio_codigo VARCHAR(10) NOT NULL,
  lote_id INT UNSIGNED NULL,
  anotado_por INT UNSIGNED NULL,
  anotado_por_nombre VARCHAR(160) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_entrega_plan_barrios (fecha, responsable_id, barrio_codigo),
  KEY idx_entrega_plan_barrios_responsable (responsable_id, fecha),
  CONSTRAINT fk_entrega_plan_barrios_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE CASCADE,
  CONSTRAINT fk_entrega_plan_barrios_usuario FOREIGN KEY (anotado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Técnicos que completaron sus barrios del ciclo: hora en que terminaron; evita repetir el aviso.
CREATE TABLE IF NOT EXISTS entrega_completados (
  ciclo_desde DATE NOT NULL,
  responsable_id INT UNSIGNED NOT NULL,
  completado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ciclo_desde, responsable_id),
  CONSTRAINT fk_entrega_completados_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE CASCADE
);

-- Total de facturas de un barrio corregido a mano; sin fila, lo calcula el sistema.
CREATE TABLE IF NOT EXISTS entrega_barrio_facturas (
  barrio_codigo VARCHAR(10) NOT NULL PRIMARY KEY,
  facturas INT UNSIGNED NOT NULL,
  nota VARCHAR(200) NOT NULL DEFAULT '',
  actualizado_por INT UNSIGNED NULL,
  actualizado_por_nombre VARCHAR(160) NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_entrega_barrio_facturas_usuario FOREIGN KEY (actualizado_por) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Comentarios por lote: el supervisor (o la oficina) y el técnico conversan sobre un lote.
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
);

-- Cada aviso de la campana que salió de un comentario: al tocarlo se abre el lote.
CREATE TABLE IF NOT EXISTS entrega_lote_comentario_avisos (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  comentario_id INT UNSIGNED NOT NULL,
  lote_id INT UNSIGNED NOT NULL,
  KEY idx_entrega_lote_comentario_avisos_lote (lote_id),
  CONSTRAINT fk_entrega_lote_comentario_avisos_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_entrega_lote_comentario_avisos_comentario FOREIGN KEY (comentario_id) REFERENCES entrega_lote_comentarios(id) ON DELETE CASCADE
);


-- Apuntes: tablero personal del administrador. Todo se filtra por user_id del usuario
-- autenticado. sort_order es fraccionario para que reordenar actualice una sola fila;
-- deleted_at permite deshacer y una tarea purga lo borrado hace mas de 30 dias.
CREATE TABLE IF NOT EXISTS admin_notes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  title VARCHAR(200) NULL,
  content TEXT NOT NULL,
  color ENUM('default', 'azul', 'crema', 'verde', 'violeta', 'gris') NOT NULL DEFAULT 'default',
  category VARCHAR(60) NULL,
  is_pinned TINYINT(1) NOT NULL DEFAULT 0,
  is_archived TINYINT(1) NOT NULL DEFAULT 0,
  sort_order DECIMAL(20, 10) NOT NULL DEFAULT 0,
  deleted_at TIMESTAMP NULL DEFAULT NULL,
  created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3) ON UPDATE CURRENT_TIMESTAMP(3),
  KEY idx_admin_notes_listado (user_id, is_archived, deleted_at, is_pinned, sort_order),
  KEY idx_admin_notes_deleted (deleted_at),
  CONSTRAINT fk_admin_notes_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

-- Destinos de "Enviar a...": una nota puede generar varios elementos en otros modulos.
CREATE TABLE IF NOT EXISTS note_links (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  note_id INT UNSIGNED NOT NULL,
  target_type VARCHAR(30) NOT NULL,
  target_id VARCHAR(64) NOT NULL,
  target_label VARCHAR(120) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_note_links_note (note_id),
  CONSTRAINT fk_note_links_note FOREIGN KEY (note_id) REFERENCES admin_notes(id) ON DELETE CASCADE
);

-- Fallas del equipo: acciones de quien no es administrador que no se pudieron guardar.
-- Solo qué acción era y por qué falló; nunca lo que la persona escribió.
CREATE TABLE IF NOT EXISTS fallas_equipo (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NULL,
  user_nombre VARCHAR(160) NOT NULL DEFAULT '',
  user_rol VARCHAR(32) NOT NULL DEFAULT '',
  origen ENUM('servidor', 'dispositivo') NOT NULL,
  tipo ENUM('sin_conexion', 'rechazada', 'error_servidor') NOT NULL,
  metodo VARCHAR(8) NOT NULL,
  ruta VARCHAR(200) NOT NULL,
  accion VARCHAR(160) NOT NULL,
  codigo SMALLINT UNSIGNED NULL,
  mensaje VARCHAR(300) NOT NULL DEFAULT '',
  veces INT UNSIGNED NOT NULL DEFAULT 1,
  ocurrido_en DATETIME NOT NULL,
  registrado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  revisada_en TIMESTAMP NULL DEFAULT NULL,
  revisada_por INT UNSIGNED NULL,
  KEY idx_fallas_equipo_revisada (revisada_en),
  KEY idx_fallas_equipo_user (user_id, ocurrido_en),
  CONSTRAINT fk_fallas_equipo_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Web Push (2026-11-13): un navegador o telefono por fila; se borra cuando el
-- servicio de push responde 404/410.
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
);

-- Accesos adicionales por usuario: abren a una persona una pantalla que su perfil
-- no tiene (por ejemplo, Barrios por prioridad de Entregas para un técnico), sin
-- dársela a todos los de su perfil. Una fila por usuario y acceso; `vence` vacío es
-- sin fecha y, al vencer, el acceso deja de valer solo.
CREATE TABLE IF NOT EXISTS app_user_accesos (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNSIGNED NOT NULL,
  acceso VARCHAR(60) NOT NULL,
  alcance VARCHAR(20) NOT NULL DEFAULT 'todos',
  vence DATE NULL,
  otorgado_por INT UNSIGNED NULL,
  otorgado_por_nombre VARCHAR(160) NOT NULL DEFAULT '',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_app_user_accesos (user_id, acceso),
  CONSTRAINT fk_app_user_accesos_user FOREIGN KEY (user_id) REFERENCES app_users(id) ON DELETE CASCADE,
  CONSTRAINT fk_app_user_accesos_otorgante FOREIGN KEY (otorgado_por) REFERENCES app_users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS cobranza_reportes (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  corte VARCHAR(200) NOT NULL,
  creado TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  usuario INT UNSIGNED NOT NULL,
  cantidad INT UNSIGNED NOT NULL,
  filas MEDIUMTEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;

CREATE TABLE IF NOT EXISTS cobranza_notas (
  corte VARCHAR(200) NOT NULL,
  abonado VARCHAR(64) NOT NULL,
  nota VARCHAR(300) NOT NULL,
  excluido TINYINT NOT NULL DEFAULT 0,
  usuario INT UNSIGNED NOT NULL,
  PRIMARY KEY (corte, abonado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE IF NOT EXISTS cobranza_impresos (
  corte VARCHAR(200) NOT NULL,
  abonado VARCHAR(64) NOT NULL,
  usuario INT UNSIGNED NOT NULL,
  instantanea TEXT NULL,
  PRIMARY KEY (corte, abonado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
-- Difusion: un mensaje para todos los tecnicos, con una copia por persona en la campana.
CREATE TABLE IF NOT EXISTS difusiones (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  autor_user_id INT UNSIGNED NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_difusiones_autor (autor_user_id, created_at),
  CONSTRAINT fk_difusiones_autor FOREIGN KEY (autor_user_id) REFERENCES app_users(id) ON DELETE SET NULL
);
CREATE TABLE IF NOT EXISTS difusion_avisos (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  difusion_id INT UNSIGNED NOT NULL,
  KEY idx_difusion_avisos_difusion (difusion_id),
  CONSTRAINT fk_difusion_avisos_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_difusion_avisos_difusion FOREIGN KEY (difusion_id) REFERENCES difusiones(id) ON DELETE CASCADE
);

-- Reclamos de servicio (agua, alcantarillado, basura…): uno por abonado y problema mientras siga abierto.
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
);

-- Constancias que extiende Comercialización. con_cuenta: ese día la clave tenía servicios o saldo.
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
);

-- La alerta diaria de reclamos de servicio atrasados: una por persona y día.
CREATE TABLE IF NOT EXISTS servicio_alertas (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  recipient_user_id INT UNSIGNED NOT NULL,
  jornada DATE NOT NULL,
  UNIQUE KEY uq_servicio_alertas_dia (recipient_user_id, jornada),
  CONSTRAINT fk_servicio_alertas_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_servicio_alertas_usuario FOREIGN KEY (recipient_user_id) REFERENCES app_users(id) ON DELETE CASCADE
);

-- Logo, fondo, letras y colores de las hojas impresas (una sola fila).
CREATE TABLE IF NOT EXISTS impresion_ajustes (
  id TINYINT UNSIGNED PRIMARY KEY,
  datos MEDIUMTEXT NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_impresion_ajustes_usuario FOREIGN KEY (updated_by) REFERENCES app_users(id) ON DELETE SET NULL
);

-- Consumo de la app (Actividad del equipo > Consumo): totales por hora, persona y pantalla, y por consulta.
-- Se borra a los 90 días. user_id 0 = petición sin sesión (cuadros del mapa, ingreso).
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
);

CREATE TABLE IF NOT EXISTS consumo_consultas (
  dia DATE NOT NULL,
  consulta VARCHAR(90) NOT NULL,
  peticiones INT UNSIGNED NOT NULL DEFAULT 0,
  ms INT UNSIGNED NOT NULL DEFAULT 0,
  bytes BIGINT UNSIGNED NOT NULL DEFAULT 0,
  max_ms INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (dia, consulta)
);

-- Abonados de tercera edad según el SIACH. Se reemplazan completos al subir un Excel en Padrón.
CREATE TABLE IF NOT EXISTS tercera_edad_abonados (
  abonado VARCHAR(10) CHARACTER SET ascii NOT NULL PRIMARY KEY
);
CREATE TABLE IF NOT EXISTS tercera_edad_lista (
  id TINYINT UNSIGNED PRIMARY KEY,
  corte DATE NULL,
  archivo VARCHAR(180) NOT NULL DEFAULT '',
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_tercera_edad_usuario FOREIGN KEY (updated_by) REFERENCES app_users(id) ON DELETE SET NULL
);
