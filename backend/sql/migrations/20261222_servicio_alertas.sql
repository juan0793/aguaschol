-- La alerta diaria de reclamos de servicio atrasados: una por persona y día.
CREATE TABLE IF NOT EXISTS servicio_alertas (
  message_id INT UNSIGNED NOT NULL PRIMARY KEY,
  recipient_user_id INT UNSIGNED NOT NULL,
  jornada DATE NOT NULL,
  UNIQUE KEY uq_servicio_alertas_dia (recipient_user_id, jornada),
  CONSTRAINT fk_servicio_alertas_mensaje FOREIGN KEY (message_id) REFERENCES user_profile_messages(id) ON DELETE CASCADE,
  CONSTRAINT fk_servicio_alertas_usuario FOREIGN KEY (recipient_user_id) REFERENCES app_users(id) ON DELETE CASCADE
);
