import { getGisPermissions } from "./gis.validation.js";
import {
  getCruceLoteClave,
  getGisConfig,
  getMuestraCruceLoteClave,
  getGisStatus,
  getCatastroBbox,
  getLevantamientosBbox,
  getTerritoryBarrio,
  getTerritoryBarrioSummary,
  getTerritoryBarrios,
  getTerritoryBarriosGeoJson,
  getTerritoryCatastro,
  getTerritoryCatastroReport,
  getTerritoryImportReport,
  getTerritoryLevantamiento,
  getTerritoryLote,
  getLotesBbox,
  getTerritoryManzanas,
  getTerritoryQuebradas,
  resolveTerritorialClave,
  searchTerritorialGis
} from "./gis.service.js";

export const config = (req, res) => res.json(getGisConfig(req.authUser));

export const health = async (_req, res) => res.json(await getGisStatus());

const sendMaybe = (res, data) => data ? res.json(data) : res.status(404).json({ message: "No encontrado." });
const parseBbox = (value = "") => {
  const parts = String(value).split(",").map(Number);
  if (parts.length !== 4 || parts.some((item) => !Number.isFinite(item))) {
    const error = new Error("bbox debe tener minLng,minLat,maxLng,maxLat.");
    error.status = 400;
    throw error;
  }
  const [minLng, minLat, maxLng, maxLat] = parts;
  if (minLng >= maxLng || minLat >= maxLat || minLng < -180 || maxLng > 180 || minLat < -90 || maxLat > 90) {
    const error = new Error("bbox fuera de rango.");
    error.status = 400;
    throw error;
  }
  return parts;
};
const clamp = (value, min, max, fallback) => {
  const number = Number(value);
  return Number.isFinite(number) ? Math.min(max, Math.max(min, number)) : fallback;
};

export const barrios = async (_req, res) => res.json(await getTerritoryBarrios());
export const barriosGeoJson = async (_req, res) => res.json(await getTerritoryBarriosGeoJson());
export const barrio = async (req, res) => sendMaybe(res, await getTerritoryBarrio(req.params.id));
export const barrioSummary = async (req, res) => sendMaybe(res, await getTerritoryBarrioSummary(req.params.id));
export const manzanas = async (req, res) => res.json(await getTerritoryManzanas(req.query.barrioId));
export const quebradas = async (_req, res) => res.json(await getTerritoryQuebradas());
export const importReport = async (_req, res) => res.json(await getTerritoryImportReport());
export const lotes = async (req, res) => res.json(await getLotesBbox({
  bbox: parseBbox(req.query.bbox),
  limit: clamp(req.query.limit, 50, 1200, 800)
}));
export const catastro = async (req, res) => res.json(await getCatastroBbox({
  bbox: parseBbox(req.query.bbox),
  zoom: clamp(req.query.zoom, 1, 22, 15),
  limit: clamp(req.query.limit, 50, 1500, 1000)
}));
export const search = async (req, res) => res.json(await searchTerritorialGis(req.query.q));
export const resolveClave = async (req, res) => sendMaybe(res, await resolveTerritorialClave(req.query.clave));
export const lote = async (req, res) => sendMaybe(res, await getTerritoryLote(req.params.id));
export const catastroPunto = async (req, res) => sendMaybe(res, await getTerritoryCatastro(req.params.id));
export const catastroReport = async (_req, res) => res.json(await getTerritoryCatastroReport());
export const levantamientos = async (req, res) => res.json(await getLevantamientosBbox({
  bbox: parseBbox(req.query.bbox),
  limit: clamp(req.query.limit, 50, 1000, 500)
}));
export const levantamiento = async (req, res) => sendMaybe(res, await getTerritoryLevantamiento(req.params.id));
// Resumen del cruce lote–clave; `calculado: false` si todavía no se corrió el script.
export const cruceResumen = async (_req, res) => {
  const resumen = await getCruceLoteClave();
  res.json(resumen ? { calculado: true, ...resumen } : { calculado: false });
};
// GeoJSON de la muestra para revisar en QGIS (solo quien puede exportar).
export const cruceMuestra = async (req, res) => {
  if (!getGisPermissions(req.authUser).includes("export")) return res.status(403).json({ message: "Tu rol no puede exportar capas." });
  const geojson = await getMuestraCruceLoteClave(clamp(req.query.total, 10, 500, 100));
  if (!geojson) return res.status(404).json({ message: "El cruce lote–clave todavía no se ha calculado." });
  res.setHeader("Content-Type", "application/geo+json; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="muestra_cruce_lote_clave.geojson"');
  return res.send(JSON.stringify(geojson));
};
