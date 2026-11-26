import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

// Cruce lote–clave. Los puntos de catastro (cuentas de Aguas) casi nunca caen dentro del
// polígono del lote de QGIS: quedan en la acera o la calle. Se asigna cada punto a su lote
// más cercano y se deja dicho cómo se obtuvo, para mostrarlo como "probable" y no como dato
// confirmado. Medido en producción el 2026-11-26: 3,801 puntos dentro de un lote, 7,886 más
// a <= 10 m y unos 3,400 a más de 100 m (zonas sin lotes dibujados).

export const TOLERANCIA_M = 10;
export const MARGEN_M = 2;
export const FUENTES = ["dentro", "cercano", "dudoso"];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MIGRACION = path.resolve(__dirname, "migrations/004_cruce_lote_clave.sql");

// Misma regla que ASIGNAR_PUNTOS, para pruebas y para explicar el dato.
export const clasificarPunto = ({ dentro = false, distancia = null, segundo = null } = {}, { tolerancia = TOLERANCIA_M, margen = MARGEN_M } = {}) => {
  if (dentro) return "dentro";
  if (distancia === null || distancia === undefined || Number(distancia) > tolerancia) return null;
  if (segundo === null || segundo === undefined || Number(segundo) - Number(distancia) >= margen) return "cercano";
  return "dudoso";
};

// Misma regla que RESUMIR_LOTES: la mejor fuente manda; la clave es la más repetida entre
// los puntos de esa fuente (empate: el más cercano, luego la menor clave).
export const resumirLote = (puntos = []) => {
  if (!puntos.length) return null;
  const rango = (fuente) => FUENTES.indexOf(fuente);
  const mejor = puntos.reduce((a, p) => (rango(p.fuente) < rango(a) ? p.fuente : a), puntos[0].fuente);
  const deLaMejor = puntos.filter((p) => p.fuente === mejor);
  const conteo = new Map();
  for (const p of deLaMejor) {
    if (!p.clave_base) continue;
    const actual = conteo.get(p.clave_base) || { clave: p.clave_base, n: 0, d: Infinity };
    actual.n += 1;
    actual.d = Math.min(actual.d, Number(p.distancia_m) || 0);
    conteo.set(p.clave_base, actual);
  }
  const orden = [...conteo.values()].sort((a, b) => b.n - a.n || a.d - b.d || a.clave.localeCompare(b.clave));
  return {
    clave_base: orden[0]?.clave || null,
    fuente: mejor,
    varias: orden.length > 1,
    claves: [...new Set(puntos.map((p) => p.clave_base).filter(Boolean))].sort(),
    puntos: puntos.length,
    distancia_m: Math.min(...deLaMejor.map((p) => Number(p.distancia_m) || 0))
  };
};

export const ASIGNAR_PUNTOS = `
  INSERT INTO gis_catastro_lote_cruce (catastro_id, lote_id, fuente, distancia_m, segundo_m)
  SELECT c.id, c.lote_id, 'dentro', 0, NULL
  FROM gis_catastro_puntos c
  JOIN gis_lotes l ON l.id = c.lote_id AND l.activo = TRUE
  UNION ALL
  SELECT c.id, k.lote_id,
         CASE WHEN k.segundo IS NULL OR k.segundo - k.distancia >= $2 THEN 'cercano' ELSE 'dudoso' END,
         round(k.distancia::numeric, 1), round(k.segundo::numeric, 1)
  FROM gis_catastro_puntos c
  CROSS JOIN LATERAL (
    SELECT y.id lote_id, y.distancia, y.segundo
    FROM (
      SELECT x.id, x.distancia, lead(x.distancia) OVER (ORDER BY x.distancia, x.id) segundo,
             row_number() OVER (ORDER BY x.distancia, x.id) rn
      FROM (
        SELECT l.id, ST_Distance(l.geom, c.geom) distancia
        FROM gis_lotes l
        WHERE l.activo = TRUE AND ST_DWithin(l.geom, c.geom, $1)
        ORDER BY ST_Distance(l.geom, c.geom), l.id
        LIMIT 2
      ) x
    ) y
    WHERE y.rn = 1
  ) k
  WHERE c.lote_id IS NULL
     OR NOT EXISTS (SELECT 1 FROM gis_lotes l WHERE l.id = c.lote_id AND l.activo = TRUE)
`;

export const RESUMIR_LOTES = `
  WITH p AS (
    SELECT x.lote_id, c.clave_base, x.distancia_m,
           CASE x.fuente WHEN 'dentro' THEN 1 WHEN 'cercano' THEN 2 ELSE 3 END rk
    FROM gis_catastro_lote_cruce x
    JOIN gis_catastro_puntos c ON c.id = x.catastro_id
  ),
  b AS (SELECT lote_id, min(rk) mejor FROM p GROUP BY lote_id),
  k AS (
    SELECT p.lote_id, p.clave_base, count(*) n, min(p.distancia_m) dmin
    FROM p JOIN b ON b.lote_id = p.lote_id AND b.mejor = p.rk
    WHERE p.clave_base IS NOT NULL
    GROUP BY p.lote_id, p.clave_base
  ),
  kk AS (
    SELECT lote_id, (array_agg(clave_base ORDER BY n DESC, dmin, clave_base))[1] principal, count(*) distintas
    FROM k GROUP BY lote_id
  ),
  todos AS (
    SELECT lote_id, count(*) puntos,
           COALESCE(array_agg(DISTINCT clave_base ORDER BY clave_base) FILTER (WHERE clave_base IS NOT NULL), '{}') claves
    FROM p GROUP BY lote_id
  ),
  dist AS (
    SELECT p.lote_id, min(p.distancia_m) d
    FROM p JOIN b ON b.lote_id = p.lote_id AND b.mejor = p.rk
    GROUP BY p.lote_id
  )
  INSERT INTO gis_lote_claves (lote_id, clave_base, fuente, varias, claves, puntos, distancia_m)
  SELECT b.lote_id, kk.principal,
         CASE b.mejor WHEN 1 THEN 'dentro' WHEN 2 THEN 'cercano' ELSE 'dudoso' END,
         COALESCE(kk.distintas, 0) > 1, todos.claves, todos.puntos, dist.d
  FROM b
  JOIN todos ON todos.lote_id = b.lote_id
  JOIN dist ON dist.lote_id = b.lote_id
  LEFT JOIN kk ON kk.lote_id = b.lote_id
`;

export const RESUMEN = `
  SELECT
    (SELECT count(*)::int FROM gis_lotes WHERE activo = TRUE) lotes,
    (SELECT count(*)::int FROM gis_catastro_puntos) puntos,
    (SELECT count(*)::int FROM gis_catastro_lote_cruce) puntos_asignados,
    (SELECT count(*)::int FROM gis_catastro_lote_cruce WHERE fuente = 'dentro') puntos_dentro,
    (SELECT count(*)::int FROM gis_catastro_lote_cruce WHERE fuente = 'cercano') puntos_cercano,
    (SELECT count(*)::int FROM gis_catastro_lote_cruce WHERE fuente = 'dudoso') puntos_dudoso,
    (SELECT count(*)::int FROM gis_lote_claves) lotes_con_cuenta,
    (SELECT count(*)::int FROM gis_lote_claves WHERE fuente = 'dentro') lotes_dentro,
    (SELECT count(*)::int FROM gis_lote_claves WHERE fuente = 'cercano') lotes_cercano,
    (SELECT count(*)::int FROM gis_lote_claves WHERE fuente = 'dudoso') lotes_dudoso,
    (SELECT count(*)::int FROM gis_lote_claves WHERE varias) lotes_varias,
    (SELECT max(calculado_en) FROM gis_lote_claves) calculado_en
`;

export const ejecutarCruce = async (pool, { tolerancia = TOLERANCIA_M, margen = MARGEN_M } = {}) => {
  const client = await pool.connect();
  try {
    await client.query(await fs.readFile(MIGRACION, "utf8"));
    await client.query("BEGIN");
    await client.query("TRUNCATE gis_lote_claves, gis_catastro_lote_cruce");
    await client.query(ASIGNAR_PUNTOS, [tolerancia, margen]);
    await client.query(RESUMIR_LOTES);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
  return resumenCruce(pool);
};

const sinTabla = (error) => error?.code === "42P01";

// null si el cruce todavía no se calculó en esta base.
export const resumenCruce = async (pool) => {
  try {
    const { rows } = await pool.query(RESUMEN);
    return { ...rows[0], tolerancia_m: TOLERANCIA_M, margen_m: MARGEN_M };
  } catch (error) {
    if (sinTabla(error)) return null;
    throw error;
  }
};

export const claveDeLote = async (pool, loteId) => {
  try {
    const { rows } = await pool.query(
      "SELECT clave_base, fuente, varias, claves, puntos, distancia_m FROM gis_lote_claves WHERE lote_id = $1",
      [loteId]
    );
    return rows[0] ? { ...rows[0], distancia_m: rows[0].distancia_m === null ? null : Number(rows[0].distancia_m) } : null;
  } catch (error) {
    if (sinTabla(error)) return undefined;
    throw error;
  }
};

// Lote asignado a un punto de catastro (dentro o cercano); undefined si no hay cruce calculado.
export const loteDePunto = async (pool, catastroId) => {
  try {
    const { rows } = await pool.query(`
      SELECT x.lote_id, l.numero_lote, x.fuente, x.distancia_m::float distancia_m
      FROM gis_catastro_lote_cruce x
      JOIN gis_lotes l ON l.id = x.lote_id
      WHERE x.catastro_id = $1
    `, [catastroId]);
    return rows[0] || null;
  } catch (error) {
    if (sinTabla(error)) return undefined;
    throw error;
  }
};

// Puntos asignados al lote (dentro, cercanos y dudosos); undefined si no hay cruce calculado.
export const puntosDeLote = async (pool, loteId, limite = 20) => {
  try {
    const { rows } = await pool.query(`
      SELECT c.id, c.clave_catastral, c.clave_base, c.abonado, c.inquilino, c.direccion,
             x.fuente, x.distancia_m::float distancia_m, x.segundo_m::float segundo_m
      FROM gis_catastro_lote_cruce x
      JOIN gis_catastro_puntos c ON c.id = x.catastro_id
      WHERE x.lote_id = $1
      ORDER BY CASE x.fuente WHEN 'dentro' THEN 1 WHEN 'cercano' THEN 2 ELSE 3 END, x.distancia_m, c.source_fid
      LIMIT $2
    `, [loteId, limite]);
    return rows;
  } catch (error) {
    if (sinTabla(error)) return undefined;
    throw error;
  }
};

// Muestra para revisar en QGIS: una línea del punto de catastro al lote asignado (a un
// punto dentro del lote), en EPSG:4326. Mitad cercanos, mitad dudosos y unos de control
// que caen dentro. La columna "revision" queda vacía para anotar bien / mal.
export const muestraCruce = async (pool, total = 100) => {
  const n = Math.max(10, Math.min(500, Number(total) || 100));
  const control = Math.round(n * 0.2);
  const resto = n - control;
  try {
    const { rows } = await pool.query(`
      WITH elegidos AS (
        (SELECT * FROM gis_catastro_lote_cruce WHERE fuente = 'cercano' ORDER BY md5(catastro_id::text) LIMIT $1)
        UNION ALL
        (SELECT * FROM gis_catastro_lote_cruce WHERE fuente = 'dudoso' ORDER BY md5(catastro_id::text) LIMIT $2)
        UNION ALL
        (SELECT * FROM gis_catastro_lote_cruce WHERE fuente = 'dentro' ORDER BY md5(catastro_id::text) LIMIT $3)
      )
      SELECT json_build_object(
        'type', 'FeatureCollection',
        'name', 'muestra_cruce_lote_clave',
        'features', COALESCE(json_agg(json_build_object(
          'type', 'Feature',
          'properties', json_build_object(
            'catastro_id', c.id,
            'clave', c.clave_catastral,
            'clave_base', c.clave_base,
            'abonado', c.abonado,
            'inquilino', c.inquilino,
            'lote_id', l.id,
            'numero_lote', l.numero_lote,
            'clave_lote_importada', l.clave_catastral,
            'fuente', e.fuente,
            'distancia_m', e.distancia_m,
            'segundo_m', e.segundo_m,
            'revision', ''
          ),
          'geometry', ST_AsGeoJSON(ST_Transform(ST_MakeLine(c.geom, ST_PointOnSurface(l.geom)), 4326), 7)::json
        ) ORDER BY e.fuente, c.id), '[]'::json)
      ) geojson
      FROM elegidos e
      JOIN gis_catastro_puntos c ON c.id = e.catastro_id
      JOIN gis_lotes l ON l.id = e.lote_id
    `, [Math.ceil(resto / 2), Math.floor(resto / 2), control]);
    return rows[0].geojson;
  } catch (error) {
    if (sinTabla(error)) return null;
    throw error;
  }
};
