-- Sistema > Estilos de impresión: una sola fila con lo que administración cambió.
CREATE TABLE IF NOT EXISTS impresion_ajustes (
  id TINYINT UNSIGNED PRIMARY KEY,
  datos MEDIUMTEXT NOT NULL,
  updated_by INT UNSIGNED NULL,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_impresion_ajustes_usuario FOREIGN KEY (updated_by) REFERENCES app_users(id) ON DELETE SET NULL
);
