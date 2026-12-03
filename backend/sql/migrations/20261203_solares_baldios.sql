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

INSERT INTO entrega_motivos (codigo, etiqueta, requiere_observacion, orden, activo) VALUES
  ('SOLAR_BALDIO', 'Solar baldío', 0, 7, 1),
  ('OTRO', 'Otro', 1, 8, 1)
ON DUPLICATE KEY UPDATE etiqueta = VALUES(etiqueta), orden = VALUES(orden);
