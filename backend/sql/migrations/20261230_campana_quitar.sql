-- Campana: texto corto de cada aviso y avisos que la persona ya quitó.
ALTER TABLE user_profile_messages
  ADD COLUMN titulo VARCHAR(80) NULL AFTER body,
  ADD COLUMN detalle VARCHAR(200) NULL AFTER titulo,
  ADD COLUMN quitado_at TIMESTAMP NULL DEFAULT NULL AFTER read_at;
