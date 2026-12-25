import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../components/Icon";
import { getMapPointTypeLabel } from "../../utils/mapField";
import LoteTerritorialDrawer from "./components/LoteTerritorialDrawer";
import { useSalida } from "../impresion/useSalida";
import { createSigApi } from "./services/sigApi";
import CruceLoteClave from "./components/CruceLoteClave";
import { emptyFeatureCollection, geometryBounds } from "./utils/sigGeojson";
import { loteLineWidth } from "./utils/sigZoomRules";
import { fuentePuntoTexto, money } from "./utils/loteTerritorial";
import "./sigTerritorial.css";

const TABS = [["mapa", "Mapa"], ["barrios", "Barrios"], ["analisis", "Análisis"], ["reportes", "Reportes"]];
const LAYER_GROUPS = [
  ["Territorio", [["barrios", "Barrios", 0], ["manzanas", "Manzanas", 14], ["quebradas", "Quebradas", 12]]],
  ["Catastro", [["lotes", "Lotes", 14], ["numeros", "Números de lote", 17], ["abonados", "Abonados", 13]]],
  ["Trabajo de campo", [["levantamientos", "Levantamientos", 15]]]
];
const initialCenter = [-87.1908, 13.3003];
const VALIDATION_STATUS = {
  approved: { label: "Aprobado", color: "#18a689" },
  corrected: { label: "Corregido", color: "#2bc6df" },
  needs_correction: { label: "Necesita corrección", color: "#9a5a06" },
  pending: { label: "Pendiente", color: "#597087" }
};
const GPS_ACCURACY_LABEL = { excelente: "Excelente", buena: "Buena", aceptable: "Aceptable", baja: "Baja", deficiente: "Deficiente", sin_dato: "Sin dato" };
const isGisReady = (health) => Boolean(health?.ready);
const collectionFromRows = (rows = [], geometryKey = "geometry") => ({
  type: "FeatureCollection",
  features: rows.filter((row) => row?.[geometryKey]).map((row) => ({
    type: "Feature",
    id: row.id,
    properties: Object.fromEntries(Object.entries(row).filter(([key]) => key !== geometryKey)),
    geometry: row[geometryKey]
  }))
});
const bboxFromMap = (map) => {
  const b = map.getBounds();
  return [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()].map((value) => Number(value.toFixed(6)));
};

function SigOfflineState({ health, datasets = [] }) {
  const checking = health == null;
  const configured = Boolean(health?.configured);
  // Si no se pudo preguntar el estado (sin red o sin permiso), no se culpa a la configuración.
  const unreachable = Boolean(health?.unreachable);
  return (
    <section className="sig-offline" role="status">
      <div>
        <span className="cl-kicker">Estado GIS</span>
        <h2>{checking ? "Verificando conexión GIS" : unreachable ? "No se pudo consultar el SIG" : configured ? "PostGIS no responde" : "GIS_DATABASE_URL pendiente"}</h2>
        <p>{checking ? "Consultando el estado de la base territorial." : unreachable ? `${health.message || "Sin respuesta del servidor."} Vuelve a abrir la pantalla en un momento.` : configured ? "La base territorial está configurada, pero no se pudo consultar en este momento." : "Conecta la base GIS para activar mapa, búsqueda, barrios y catastro."}</p>
      </div>
      <div className="sig-offline-metrics" aria-label="Capas esperadas">
        <span><strong>{datasets.length}</strong> capas previstas</span>
        <span><strong>EPSG:32616</strong> territorio</span>
        <span><strong>EPSG:4326</strong> GPS</span>
      </div>
    </section>
  );
}

function SigSearch({ api, onPick }) {
  const searchRef = useRef(null);
  const [query, setQuery] = useState("");
  const [result, setResult] = useState(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const text = query.trim();
    if (text.length < 2) {
      setResult(null);
      setOpen(false);
      return;
    }
    const timer = setTimeout(() => api.search(text).then((next) => {
      setResult(next);
      setOpen(Boolean(next?.groups?.length));
    }).catch(() => {
      setResult(null);
      setOpen(false);
    }), 250);
    return () => clearTimeout(timer);
  }, [api, query]);

  useEffect(() => {
    const closeIfOutside = (event) => {
      if (!searchRef.current?.contains(event.target)) setOpen(false);
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("pointerdown", closeIfOutside);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeIfOutside);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  const pick = (item) => {
    setOpen(false);
    setResult(null);
    setQuery("");
    onPick(item);
  };

  return (
    <div className="sig-search" ref={searchRef}>
      <label>
        <Icon name="search" />
        <input aria-label="Buscar en el territorio" type="search" value={query} onFocus={() => result?.groups?.length && setOpen(true)} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar clave, abonado o barrio…" />
      </label>
      {open && result?.groups?.length ? (
        <div className="sig-search-results">
          {result.groups.map((group) => (
            <section key={group.key}>
              <strong>{group.key}</strong>
              {group.items.map((item) => (
                <button key={`${item.type}-${item.id}`} type="button" onClick={() => pick(item)}>
                  <span>{item.label}</span>
                  <small>{item.detail || item.type}</small>
                </button>
              ))}
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}

const mapContainsBbox = (map, bbox) => {
  const bounds = map.getBounds();
  return bounds.contains([bbox[0], bbox[1]]) && bounds.contains([bbox[2], bbox[3]]);
};

function SigMap({ api, selected, onSelect, focusRequest, onFocusConsumed, showAlert }) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const barriosRef = useRef(emptyFeatureCollection);
  const selectedRef = useRef(null);
  const refreshRef = useRef(() => {});
  const loteCacheRef = useRef(new Map());
  const loteRequestRef = useRef(0);
  const [zoom, setZoom] = useState(12);
  const { salir, ocupado } = useSalida();
  const [ready, setReady] = useState(false);
  const [layersOpen, setLayersOpen] = useState(false);
  const [layers, setLayers] = useState({ barrios: true, lotes: true, abonados: true, levantamientos: false });

  const loadLote = useCallback(async (id, fallback = {}) => {
    const key = Number(id);
    const requestId = ++loteRequestRef.current;
    const cached = loteCacheRef.current.get(key);
    onSelect({ type: "lote", data: cached || { ...fallback, id: key }, loading: !cached, error: "" });
    if (cached) return;
    try {
      const detail = await api.lote(key);
      loteCacheRef.current.set(key, detail);
      if (requestId === loteRequestRef.current) onSelect({ type: "lote", data: detail, loading: false, error: "" });
    } catch (error) {
      if (requestId === loteRequestRef.current) onSelect({ type: "lote", data: { ...fallback, id: key }, loading: false, error: error.message });
    }
  }, [api, onSelect]);

  const refreshBboxLayers = useCallback(async () => {
    const map = mapRef.current;
    if (!map?.isStyleLoaded()) return;
    const currentZoom = Number(map.getZoom().toFixed(1));
    const bbox = bboxFromMap(map);
    if (layers.lotes && currentZoom >= 14) {
      const lotes = await api.lotes({ bbox });
      map.getSource("lotes")?.setData(lotes);
      if (selectedRef.current?.type === "lote") map.setFeatureState({ source: "lotes", id: selectedRef.current.data?.id }, { selected: true });
    } else {
      map.getSource("lotes")?.setData(emptyFeatureCollection);
    }
    if (layers.abonados && currentZoom >= 13) {
      const catastro = await api.catastro({ bbox, zoom: currentZoom });
      map.getSource("catastro")?.setData(catastro);
    } else {
      map.getSource("catastro")?.setData(emptyFeatureCollection);
    }
    if (layers.levantamientos && currentZoom >= 15) {
      const levantamientos = await api.levantamientos({ bbox });
      map.getSource("levantamientos")?.setData(levantamientos);
    } else {
      map.getSource("levantamientos")?.setData(emptyFeatureCollection);
    }
  }, [api, layers]);

  useEffect(() => {
    refreshRef.current = refreshBboxLayers;
  }, [refreshBboxLayers]);

  useEffect(() => {
    let cancelled = false;
    let cleanup = () => {};
    (async () => {
      const maplibre = await import("maplibre-gl");
      await import("maplibre-gl/dist/maplibre-gl.css");
      if (cancelled || !containerRef.current || mapRef.current) return;

      const map = new maplibre.Map({
        container: containerRef.current,
        center: initialCenter,
        zoom,
        style: {
          version: 8,
          sources: {
            osm: { type: "raster", tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"], tileSize: 256, attribution: "OpenStreetMap" }
          },
          layers: [{ id: "osm", type: "raster", source: "osm" }]
        }
      });

      map.addControl(new maplibre.NavigationControl({ visualizePitch: true }), "top-right");
      map.on("zoomend", () => setZoom(Number(map.getZoom().toFixed(1))));
      map.on("moveend", () => refreshRef.current().catch(() => {}));
      map.on("load", async () => {
        const barrios = await api.barriosGeoJson();
        if (cancelled) return;
        barriosRef.current = barrios;
        map.addSource("barrios", { type: "geojson", data: barrios });
        map.addSource("manzanas", { type: "geojson", data: emptyFeatureCollection });
        map.addSource("quebradas", { type: "geojson", data: emptyFeatureCollection });
        map.addSource("lotes", { type: "geojson", data: emptyFeatureCollection });
        map.addSource("catastro", { type: "geojson", data: emptyFeatureCollection });
        map.addSource("levantamientos", { type: "geojson", data: emptyFeatureCollection });
        map.addLayer({ id: "barrios-fill", type: "fill", source: "barrios", paint: { "fill-color": ["case", ["boolean", ["feature-state", "selected"], false], "#1465d9", "#18a689"], "fill-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.38, 0.16] } });
        map.addLayer({ id: "barrios-line", type: "line", source: "barrios", paint: { "line-color": ["case", ["boolean", ["feature-state", "selected"], false], "#0b3f73", "#127b62"], "line-width": ["case", ["boolean", ["feature-state", "selected"], false], 3, 1.4] } });
        map.addLayer({ id: "barrios-label", type: "symbol", source: "barrios", minzoom: 11, maxzoom: 15, layout: { "text-field": ["coalesce", ["get", "nombre"], ""], "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 14, 12], "text-transform": "uppercase" }, paint: { "text-color": "#0b3f73", "text-halo-color": "#fff", "text-halo-width": 1.4 } });
        map.addLayer({ id: "quebradas-line", type: "line", source: "quebradas", minzoom: 12, paint: { "line-color": "#2bc6df", "line-opacity": 0.75, "line-width": ["interpolate", ["linear"], ["zoom"], 12, 1, 17, 2.4] } });
        map.addLayer({ id: "manzanas-fill", type: "fill", source: "manzanas", minzoom: 14, paint: { "fill-color": "#f2b64a", "fill-opacity": 0.05 } });
        map.addLayer({ id: "manzanas-line", type: "line", source: "manzanas", minzoom: 14, paint: { "line-color": "#9a5a06", "line-opacity": 0.3, "line-width": ["interpolate", ["linear"], ["zoom"], 14, 0.45, 18, 0.9] } });
        map.addLayer({ id: "manzanas-label", type: "symbol", source: "manzanas", minzoom: 16, layout: { "text-field": ["coalesce", ["get", "numero"], ""], "text-size": 10 }, paint: { "text-color": "#9a5a06", "text-halo-color": "#fff", "text-halo-width": 1 } });
        map.addLayer({ id: "lotes-fill", type: "fill", source: "lotes", minzoom: 14, paint: { "fill-color": ["case", ["boolean", ["feature-state", "selected"], false], "#f2b64a", "#315bff"], "fill-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.36, 0.08] } });
        map.addLayer({ id: "lotes-line", type: "line", source: "lotes", minzoom: 14, paint: { "line-color": ["case", ["boolean", ["feature-state", "selected"], false], "#0b3f73", "#315bff"], "line-opacity": ["case", ["boolean", ["feature-state", "selected"], false], 0.92, 0.5], "line-width": loteLineWidth } });
        map.addLayer({ id: "numeros-lote", type: "symbol", source: "lotes", minzoom: 17, layout: { "text-field": ["coalesce", ["get", "numero_lote"], ""], "text-size": 11 }, paint: { "text-color": "#0b3f73", "text-halo-color": "#fff", "text-halo-width": 1 } });
        map.addLayer({ id: "catastro-clusters", type: "circle", source: "catastro", filter: ["==", ["get", "cluster"], true], paint: { "circle-color": "#1465d9", "circle-radius": ["interpolate", ["linear"], ["get", "total"], 1, 8, 25, 11, 100, 15, 500, 21], "circle-opacity": 0.68, "circle-stroke-color": "#fff", "circle-stroke-width": 2 } });
        map.addLayer({ id: "catastro-cluster-count", type: "symbol", source: "catastro", filter: ["==", ["get", "cluster"], true], layout: { "text-field": ["to-string", ["get", "total"]], "text-size": 11 }, paint: { "text-color": "#fff", "text-halo-color": "#0b3f73", "text-halo-width": 0.4 } });
        map.addLayer({ id: "catastro-points", type: "circle", source: "catastro", filter: ["!=", ["get", "cluster"], true], minzoom: 17, paint: { "circle-color": "#315bff", "circle-radius": 4.5, "circle-stroke-color": "#fff", "circle-stroke-width": 1.4 } });
        map.addLayer({ id: "levantamientos-halo", type: "circle", source: "levantamientos", minzoom: 15, paint: {
          "circle-radius": ["match", ["get", "gps_accuracy"], "excelente", 6, "buena", 6, "aceptable", 10, 15],
          "circle-opacity": ["match", ["get", "gps_accuracy"], "excelente", 0.12, "buena", 0.12, "aceptable", 0.16, 0.22],
          "circle-color": "#0b3f73"
        } });
        map.addLayer({ id: "levantamientos-points", type: "circle", source: "levantamientos", minzoom: 15, paint: {
          "circle-radius": 5,
          "circle-color": ["match", ["get", "validation_status"], "approved", "#18a689", "corrected", "#2bc6df", "needs_correction", "#9a5a06", "#597087"],
          "circle-stroke-color": "#fff",
          "circle-stroke-width": 1.4
        } });

        const [manzanas, quebradas] = await Promise.all([api.manzanas().catch(() => []), api.quebradas().catch(() => [])]);
        if (!cancelled) {
          map.getSource("manzanas")?.setData(collectionFromRows(manzanas));
          map.getSource("quebradas")?.setData(collectionFromRows(quebradas));
        }

        map.on("click", "barrios-fill", (event) => event.features?.[0]?.properties?.id && onSelect({ type: "barrio", data: event.features[0].properties }));
        map.on("click", "lotes-fill", (event) => event.features?.[0]?.properties?.id && loadLote(event.features[0].properties.id, event.features[0].properties));
        map.on("click", "catastro-clusters", (event) => map.easeTo({ center: event.lngLat, zoom: Math.min(map.getZoom() + 2, 17), duration: 450 }));
        map.on("click", "catastro-points", async (event) => event.features?.[0]?.properties?.id && onSelect({ type: "catastro", data: await api.catastroPunto(event.features[0].properties.id) }));
        map.on("click", "levantamientos-points", async (event) => event.features?.[0]?.properties?.id && onSelect({ type: "levantamiento", data: await api.levantamiento(event.features[0].properties.id) }));
        ["barrios-fill", "lotes-fill", "catastro-clusters", "catastro-points", "levantamientos-points"].forEach((id) => {
          map.on("mouseenter", id, () => { map.getCanvas().style.cursor = "pointer"; });
          map.on("mouseleave", id, () => { map.getCanvas().style.cursor = ""; });
        });
        setReady(true);
        refreshRef.current().catch(() => {});
      });
      mapRef.current = map;
      const observer = new ResizeObserver(() => map.resize());
      observer.observe(containerRef.current);
      cleanup = () => { observer.disconnect(); map.remove(); };
    })();
    return () => {
      cancelled = true;
      cleanup();
      mapRef.current = null;
    };
  }, [api, loadLote, onSelect]);

  useEffect(() => { refreshBboxLayers().catch(() => {}); }, [refreshBboxLayers]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const groups = {
      barrios: ["barrios-fill", "barrios-line", "barrios-label"],
      manzanas: ["manzanas-fill", "manzanas-line", "manzanas-label"],
      quebradas: ["quebradas-line"],
      lotes: ["lotes-fill", "lotes-line"],
      numeros: ["numeros-lote"],
      abonados: ["catastro-clusters", "catastro-cluster-count", "catastro-points"],
      levantamientos: ["levantamientos-halo", "levantamientos-points"]
    };
    Object.entries(groups).forEach(([key, ids]) => ids.forEach((id) => {
      if (map.getLayer(id)) map.setLayoutProperty(id, "visibility", layers[key] ? "visible" : "none");
    }));
  }, [layers, ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    for (const feature of barriosRef.current.features) {
      map.setFeatureState({ source: "barrios", id: feature.id }, { selected: selected?.type === "barrio" && feature.properties.id === selected.data?.id });
    }
    if (selectedRef.current?.type === "lote" && selectedRef.current.data?.id !== selected?.data?.id) {
      map.setFeatureState({ source: "lotes", id: selectedRef.current.data.id }, { selected: false });
    }
    selectedRef.current = selected;
    if (selected?.type === "lote" && selected.data?.id) map.setFeatureState({ source: "lotes", id: selected.data.id }, { selected: true });
    const barrioFeature = selected?.type === "barrio" ? barriosRef.current.features.find((item) => item.properties.id === selected.data?.id) : null;
    if (barrioFeature) map.fitBounds(geometryBounds(barrioFeature.geometry), { padding: 56, duration: 650 });
    if (selected?.data?.bbox && !mapContainsBbox(map, selected.data.bbox)) map.fitBounds(selected.data.bbox, { padding: 72, duration: 650 });

    if (selected?.type === "catastro" && Array.isArray(selected.data?.lnglat)) {
      const [lng, lat] = selected.data.lnglat.map(Number);
      if (Number.isFinite(lng) && Number.isFinite(lat)) map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 18), duration: 650 });
    }
    if (selected?.type === "levantamiento") {
      const lng = Number(selected.data?.longitude);
      const lat = Number(selected.data?.latitude);
      if (Number.isFinite(lng) && Number.isFinite(lat)) map.flyTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 18), duration: 650 });
    }
  }, [ready, selected]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready || !focusRequest) return;
    if (focusRequest.buscarClave) {
      let vigente = true;
      (async () => {
        try {
          const match = await api.resolveClave(focusRequest.buscarClave);
          if (!vigente) return;
          if (match.type === "lote") await loadLote(match.id);
          else if (match.type === "catastro") {
            const data = await api.catastroPunto(match.id);
            if (vigente) onSelect({ type: "catastro", data });
          } else showAlert?.("La clave no tiene ubicación registrada.");
        } catch { if (vigente) showAlert?.("No se pudo localizar la clave en el mapa."); }
        finally { if (vigente) onFocusConsumed?.(); }
      })();
      return () => { vigente = false; };
    }
    setLayers((prev) => ({ ...prev, levantamientos: true }));
    if (Number.isFinite(focusRequest.longitude) && Number.isFinite(focusRequest.latitude)) {
      map.flyTo({ center: [focusRequest.longitude, focusRequest.latitude], zoom: Math.max(map.getZoom(), 17), duration: 650 });
    }
    (async () => {
      if (focusRequest.pointId) {
        try {
          const data = await api.levantamiento(focusRequest.pointId);
          if (data) onSelect({ type: "levantamiento", data });
        } catch { /* ignore */ }
      }
      onFocusConsumed?.();
    })();
  }, [focusRequest, ready]);

  // La imagen se toma dentro del cuadro en que el mapa se dibuja: después el lienzo queda vacío.
  const printMap = () => salir("imprimir", async () => {
    const map = mapRef.current;
    if (!map) throw new Error("El mapa todavía no está listo.");
    const { hojaMapa } = await import("./loteHoja");
    const src = await new Promise((listo) => { map.once("render", () => listo(map.getCanvas().toDataURL("image/jpeg", 0.92))); map.triggerRepaint(); });
    const { width, height } = map.getCanvas(), { lat, lng } = map.getCenter();
    const capas = LAYER_GROUPS.flatMap(([, items]) => items).filter(([key, , minZoom]) => layers[key] && zoom >= minZoom).map(([, label]) => label);
    return hojaMapa({ imagen: { src, ancho: width, alto: height }, capas, centro: `${lat.toFixed(5)}, ${lng.toFixed(5)}` });
  });

  return (
    <section className={`sig-map-shell ${layersOpen ? "is-layers-open" : ""}`}>
      <aside className="sig-layer-panel" id="sig-layers" aria-label="Capas del mapa">
        <div className="sig-layer-heading"><h3>Capas del mapa</h3><span>{Object.values(layers).filter(Boolean).length} activas</span></div>
        <p className="sig-layer-intro">Elige qué información explorar.</p>
        {LAYER_GROUPS.map(([group, items]) => (
          <details key={group} open>
            <summary>{group}</summary>
            {items.map(([key, label, minZoom]) => (
              <label key={key} className={layers[key] ? "is-selected" : ""}>
                <input type="checkbox" checked={Boolean(layers[key])} onChange={(event) => setLayers((prev) => ({ ...prev, [key]: event.target.checked }))} />
                <span>{label}<small>{zoom < minZoom ? `Acércate a zoom ${minZoom}` : "Disponible en esta escala"}</small></span>
              </label>
            ))}
          </details>
        ))}
        <p className="sig-layer-tip"><Icon name="map" /> Selecciona un elemento del mapa para consultar su ficha.</p>
      </aside>
      <div className="sig-map-stage">
        <div className="sig-toolbar">
          <button className="sig-layers-toggle" type="button" aria-expanded={layersOpen} aria-controls="sig-layers" onClick={() => setLayersOpen(!layersOpen)}><Icon name="filter" /> Capas</button>
          <SigSearch api={api} onPick={async (item) => {
            if (item.type === "barrio") onSelect({ type: "barrio", data: { id: item.id, nombre: item.label, clave: item.detail } });
            if (item.type === "lote") loadLote(item.id, { id: item.id, numero_lote: item.label, clave_catastral: item.detail });
            if (item.type === "abonado") onSelect({ type: "catastro", data: await api.catastroPunto(item.id) });
            if (item.type === "padron") {
              try {
                const match = await api.resolveClave(item.id);
                if (match.type === "lote") loadLote(match.id);
                if (match.type === "catastro") onSelect({ type: "catastro", data: await api.catastroPunto(match.id) });
              } catch (error) {
                showAlert?.(`${item.label}: sin punto georreferenciado en el mapa todavia.`);
              }
            }
          }} />
          <button type="button" title="Volver a la vista de Choluteca" onClick={() => mapRef.current?.flyTo({ center: initialCenter, zoom: 12 })}><Icon name="map" /> <span>Vista inicial</span></button>
          <button type="button" onClick={printMap} disabled={Boolean(ocupado)}><Icon name="print" /> Imprimir</button>
        </div>
        <div ref={containerRef} className="sig-map" />
        <div className="sig-map-legend" aria-label="Leyenda del mapa">
          {layers.barrios ? <span><i className="is-barrio" />Barrios</span> : null}
          {layers.manzanas ? <span><i className="is-manzana" />Manzanas</span> : null}
          {layers.quebradas ? <span><i className="is-quebrada" />Quebradas</span> : null}
          {layers.lotes ? <span><i className="is-lote" />Lotes</span> : null}
          {layers.abonados ? <span><i className="is-abonado" />Abonados</span> : null}
          {layers.levantamientos ? <span><i className="is-levantamiento" />Levantamientos</span> : null}
        </div>
        <footer>
          <span>Zoom {zoom}</span>
          <span>UTM 16N · EPSG:32616</span>
          <span role="status">{ready ? "Cartografía lista" : "Cargando cartografía…"}</span>
        </footer>
      </div>
    </section>
  );
}

function Drawer({ selected, summary, session, onClose, onOpenFieldValidation, onCreateInspection, onOpenFicha }) {
  if (!selected) return null;
  const data = selected.data || {};

  if (selected.type === "lote") {
    return (
      <LoteTerritorialDrawer
        data={data}
        loading={selected.loading}
        error={selected.error}
        session={session}
        onClose={onClose}
        onCreateInspection={onCreateInspection}
        onOpenFicha={onOpenFicha}
        onOpenFieldValidation={onOpenFieldValidation}
      />
    );
  }

  if (selected.type === "levantamiento") {
    const status = VALIDATION_STATUS[data.validation_status] || VALIDATION_STATUS.pending;
    const geo = data.barrio_geografico;
    const match = data.barrio_coincide;
    const matchGlyph = match === true ? "✓" : match === false ? "⚠" : "—";
    const matchClass = match === true ? "is-match" : match === false ? "is-mismatch" : "is-unknown";
    return (
      <aside className="sig-drawer">
        <button type="button" onClick={onClose}>Cerrar</button>
        <span>levantamiento</span>
        <h2>{getMapPointTypeLabel(data.point_type)}</h2>
        <span className="sig-status-pill"><i style={{ background: status.color }} />{status.label}</span>

        <div className="sig-accuracy-row">
          <span className="sig-halo" data-bucket={data.gps_accuracy} />
          <span className="sig-mono">{data.accuracy_meters ? `${data.accuracy_meters} m` : "Sin dato"}</span>
          <small>{GPS_ACCURACY_LABEL[data.gps_accuracy] || "Sin dato"}</small>
        </div>

        <div className="sig-verify">
          <p className="sig-verify-title">Coincidencia territorial</p>
          <div className="sig-verify-row">
            <div className="sig-verify-chip">
              <small>Declarado</small>
              <strong>{data.barrio_declarado?.label || "Sin dato"}</strong>
            </div>
            <span className={`sig-verify-glyph ${matchClass}`}>{matchGlyph}</span>
            <div className="sig-verify-chip">
              <small>Geográfico</small>
              <strong>{geo ? `${geo.clave || "--"} · ${geo.nombre}` : "Sin PostGIS"}</strong>
            </div>
          </div>
        </div>

        <dl>
          <div><dt>Manzana geográfica</dt><dd>{data.manzana_geografico?.numero || "Sin dato"}</dd></div>
          <div><dt>Lote geográfico</dt><dd>{data.lote_geografico?.numero_lote || "Sin dato"}</dd></div>
          <div><dt>Referencia</dt><dd>{data.reference_note || data.description || "Sin dato"}</dd></div>
        </dl>
        <div className="sig-drawer-actions">
          <button type="button" onClick={() => onOpenFieldValidation?.({ pointId: data.id })}>Ver en Control Territorial</button>
        </div>
      </aside>
    );
  }

  const padron = data.abonado_actual;
  const title = selected.type === "lote" ? `Lote ${data.numero_lote || data.id}` : selected.type === "catastro" ? data.inquilino || data.abonado || data.clave_catastral : data.nombre || "Sin nombre";
  return (
    <aside className="sig-drawer">
      <button type="button" onClick={onClose}>Cerrar</button>
      <span>{selected.type}</span>
      <h2>{title}</h2>
      <dl>
        <div><dt>Barrio</dt><dd>{data.barrio || data.nombre || "Sin dato"} {data.barrio_clave ? `· ${data.barrio_clave}` : ""}</dd></div>
        <div><dt>Manzana</dt><dd>{data.manzana || summary?.manzanas || "Sin dato"}</dd></div>
        <div><dt>Lote</dt><dd>{data.numero_lote ? `${data.numero_lote}${data.lote_fuente && data.lote_fuente !== "dentro" ? ` · ${fuentePuntoTexto({ fuente: data.lote_fuente, distancia_m: data.lote_distancia_m })}` : ""}` : "Sin dato"}</dd></div>
        <div><dt>Clave</dt><dd>{data.catastro_clave || data.clave_catastral || data.clave || "Sin clave"}</dd></div>
        <div><dt>Abonado FoxPro</dt><dd>{padron?.nombre || padron?.inquilino || "Sin cruce"}</dd></div>
        <div><dt>Servicios</dt><dd>{padron?.servicios ? Object.entries(padron.servicios).filter(([, v]) => v === "S").map(([k]) => k).join(", ") || "Sin activos" : "Sin dato"}</dd></div>
        <div><dt>Mora</dt><dd>{padron?.mora ? money(padron.mora.total) : money(padron?.total)}</dd></div>
        <div><dt>Control Territorial</dt><dd>{data.puntos_control?.length ?? 0}</dd></div>
        <div><dt>Inspecciones</dt><dd>{data.inspecciones?.length ?? 0}</dd></div>
      </dl>
      <div className="sig-drawer-actions">
        <button type="button">Ver ficha</button>
        <button type="button">Crear inspección</button>
        <button type="button" disabled={!data.puntos_control?.length} onClick={() => onOpenFieldValidation?.(data.puntos_control?.length === 1 ? { pointId: data.puntos_control[0].id } : {})}>Ver levantamientos</button>
      </div>
    </aside>
  );
}

export default function SigTerritorialWorkspace({ apiFetch, session, showAlert, focusRequest, onFocusConsumed, onOpenFieldValidation, onCreateInspection, onOpenFicha }) {
  const api = useMemo(() => createSigApi(apiFetch), [apiFetch]);
  const [tab, setTab] = useState("mapa");
  const [config, setConfig] = useState(null);
  const [health, setHealth] = useState(null);
  const [barrios, setBarrios] = useState([]);
  const [report, setReport] = useState(null);
  const [catastroReport, setCatastroReport] = useState(null);
  const [selected, setSelected] = useState(null);
  const [summary, setSummary] = useState(null);
  const ready = isGisReady(health);

  useEffect(() => {
    let cancelled = false;
    api.config().then((nextConfig) => !cancelled && setConfig(nextConfig)).catch((error) => showAlert?.(error.message));
    api.health().then(async (nextHealth) => {
      if (cancelled) return;
      setHealth(nextHealth);
      if (!isGisReady(nextHealth)) {
        setBarrios([]);
        setReport(null);
        setCatastroReport(null);
        return;
      }
      const [nextBarrios, nextReport, nextCatastroReport] = await Promise.all([
        api.barrios().catch(() => []),
        api.barrioReport().catch(() => null),
        api.catastroReport().catch(() => null)
      ]);
      if (!cancelled) {
        setBarrios(nextBarrios);
        setReport(nextReport);
        setCatastroReport(nextCatastroReport);
      }
    }).catch((error) => { if (!cancelled) setHealth({ configured: false, ready: false, unreachable: true, message: error.message }); });
    return () => { cancelled = true; };
  }, [api, showAlert]);

  useEffect(() => {
    if (selected?.type !== "barrio" || !selected.data?.id) {
      setSummary(null);
      return;
    }
    api.barrioSummary(selected.data.id).then(setSummary).catch(() => setSummary(null));
  }, [api, selected]);

  useEffect(() => {
    if (focusRequest) setTab("mapa");
  }, [focusRequest]);

  useEffect(() => {
    const close = (event) => {
      if (event.key === "Escape") setSelected(null);
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, []);

  return (
    <main className="sig-workspace">
      <header className="sig-header">
        <div>
          <span className="cl-kicker">Control Aguas</span>
          <h1>SIG Territorial</h1>
          <p>Consulta barrios, lotes y abonados en el mapa.</p>
        </div>
        <div className={`sig-status ${ready ? "is-ready" : ""}`}>
          <i />
          <span>{health == null ? "Conectando…" : ready ? "Conexión territorial activa" : "Conexión territorial no disponible"}</span>
        </div>
      </header>

      <nav className="sig-tabs" aria-label="Vistas SIG Territorial">
        {TABS.map(([key, label]) => <button key={key} type="button" aria-current={tab === key ? "page" : undefined} className={tab === key ? "is-active" : ""} onClick={() => setTab(key)}><Icon name={{ mapa: "map", barrios: "home", analisis: "activity", reportes: "records" }[key]} />{label}</button>)}
      </nav>

      {tab === "mapa" ? (
        ready ? <>
          <SigMap api={api} selected={selected} onSelect={setSelected} focusRequest={focusRequest} onFocusConsumed={onFocusConsumed} showAlert={showAlert} />
          <Drawer
            selected={selected}
            summary={summary}
            session={session}
            onClose={() => setSelected(null)}
            onOpenFieldValidation={onOpenFieldValidation}
            onCreateInspection={onCreateInspection}
            onOpenFicha={onOpenFicha}
          />
        </> : <SigOfflineState health={health} datasets={config?.datasets} />
      ) : tab === "barrios" ? (
        <section className="sig-placeholder">
          <h2>Barrios y catastro</h2>
          <div className="sig-report-strip">
            <span>{barrios.length.toLocaleString("es-HN")} barrios</span>
            <span>{catastroReport?.lotes?.toLocaleString("es-HN") || 0} lotes</span>
            <span>{catastroReport?.catastro_puntos?.toLocaleString("es-HN") || 0} abonados GIS</span>
            <span>Sin clave: {report?.sin_clave ?? 0}</span>
          </div>
          {!ready ? <p className="sig-empty-note">La conexión GIS no está activa. Cuando PostGIS responda, aquí aparecerá el listado de barrios para abrirlos en el mapa.</p> : null}
          <ul>
            {barrios.map((item) => (
              <li key={item.id}>
                <strong>{item.clave || "--"} · {item.nombre || "Sin nombre"}</strong>
                <button type="button" onClick={() => { setSelected({ type: "barrio", data: item }); setTab("mapa"); }}>Ver en mapa <Icon name="arrowRight" /></button>
              </li>
            ))}
          </ul>
        </section>
      ) : tab === "analisis" ? (
        <section className="sig-placeholder">
          <h2>Análisis de capas</h2>
          <CruceLoteClave api={api} puedeExportar={(config?.permissions || []).includes("export")} notify={showAlert} />
          <h3 className="sig-analisis-sub">Inventario de capas</h3>
          <p>Inventario técnico disponible para validar cobertura, geometría y referencia espacial.</p>
          <ul>
            {(config?.datasets || []).slice(0, 8).map((item) => (
              <li key={item.key}><strong>{item.layer}</strong><span>{item.count.toLocaleString("es-HN")} · {item.geometry} · EPSG:{item.srid}</span></li>
            ))}
          </ul>
        </section>
      ) : (
        <section className="sig-placeholder sig-report-empty">
          <h2>Reportes</h2>
          <p>Los reportes avanzados todavía no están habilitados.</p>
          <div className="sig-report-strip">
            <span>{(config?.datasets || []).length} capas catalogadas</span>
            <span>{ready ? "GIS listo" : "GIS pendiente"}</span>
            <span>Exportación por definir</span>
          </div>
        </section>
      )}
    </main>
  );
}
