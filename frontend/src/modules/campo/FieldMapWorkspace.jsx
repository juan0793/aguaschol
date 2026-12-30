import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronUp,
  Copy,
  Crosshair,
  Download,
  ExternalLink,
  Layers,
  LocateFixed,
  Map as MapIcon,
  Minus,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Trash2,
  Users,
  X
} from "lucide-react";
import { API_URL } from "../../config/api";
import { FieldMap, MapPrintDialog } from "../../app/lazyModules";
import { MapLoadBoundary } from "../../components/MapLoadBoundary";
import { MAP_POINT_LIST_STEP } from "../../constants/workspace";
import { formatCoordinate } from "../../utils/mapField";
import { formatDateTime, formatMapDiaryLabel } from "../../utils/datesAndBusiness";
import { getMapPointHousingUnits, getMapPointReferenceNote, getMapPointTechnicalDescription } from "../../utils/mapReport";
import { POINT_TYPE_ORDER, getPointTypeStyle } from "./pointTypes";
import { PointGlyph } from "./PointGlyph";
import { getOutboxSyncState, UNDO_WINDOW_MS, isOutboxId } from "./mapPointOutbox";
import { useGpsWatch } from "./useGpsWatch";
import OfflineZonesPanel from "./OfflineZonesPanel";
import GuiaSinSenal from "./GuiaSinSenal";
import { guiaSinSenalVista, marcarGuiaSinSenalVista } from "./guiaSinSenalPasos";
import SupervisionPanel from "./SupervisionPanel";
import { FILTRO_VACIO, claveTecnico, filtrarPuntos, hayFiltro, nombreTecnico, tecnicosDeJornada, textoHora, textoRangoHoras } from "./supervisionDatos";
import "./puntos-gps.css";
import "./supervision.css";

const LAST_TYPE_KEY = "aguaschol.campo.ultimoTipo";
// Administración entra en "Supervisar" (quién marcó qué y a qué hora); "Marcar" es la vista del técnico.
const MODO_KEY = "controlaguas.campo.modoAdmin";
const readModo = () => {
  try {
    return window.localStorage.getItem(MODO_KEY) === "marcar" ? "marcar" : "supervisar";
  } catch {
    return "supervisar";
  }
};
const esTelefono = () => typeof window !== "undefined" && Boolean(window.matchMedia?.("(pointer: coarse)").matches);
const ignoreDraftChange = () => {};
const readLastType = () => {
  try {
    const value = window.localStorage.getItem(LAST_TYPE_KEY);
    return POINT_TYPE_ORDER.includes(value) ? value : "caja_registro";
  } catch {
    return "caja_registro";
  }
};

const distanceMeters = (a, b) => {
  const rad = Math.PI / 180;
  const dLat = (b.latitude - a.latitude) * rad;
  const dLng = (b.longitude - a.longitude) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.latitude * rad) * Math.cos(b.latitude * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
};

const pointSummary = (point) =>
  [getMapPointReferenceNote(point), getMapPointTechnicalDescription(point)].filter(Boolean).join(" · ") || "Sin detalles todavía";

const GPS_LABELS = {
  apagado: "GPS apagado",
  buscando: "Buscando GPS…",
  esperando: "Esperando GPS…",
  "sin-permiso": "Sin permiso de GPS",
  "no-disponible": "Sin GPS",
  https: "GPS requiere HTTPS"
};

function PointStatus({ point }) {
  if (!point?.pending) return <span className="pg-status is-sent">Enviado</span>;
  if (point.outboxStatus === "rechazado") return <span className="pg-status is-rejected">Rechazado</span>;
  return <span className="pg-status is-pending">Por enviar</span>;
}

export default function FieldMapWorkspace({ model }) {
  const {
    activeMapDiaryDateKey,
    adjustMapDraftHousingUnits,
    archivedMapDiaryGroups,
    editingMapPointId,
    handleCopyCoordinates,
    handleDeleteMapPoint,
    handleDownloadMapReport,
    handleEditMapPoint,
    handleMapDraftChange,
    handleMarkPoint,
    handleOpenPointInMaps,
    handleSaveMapPoint,
    handleSelectMapPoint,
    hiddenMapPointCount,
    isAdmin,
    listedMapPoints,
    loadMapPoints,
    loadingMapPoints,
    mapDescriptionLookupStatus,
    mapDiaryGroups,
    mapDraft,
    mapFocusRequest,
    mapPointsForCanvas,
    openMapDiaryArchiveModal,
    outboxCount = 0,
    outboxOnline = true,
    outboxPoints = [],
    outboxProblem,
    outboxRejectedCount = 0,
    outboxSyncing,
    primaryMapDiaryGroups,
    resetMapDraft,
    savingMapPoint,
    selectedMapPoint,
    selectedMapPointId,
    setMapDiaryDateKey,
    setMapPointListLimit,
    setMapStatus,
    setShowMapPrintDialog,
    setWorkspaceView,
    showAlert,
    showMapPrintDialog,
    syncOutboxNow,
    userName = "",
    visibleMapPoints,
    workspaceView
  } = model;

  const rootRef = useRef(null);
  const mapApiRef = useRef(null);
  const reticleRef = useRef(null);
  const typeButtonRefs = useRef(new Map());
  const toastTimerRef = useRef(0);
  const [mapApi, setMapApi] = useState(null);
  const [aim, setAim] = useState(null);
  const [pointType, setPointType] = useState(readLastType);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [showZones, setShowZones] = useState(false);
  const [toast, setToast] = useState(null);
  const [flashId, setFlashId] = useState(null);
  const [marking, setMarking] = useState(false);
  // Sin señal y sin zona guardada el mapa sale gris: el técnico no ve dónde está la mira.
  const [baseLayer, setBaseLayer] = useState(false);
  // La mira la movió el técnico con el dedo (si no, sigue al GPS).
  const [manualAim, setManualAim] = useState(false);
  const [modo, setModoState] = useState(readModo);
  const supervising = Boolean(isAdmin) && modo === "supervisar";
  const setModo = (next) => {
    setModoState(next);
    try {
      window.localStorage.setItem(MODO_KEY, next);
    } catch {
      // Sin almacenamiento: solo no se recuerda.
    }
  };
  const [filtro, setFiltro] = useState(FILTRO_VACIO);
  // Cada jornada empieza sin filtro.
  useEffect(() => setFiltro(FILTRO_VACIO), [activeMapDiaryDateKey]);

  // La primera vez que se abre Puntos GPS en un celular sale la guía de trabajo sin señal.
  const [showGuia, setShowGuia] = useState(() => esTelefono() && !guiaSinSenalVista());
  const closeGuia = useCallback(() => {
    marcarGuiaSinSenalVista();
    setShowGuia(false);
  }, []);

  const gps = useGpsWatch();
  const { locate: startGps } = gps;

  // En el teléfono el GPS se enciende al abrir la pantalla: sin datos móviles tarda
  // en ubicar y conviene que empiece cuanto antes. Con la guía abierta espera a que
  // se cierre, para que el permiso de ubicación no salga encima de la guía.
  useEffect(() => {
    if (!showGuia && esTelefono()) startGps();
  }, [startGps, showGuia]);

  // La mira sigue al GPS, salvo que el técnico la haya puesto a mano sobre calles visibles.
  const followGps = !(manualAim && baseLayer);
  const fixLat = gps.status === "activo" ? gps.fix?.latitude : undefined;
  const fixLng = gps.status === "activo" ? gps.fix?.longitude : undefined;
  useEffect(() => {
    if (!mapApi || !followGps || !Number.isFinite(fixLat) || !Number.isFinite(fixLng)) return;
    if (mapApi.getZoom() < 17) mapApi.flyTo(fixLat, fixLng, 19);
    else mapApi.panTo(fixLat, fixLng);
  }, [mapApi, followGps, fixLat, fixLng]);

  // El visor ocupa el alto que queda debajo de la barra de la app.
  useEffect(() => {
    const element = rootRef.current;
    if (!element) return undefined;
    const fit = () => {
      const top = document.querySelector(".app-chrome")?.getBoundingClientRect().bottom ?? 0;
      element.style.setProperty("--pg-top", `${Math.max(0, Math.round(top))}px`);
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);

  useEffect(() => () => window.clearTimeout(toastTimerRef.current), []);

  const handleReady = useCallback((api) => {
    mapApiRef.current = api;
    setMapApi(api);
  }, []);

  const handleAim = useCallback((next) => setAim(next), []);
  const handleUserAim = useCallback(() => setManualAim(true), []);

  // Abrir un punto de la lista lleva el mapa ahí: el GPS no debe arrastrarlo de vuelta.
  const firstFocusRef = useRef(mapFocusRequest);
  useEffect(() => {
    if (mapFocusRequest && mapFocusRequest !== firstFocusRef.current) setManualAim(true);
  }, [mapFocusRequest]);

  const chooseType = (type) => {
    setPointType(type);
    try {
      window.localStorage.setItem(LAST_TYPE_KEY, type);
    } catch {
      // Sin almacenamiento: solo no se recuerda.
    }
  };

  const handleTypeKeyDown = (event, type) => {
    const currentIndex = POINT_TYPE_ORDER.indexOf(type);
    const nextIndex = {
      ArrowRight: (currentIndex + 1) % POINT_TYPE_ORDER.length,
      ArrowDown: (currentIndex + 1) % POINT_TYPE_ORDER.length,
      ArrowLeft: (currentIndex - 1 + POINT_TYPE_ORDER.length) % POINT_TYPE_ORDER.length,
      ArrowUp: (currentIndex - 1 + POINT_TYPE_ORDER.length) % POINT_TYPE_ORDER.length,
      Home: 0,
      End: POINT_TYPE_ORDER.length - 1
    }[event.key];
    if (nextIndex === undefined) return;
    event.preventDefault();
    const nextType = POINT_TYPE_ORDER[nextIndex];
    chooseType(nextType);
    typeButtonRefs.current.get(nextType)?.focus({ preventScroll: true });
  };

  const locate = () => {
    setManualAim(false);
    if (gps.fix && gps.status === "activo") {
      mapApi?.flyTo(gps.fix.latitude, gps.fix.longitude, Math.max(19, mapApi.getZoom()));
      return;
    }
    gps.locate();
  };

  // La precisión del GPS solo vale si la mira está donde el GPS dice que está el técnico.
  const activeFix = gps.status === "activo" ? gps.fix : null;
  const nearFix = Boolean(activeFix && aim && distanceMeters(aim, activeFix) <= Math.max(15, activeFix.accuracy * 1.5));
  // Se marca donde ubica el GPS, o donde el técnico puso la mira viendo las calles.
  // Sin eso, la mira está en un lugar cualquiera (el centro de la ciudad o lo último que
  // se miró) y el punto quedaría mal ubicado sin que nadie lo note.
  const canMark = Boolean(aim) && (nearFix || (manualAim && baseLayer));
  const gpsUnavailable = ["apagado", "sin-permiso", "no-disponible", "https"].includes(gps.status);

  const mark = async () => {
    if (!canMark || marking) return;
    setMarking(true);
    try {
      const fix = activeFix;
      const localId = await handleMarkPoint({
        latitude: aim.latitude,
        longitude: aim.longitude,
        accuracy: nearFix ? fix.accuracy : null,
        pointType
      });
      if (!localId) return;
      navigator.vibrate?.(18);
      setFlashId(localId);
      setToast({ localId });
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
        setFlashId(null);
      }, UNDO_WINDOW_MS);
    } finally {
      setMarking(false);
    }
  };

  const undoMark = async () => {
    if (!toast) return;
    window.clearTimeout(toastTimerRef.current);
    const discarded = await handleDeleteMapPoint(toast.localId);
    if (!discarded) {
      toastTimerRef.current = window.setTimeout(() => setToast(null), UNDO_WINDOW_MS);
      return;
    }
    setToast(null);
    setFlashId(null);
  };

  const openDetails = (pointId) => {
    window.clearTimeout(toastTimerRef.current);
    setToast(null);
    handleEditMapPoint(pointId);
    setSheetOpen(true);
  };

  const pendingForDay = useMemo(
    () => outboxPoints.filter((point) => point.diary_date === activeMapDiaryDateKey),
    [activeMapDiaryDateKey, outboxPoints]
  );
  const dayPoints = useMemo(() => [...pendingForDay, ...visibleMapPoints], [pendingForDay, visibleMapPoints]);
  const tecnicosDia = useMemo(() => (isAdmin ? tecnicosDeJornada(dayPoints) : []), [dayPoints, isAdmin]);
  const coloresTecnico = useMemo(() => new Map(tecnicosDia.map((tecnico) => [tecnico.clave, tecnico.color])), [tecnicosDia]);
  const puntosFiltro = useMemo(() => (supervising ? filtrarPuntos(dayPoints, filtro) : dayPoints), [dayPoints, filtro, supervising]);
  const tecnicosFiltro = useMemo(() => (supervising ? tecnicosDeJornada(puntosFiltro, coloresTecnico) : []), [coloresTecnico, puntosFiltro, supervising]);
  const colorTecnico = useCallback((point) => coloresTecnico.get(claveTecnico(point)) || "#55657a", [coloresTecnico]);
  const tituloMarcador = useCallback(
    (point) => `${nombreTecnico(point)} · ${textoHora(new Date(point.created_at))} · ${getPointTypeStyle(point.point_type).short}`,
    []
  );
  const canvasPoints = useMemo(
    () => (supervising ? puntosFiltro : [...pendingForDay, ...mapPointsForCanvas]),
    [mapPointsForCanvas, pendingForDay, puntosFiltro, supervising]
  );
  // Al elegir técnico u horas (o cambiar de jornada) el mapa encuadra esos puntos. Las
  // actualizaciones automáticas no lo mueven: solo cambia si cambia la selección.
  const fitKeyRef = useRef("");
  useEffect(() => {
    if (!supervising || !mapApi?.fitPoints || !puntosFiltro.length) return;
    const key = `${activeMapDiaryDateKey}|${filtro.tecnicos.join(",")}|${filtro.desde}|${filtro.hasta}`;
    if (fitKeyRef.current === key) return;
    fitKeyRef.current = key;
    // Si se acaba de abrir un punto (desde la campana), el mapa se queda en él.
    if (Date.now() - Number(mapFocusRequest?.key || 0) < 2000) return;
    mapApi.fitPoints(puntosFiltro);
  }, [activeMapDiaryDateKey, filtro, mapApi, mapFocusRequest, puntosFiltro, supervising]);
  useEffect(() => {
    if (!supervising) fitKeyRef.current = "";
  }, [supervising]);

  const generarInforme = async ({ imprimir, mapas, detalle, onProgreso }) => {
    try {
      const { generarInformeTecnicos } = await import("./informeTecnicos");
      await generarInformeTecnicos({
        tecnicos: tecnicosFiltro,
        fechaClave: activeMapDiaryDateKey,
        jornada: formatMapDiaryLabel(activeMapDiaryDateKey),
        rango: textoRangoHoras(filtro),
        todosLosTecnicos: !filtro.tecnicos.length,
        mapas,
        detalle,
        imprimir,
        generadoPor: userName,
        onProgreso
      });
    } catch (error) {
      const mensaje = error?.message || "No fue posible generar el informe.";
      if (showAlert) showAlert(mensaje);
      else window.alert(mensaje);
    }
  };

  const listPoints = useMemo(() => [...pendingForDay, ...listedMapPoints], [listedMapPoints, pendingForDay]);
  const selected = outboxPoints.find((point) => point.id === selectedMapPointId) ?? selectedMapPoint ?? null;
  const dayTotal = visibleMapPoints.length + pendingForDay.length;
  const typeStyle = getPointTypeStyle(pointType);
  const isEditing = Boolean(editingMapPointId);
  const gpsLabel = gps.status === "activo" && gps.fix ? `GPS ±${gps.fix.accuracy} m` : GPS_LABELS[gps.status] || "GPS";
  const markLabel = canMark
    ? `Marcar ${typeStyle.short.toLowerCase()} aquí`
    : gpsUnavailable
      ? baseLayer ? "Mueve el mapa hasta el punto" : gps.status === "apagado" ? "Toca ubicación para encender el GPS" : "Sin GPS ni mapa para ubicar el punto"
      : baseLayer ? "Esperando GPS… o mueve el mapa" : "Esperando GPS…";
  // Sin calles en el mapa, se explica por qué el botón espera al GPS.
  const noMapHint = !canMark && !baseLayer && !gpsUnavailable
    ? "El mapa de esta zona no está guardado: el punto se marcará donde te ubique el GPS."
    : "";
  const bannerText = gps.message || outboxProblem || noMapHint;

  const syncState = getOutboxSyncState({ outboxCount, outboxRejectedCount, outboxOnline });

  const selectFromList = (pointId) => {
    handleSelectMapPoint(pointId);
    setSheetOpen(false);
  };
  const selectedTecnico = selected && isAdmin ? tecnicosDia.find((tecnico) => tecnico.clave === claveTecnico(selected)) : null;
  const dayNav = (
    <nav className="pg-days" aria-label="Elegir jornada">
      {primaryMapDiaryGroups.map((group) => (
        <button key={group.key} type="button" className={activeMapDiaryDateKey === group.key ? "is-active" : ""} aria-pressed={activeMapDiaryDateKey === group.key} onClick={() => setMapDiaryDateKey(group.key)}>
          <strong>{formatMapDiaryLabel(group.key)}</strong><small>{group.total}</small>
        </button>
      ))}
      {archivedMapDiaryGroups.length ? (
        <button type="button" onClick={openMapDiaryArchiveModal}><strong>Anteriores</strong><small>{archivedMapDiaryGroups.length} días</small></button>
      ) : null}
      {!mapDiaryGroups.length ? <span className="pg-note">Todavía no hay jornadas.</span> : null}
    </nav>
  );

  return (
    <main ref={rootRef} className={`pg no-print ${sheetOpen ? "is-sheet-open" : ""} ${supervising ? "is-supervising" : ""}`}>
      <h2 className="pg-visually-hidden">Puntos GPS</h2>
      {showGuia ? (
        <GuiaSinSenal
          onClose={closeGuia}
          onGuardarZona={() => {
            closeGuia();
            setSheetOpen(false);
            setShowZones(true);
          }}
        />
      ) : null}

      <section className="pg-stage" aria-label="Visor del mapa">
        <div className="pg-readout">
          <span className={`pg-reading pg-gps is-${gps.status === "activo" ? gps.quality : gps.status}`}>
            <span className="pg-dot" aria-hidden="true" />{gpsLabel}
          </span>
          <span className="pg-reading pg-coords" aria-label="Coordenadas de la mira">
            {aim ? <>{aim.latitude.toFixed(6)}<span aria-hidden="true">,</span> {aim.longitude.toFixed(6)}</> : "—"}
          </span>
          <button type="button" className={`pg-reading pg-sync ${syncState.tone}`} onClick={() => syncOutboxNow?.()} aria-label={`${syncState.text}. Toca para intentar enviar ahora.`} title="Intentar enviar ahora los puntos guardados">
            <span className={`pg-dot ${outboxSyncing ? "is-busy" : ""}`} aria-hidden="true" />
            <span role="status" aria-live="polite">{syncState.text}</span>
          </button>
        </div>
        {bannerText ? <p className="pg-banner" role="status">{bannerText}</p> : null}

        <div className="pg-map">
          <MapLoadBoundary>
            <Suspense fallback={<div className="pg-map-loading">Cargando mapa…</div>}>
              <FieldMap
                apiUrl={API_URL}
                isActive={workspaceView === "map"}
                mapDraft={mapDraft}
                mapFocusRequest={mapFocusRequest}
                mapPoints={canvasPoints}
                onDraftChange={ignoreDraftChange}
                onSelectPoint={handleSelectMapPoint}
                onStatusChange={setMapStatus}
                selectedMapPointId={selectedMapPointId}
                visor
                getMarkerRing={supervising ? colorTecnico : undefined}
                getMarkerTitle={isAdmin ? tituloMarcador : undefined}
                onAimChange={handleAim}
                aimRef={reticleRef}
                onReady={handleReady}
                onBaseLayerChange={setBaseLayer}
                onUserAim={handleUserAim}
                userLocation={gps.fix}
                flashPointId={flashId}
              />
            </Suspense>
          </MapLoadBoundary>
          <div ref={reticleRef} className="pg-reticle" aria-hidden="true" style={{ "--pg-type": typeStyle.color }}>
            <span className="pg-reticle-ring" />
            <span className="pg-reticle-cross" />
          </div>
          <div className="pg-controls">
            <button type="button" className={`pg-fab is-locate ${gps.status === "activo" ? "is-on" : ""}`} onClick={locate} aria-label="Ir a mi ubicación" title="Ir a mi ubicación">
              <LocateFixed size={22} />
            </button>
            <div className="pg-fab-group" role="group" aria-label="Zoom">
              <button type="button" className="pg-fab" onClick={() => mapApi?.zoomIn()} aria-label="Acercar"><Plus size={20} /></button>
              <button type="button" className="pg-fab" onClick={() => mapApi?.zoomOut()} aria-label="Alejar"><Minus size={20} /></button>
            </div>
            <button type="button" className={`pg-fab ${showZones ? "is-on" : ""}`} onClick={() => setShowZones((value) => !value)} aria-label="Zonas sin señal y leyenda" aria-expanded={showZones} title="Zonas sin señal y leyenda">
              <Layers size={20} />
            </button>
          </div>
          {showZones ? (
            <OfflineZonesPanel
              apiUrl={API_URL}
              mapApi={mapApi}
              onClose={() => setShowZones(false)}
              onVerGuia={() => {
                setShowZones(false);
                setShowGuia(true);
              }}
            />
          ) : null}
          {toast ? (
            <div className="pg-toast" role="status">
              <span>Punto marcado. Se enviará cuando haya conexión.</span>
              <button type="button" onClick={() => openDetails(toast.localId)}>Detalles</button>
              <button type="button" onClick={undoMark}>Deshacer</button>
            </div>
          ) : null}
        </div>
      </section>

      <aside className="pg-dock" aria-label="Registrar y revisar puntos">
        <button type="button" className="pg-handle" onClick={() => setSheetOpen((value) => !value)} aria-expanded={sheetOpen}>
          <span className="pg-handle-bar" aria-hidden="true" />
          <span>{sheetOpen ? "Cerrar jornada" : `Jornada · ${dayTotal} ${dayTotal === 1 ? "punto" : "puntos"}`}</span>
          <ChevronUp size={18} aria-hidden="true" />
        </button>

        {isAdmin ? (
          <div className="sv-mode" role="tablist" aria-label="Vista de Puntos GPS">
            <button type="button" role="tab" aria-selected={supervising} className={supervising ? "is-active" : ""} onClick={() => setModo("supervisar")}>
              <Users size={16} aria-hidden="true" />Supervisar equipo
            </button>
            <button type="button" role="tab" aria-selected={!supervising} className={!supervising ? "is-active" : ""} onClick={() => setModo("marcar")}>
              <Crosshair size={16} aria-hidden="true" />Marcar puntos
            </button>
          </div>
        ) : null}

        {!isEditing && !supervising ? (
          <div className="pg-capture">
            <div className="pg-types" role="radiogroup" aria-label="Tipo de punto">
              {POINT_TYPE_ORDER.map((type) => {
                const style = getPointTypeStyle(type);
                return (
                  <button
                    key={type}
                    ref={(element) => {
                      if (element) typeButtonRefs.current.set(type, element);
                      else typeButtonRefs.current.delete(type);
                    }}
                    type="button"
                    role="radio"
                    tabIndex={pointType === type ? 0 : -1}
                    aria-checked={pointType === type}
                    className={`pg-type ${pointType === type ? "is-active" : ""}`}
                    style={{ "--pg-type": style.color }}
                    onClick={() => chooseType(type)}
                    onKeyDown={(event) => handleTypeKeyDown(event, type)}
                  >
                    <PointGlyph type={type} size={18} />
                    <span>{style.short}</span>
                  </button>
                );
              })}
            </div>
            <button type="button" className="pg-mark" style={{ "--pg-type": typeStyle.color }} onClick={mark} disabled={!canMark || marking}>
              <PointGlyph type={pointType} size={22} />
              {markLabel}
            </button>
          </div>
        ) : null}

        <div className="pg-sheet">
          {isEditing ? (
            <form className="pg-edit" onSubmit={async (event) => { await handleSaveMapPoint(event); }}>
              <header className="pg-section-head">
                <h3>{isOutboxId(editingMapPointId) ? "Detalles del punto" : `Editar punto #${editingMapPointId}`}</h3>
                <button type="button" className="pg-icon-button" onClick={resetMapDraft} aria-label="Cancelar edición"><X size={18} /></button>
              </header>
              <label className="pg-field">
                <span>Tipo</span>
                <select name="point_type" value={mapDraft.point_type} onChange={handleMapDraftChange}>
                  {POINT_TYPE_ORDER.map((type) => <option key={type} value={type}>{getPointTypeStyle(type).label}</option>)}
                </select>
              </label>
              <div className="pg-field">
                <span id="pg-housing-label">Viviendas</span>
                <div className="pg-stepper" role="group" aria-labelledby="pg-housing-label">
                  <button type="button" onClick={() => adjustMapDraftHousingUnits(-1)} aria-label="Restar vivienda"><Minus size={18} /></button>
                  <input name="housing_units" type="number" min="1" max="999" inputMode="numeric" value={mapDraft.housing_units} onChange={handleMapDraftChange} aria-labelledby="pg-housing-label" />
                  <button type="button" onClick={() => adjustMapDraftHousingUnits(1)} aria-label="Agregar vivienda"><Plus size={18} /></button>
                </div>
              </div>
              <label className="pg-field">
                <span>Referencia</span>
                <input name="reference" value={mapDraft.reference} onChange={handleMapDraftChange} placeholder="Frente a poste, casa verde…" />
              </label>
              <label className="pg-field">
                <span>Descripción técnica</span>
                <textarea name="description" rows="3" value={mapDraft.description} onChange={handleMapDraftChange} placeholder="Detalle de la caja o descarga. Ej. clave 10-07-01-01" />
                {mapDescriptionLookupStatus ? <small>{mapDescriptionLookupStatus}</small> : null}
              </label>
              <details className="pg-coords-edit">
                <summary>Coordenadas</summary>
                <div className="pg-coords-grid">
                  <label className="pg-field"><span>Latitud</span><input name="latitude" inputMode="decimal" value={mapDraft.latitude} onChange={handleMapDraftChange} /></label>
                  <label className="pg-field"><span>Longitud</span><input name="longitude" inputMode="decimal" value={mapDraft.longitude} onChange={handleMapDraftChange} /></label>
                </div>
              </details>
              <div className="pg-edit-actions">
                <button type="button" className="pg-button" onClick={resetMapDraft}>Cancelar</button>
                <button type="submit" className="pg-button is-primary" disabled={savingMapPoint}>{savingMapPoint ? "Guardando…" : "Guardar detalles"}</button>
              </div>
            </form>
          ) : selected ? (
            <article className="pg-detail" aria-labelledby="pg-detail-title">
              <header className="pg-section-head">
                <h3 id="pg-detail-title"><PointGlyph type={selected.point_type} size={20} pending={selected.pending} />{getPointTypeStyle(selected.point_type).label}</h3>
                <PointStatus point={selected} />
              </header>
              <p className="pg-detail-copy">{pointSummary(selected)}</p>
              {selected.outboxError ? <p className="pg-note is-error">{selected.outboxError}</p> : null}
              <dl className="pg-facts">
                <div><dt>Ubicación</dt><dd>{formatCoordinate(selected.latitude)}, {formatCoordinate(selected.longitude)}</dd></div>
                <div><dt>Precisión</dt><dd>{selected.accuracy_meters ? `±${selected.accuracy_meters} m` : "Colocado en el mapa"}</dd></div>
                <div><dt>Viviendas</dt><dd>{getMapPointHousingUnits(selected)}</dd></div>
                <div><dt>Hora</dt><dd>{formatDateTime(selected.created_at)}</dd></div>
                {isAdmin ? (
                  <div>
                    <dt>Técnico</dt>
                    <dd className="sv-fact-tech">
                      {selectedTecnico ? <span className="sv-dot" style={{ "--sv-tec": selectedTecnico.color }} aria-hidden="true" /> : null}
                      {nombreTecnico(selected)}
                      {supervising && selectedTecnico && !(filtro.tecnicos.length === 1 && filtro.tecnicos[0] === selectedTecnico.clave) ? (
                        <button type="button" className="sv-inline-link" onClick={() => setFiltro({ ...FILTRO_VACIO, tecnicos: [selectedTecnico.clave] })}>Ver solo sus puntos</button>
                      ) : null}
                    </dd>
                  </div>
                ) : null}
              </dl>
              <div className="pg-detail-actions">
                <button type="button" className="pg-button is-primary" onClick={() => openDetails(selected.id)}><Pencil size={16} />Detalles</button>
                <button type="button" className="pg-button" onClick={(event) => handleOpenPointInMaps(selected, event)}><ExternalLink size={16} />Maps</button>
                <button type="button" className="pg-button" onClick={(event) => handleCopyCoordinates(selected, event)}><Copy size={16} />Copiar</button>
                {selected.pending || isAdmin ? (
                  <button type="button" className="pg-button is-danger" onClick={() => handleDeleteMapPoint(selected.id)}>
                    <Trash2 size={16} />{selected.pending ? "Descartar" : "Eliminar"}
                  </button>
                ) : null}
              </div>
            </article>
          ) : null}

          {supervising ? (
            <section className="pg-day" aria-labelledby="pg-day-title">
              <header className="pg-section-head">
                <h3 id="pg-day-title">Jornada del {formatMapDiaryLabel(activeMapDiaryDateKey)}</h3>
                <span className="pg-count" title={hayFiltro(filtro) ? `${puntosFiltro.length} de ${dayTotal} en la selección` : undefined}>
                  {hayFiltro(filtro) ? `${puntosFiltro.length}/${dayTotal}` : dayTotal}
                </span>
              </header>
              {dayNav}
              {loadingMapPoints && !dayPoints.length ? <p className="pg-note">Cargando puntos…</p> : null}
              <SupervisionPanel
                tecnicosDia={tecnicosDia}
                tecnicosFiltro={tecnicosFiltro}
                puntosFiltro={puntosFiltro}
                filtro={filtro}
                onFiltro={setFiltro}
                selectedMapPointId={selectedMapPointId}
                onSelectPoint={selectFromList}
                onRefresh={() => loadMapPoints?.()}
                loading={loadingMapPoints}
                onExcel={handleDownloadMapReport}
                onOperaciones={() => setWorkspaceView?.("executiveReport")}
                onInforme={generarInforme}
                colorDe={colorTecnico}
              />
            </section>
          ) : (
          <section className="pg-day" aria-labelledby="pg-day-title">
            <header className="pg-section-head">
              <h3 id="pg-day-title">Jornada del {formatMapDiaryLabel(activeMapDiaryDateKey)}</h3>
              <span className="pg-count">{dayTotal}</span>
            </header>
            {dayNav}
            <div className="pg-day-actions">
              <button type="button" className="pg-link-button" onClick={() => loadMapPoints?.()} disabled={loadingMapPoints}><RefreshCw size={15} />{loadingMapPoints ? "Actualizando…" : "Actualizar"}</button>
              <button type="button" className="pg-link-button" onClick={handleDownloadMapReport}><Download size={15} />Reporte</button>
              <button type="button" className="pg-link-button" onClick={() => setShowMapPrintDialog(true)}><Printer size={15} />Imprimir</button>
              <button type="button" className="pg-link-button" onClick={() => setWorkspaceView?.("executiveReport")}><MapIcon size={15} />Operaciones</button>
            </div>
            {loadingMapPoints ? <p className="pg-note">Cargando puntos…</p> : null}
            {listPoints.length ? (
              <ol className="pg-list">
                {listPoints.map((point) => (
                  <li key={point.id}>
                    <button type="button" className={`pg-row ${selectedMapPointId === point.id ? "is-active" : ""}`} aria-pressed={selectedMapPointId === point.id} onClick={() => selectFromList(point.id)}>
                      <PointGlyph type={point.point_type} size={18} pending={point.pending} />
                      <span className="pg-row-main">
                        <strong>{getPointTypeStyle(point.point_type).label}</strong>
                        <small>{pointSummary(point)}</small>
                      </span>
                      <span className="pg-row-meta">
                        <time>{new Intl.DateTimeFormat("es-HN", { hour: "2-digit", minute: "2-digit" }).format(new Date(point.created_at))}</time>
                        {point.pending ? <PointStatus point={point} /> : null}
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <div className="pg-empty">
                <strong>Sin puntos en esta jornada</strong>
                <p>Mueve el mapa hasta poner la mira sobre la caja y pulsa «Marcar».</p>
              </div>
            )}
            {hiddenMapPointCount ? (
              <button type="button" className="pg-button pg-more" onClick={() => setMapPointListLimit((current) => current + MAP_POINT_LIST_STEP)}>
                Ver {Math.min(MAP_POINT_LIST_STEP, hiddenMapPointCount)} puntos más
              </button>
            ) : null}
          </section>
          )}
        </div>
      </aside>

      {showMapPrintDialog ? (
        <Suspense fallback={null}>
          <MapPrintDialog
            apiUrl={API_URL}
            dateLabel={formatMapDiaryLabel(activeMapDiaryDateKey)}
            open={showMapPrintDialog}
            onOpenChange={setShowMapPrintDialog}
            points={visibleMapPoints}
          />
        </Suspense>
      ) : null}
    </main>
  );
}
