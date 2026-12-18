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

