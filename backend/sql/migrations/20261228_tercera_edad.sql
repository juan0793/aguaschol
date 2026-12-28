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
