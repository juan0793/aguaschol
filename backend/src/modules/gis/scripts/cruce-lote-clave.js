// Recalcula el cruce lote–clave (gis_catastro_lote_cruce y gis_lote_claves) y, con
// --muestra, deja un GeoJSON para revisar en QGIS.
//   npm run gis:cruce:lote-clave
//   npm run gis:cruce:lote-clave -- --muestra output/qgis/muestra_cruce_lote_clave.geojson
// No toca gis_lotes ni gis_catastro_puntos.
import fs from "node:fs/promises";
import path from "node:path";
import { getGisPool } from "../../../config/gisDb.js";
import { ejecutarCruce, muestraCruce } from "../gis.cruce.js";

const pool = getGisPool();
if (!pool) {
  console.error("Falta GIS_DATABASE_URL.");
  process.exit(1);
}

const args = process.argv.slice(2);
const salida = args.includes("--muestra") ? args[args.indexOf("--muestra") + 1] : "";

try {
  const inicio = Date.now();
  const resumen = await ejecutarCruce(pool);
  console.log(`Cruce lote–clave listo en ${((Date.now() - inicio) / 1000).toFixed(1)} s`);
  console.table({
    "Puntos de catastro": resumen.puntos,
    "  asignados": resumen.puntos_asignados,
    "  dentro del lote": resumen.puntos_dentro,
    "  cercanos (≤ 10 m, claro)": resumen.puntos_cercano,
    "  dudosos (otro lote casi igual de cerca)": resumen.puntos_dudoso,
    "Lotes": resumen.lotes,
    "  con cuenta": resumen.lotes_con_cuenta,
    "  por punto dentro": resumen.lotes_dentro,
    "  por punto cercano": resumen.lotes_cercano,
    "  solo por punto dudoso": resumen.lotes_dudoso,
    "  con varias claves": resumen.lotes_varias
  });
  if (salida) {
    const geojson = await muestraCruce(pool, 100);
    await fs.mkdir(path.dirname(path.resolve(salida)), { recursive: true });
    await fs.writeFile(salida, JSON.stringify(geojson));
    console.log(`Muestra (${geojson.features.length} líneas) en ${salida}`);
  }
} finally {
  await pool.end();
}
