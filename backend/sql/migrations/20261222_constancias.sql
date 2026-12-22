-- Constancias que extiende Comercialización. con_cuenta: se extendió aunque la clave tenía servicios o saldo.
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
