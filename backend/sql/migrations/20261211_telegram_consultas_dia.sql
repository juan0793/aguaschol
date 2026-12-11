-- Consultas al bot de Telegram: cuántas hace cada persona por día.
-- No guarda qué se buscó. El arranque del backend también la crea (schema.sql).
CREATE TABLE IF NOT EXISTS telegram_consultas_dia (
  dia DATE NOT NULL,
  persona_id VARCHAR(32) NOT NULL,
  nombre VARCHAR(180) NOT NULL DEFAULT '',
  total INT UNSIGNED NOT NULL DEFAULT 0,
  ultima_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (dia, persona_id)
);
