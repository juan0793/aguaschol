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
