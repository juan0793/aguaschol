-- Tecnicos que completaron sus barrios del ciclo: guarda la hora en que terminaron y
-- evita repetir el aviso a administracion si despues se reabre y corrige un lote.
CREATE TABLE IF NOT EXISTS entrega_completados (
  ciclo_desde DATE NOT NULL,
  responsable_id INT UNSIGNED NOT NULL,
  completado_en TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (ciclo_desde, responsable_id),
  CONSTRAINT fk_entrega_completados_responsable FOREIGN KEY (responsable_id) REFERENCES personal_campo(id) ON DELETE CASCADE
);
