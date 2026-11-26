-- Cruce lote–clave calculado (npm run gis:cruce:lote-clave). No toca gis_lotes ni
-- gis_catastro_puntos: la clave importada queda como estaba y esto se puede recalcular.

-- Cada punto de catastro y el lote al que se le asigna.
--   dentro  : el punto cae dentro del lote (cruce de la importación).
--   cercano : fuera de todo lote, a <= 10 m de uno, y el siguiente lote está al menos 2 m más lejos.
--   dudoso  : fuera de todo lote, a <= 10 m, pero hay otro lote casi a la misma distancia
--             (suele ser el de enfrente). Se asigna al más cercano y queda marcado.
CREATE TABLE IF NOT EXISTS gis_catastro_lote_cruce (
  catastro_id BIGINT PRIMARY KEY REFERENCES gis_catastro_puntos(id) ON DELETE CASCADE,
  lote_id BIGINT NOT NULL REFERENCES gis_lotes(id) ON DELETE CASCADE,
  fuente VARCHAR(20) NOT NULL,
  distancia_m NUMERIC(6,1) NOT NULL DEFAULT 0,
  segundo_m NUMERIC(6,1),
  calculado_en TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gis_cruce_lote ON gis_catastro_lote_cruce (lote_id);
CREATE INDEX IF NOT EXISTS idx_gis_cruce_fuente ON gis_catastro_lote_cruce (fuente);

-- Resumen por lote. `fuente` es la mejor de sus puntos (dentro > cercano > dudoso);
-- `clave_base` es la más repetida entre los puntos de esa fuente; `varias` = esos puntos
-- traen más de una clave base. `claves` lista todas las de sus puntos.
CREATE TABLE IF NOT EXISTS gis_lote_claves (
  lote_id BIGINT PRIMARY KEY REFERENCES gis_lotes(id) ON DELETE CASCADE,
  clave_base VARCHAR(100),
  fuente VARCHAR(20) NOT NULL,
  varias BOOLEAN NOT NULL DEFAULT FALSE,
  claves TEXT[] NOT NULL DEFAULT '{}',
  puntos INTEGER NOT NULL DEFAULT 0,
  distancia_m NUMERIC(6,1),
  calculado_en TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_gis_lote_claves_clave ON gis_lote_claves (clave_base);
CREATE INDEX IF NOT EXISTS idx_gis_lote_claves_fuente ON gis_lote_claves (fuente);
