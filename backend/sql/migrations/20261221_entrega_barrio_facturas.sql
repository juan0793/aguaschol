-- Total de facturas de un barrio corregido a mano (facturas repetidas, cuentas que ya no
-- salen). Sin fila, el sistema usa el padron y los ciclos anteriores.
CREATE TABLE IF NOT EXISTS entrega_barrio_facturas (
  barrio_codigo VARCHAR(10) NOT NULL PRIMARY KEY,
  facturas INT UNSIGNED NOT NULL,
  nota VARCHAR(200) NOT NULL DEFAULT '',
  actualizado_por INT UNSIGNED NULL,
  actualizado_por_nombre VARCHAR(160) NOT NULL DEFAULT '',
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_entrega_barrio_facturas_usuario FOREIGN KEY (actualizado_por) REFERENCES app_users(id) ON DELETE SET NULL
);
