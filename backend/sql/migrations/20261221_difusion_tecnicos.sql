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
