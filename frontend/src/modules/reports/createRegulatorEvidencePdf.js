import { defaultMapReportSettings } from "../../constants/formsAndUi";
import { formatCoordinate, getMapPointContextKey, getMapPointTypeLabel } from "../../utils/mapField";
import { formatDateTime, formatMapDiaryLabel, getMapDiaryDateKey } from "../../utils/datesAndBusiness";
import {
  getMapPointReferenceNote,
  getMapPointTechnicalDescription,
  getMapReportBarrioZone,
  getMapReportPointClave,
  getMapReportTechniciansLabel
} from "../../utils/mapReport";
import { roleLabel } from "../../utils/formatting";
import { dibujarMapaPuntos } from "./utils/reportMapImage";
import { API_URL } from "../../config/api";

// El mapa puede ser uno adjunto: su proporción se lee de la propia imagen.
const medirImagen = (src) => new Promise((listo) => {
  const imagen = new Image();
  imagen.onload = () => listo({ src, ancho: imagen.naturalWidth, alto: imagen.naturalHeight });
  imagen.onerror = () => listo(null);
  imagen.src = src;
});

export function createRegulatorEvidencePdf({
  activeMapDiaryDateKey,
  apiFetch,
  captureReportMapImage,
  generatingRegulatorReport,
  isAdmin,
  mapPointContexts,
  mapReportSettings,
  mapReportStaff,
  safeAuditLogs,
  safeBarrioCodes,
  safeMapPoints,
  safeUsers,
  selectedRegulatorDiaryKeys,
  session,
  setGeneratingRegulatorReport,
  showAlert,
  visibleMapPoints
}) {
  const handleDownloadRegulatorEvidencePdf = async () => {
    if (generatingRegulatorReport) return;
    const selectedDateKeys = selectedRegulatorDiaryKeys.length ? selectedRegulatorDiaryKeys : [activeMapDiaryDateKey].filter(Boolean);
    if (!selectedDateKeys.length) {
      showAlert("Selecciona al menos una jornada con puntos GPS para generar el resumen.");
      return;
    }

    setGeneratingRegulatorReport(true);
    showAlert("Preparando el resumen de trabajo realizado…");

    try {
      const generatedAtIso = new Date().toISOString();
      const journeyEntries = await Promise.all(
        selectedDateKeys.map(async (dateKey) => {
          const localPoints = safeMapPoints.filter((point) => getMapDiaryDateKey(point) === dateKey);
          if (localPoints.length) {
            return { dateKey, points: localPoints };
          }

          try {
            const response = await apiFetch(`/map-points?date=${encodeURIComponent(dateKey)}`);
            const data = await response.json();
            return { dateKey, points: response.ok && Array.isArray(data) ? data : [] };
          } catch {
            return { dateKey, points: [] };
          }
        })
      );
      const evidencePoints = journeyEntries
        .flatMap((entry) => entry.points.map((point) => ({ ...point, evidence_date_key: entry.dateKey })))
        .sort((left, right) => new Date(right.updated_at || right.created_at) - new Date(left.updated_at || left.created_at));
      // Mapa de la zona trabajada: el adjunto oficial o, si no hay, el dibujado con los puntos.
      const mapImageDataUrl =
        mapReportSettings.map_image_data_url ||
        (await dibujarMapaPuntos({ points: evidencePoints, apiUrl: API_URL, ancho: 1400, alto: 800 }).catch(() => ""));
      let evidenceContexts = {};
      if (evidencePoints.length && isAdmin) {
        try {
          const response = await apiFetch("/map-points/context", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              points: evidencePoints.map((point) => ({
                latitude: point.latitude,
                longitude: point.longitude
              }))
            })
          });
          const data = await response.json();
          if (response.ok) {
            evidenceContexts = Object.fromEntries((Array.isArray(data.contexts) ? data.contexts : []).map((context) => [context.key, context]));
          }
        } catch {
          evidenceContexts = {};
        }
      }
      const getEvidenceContext = (point) => evidenceContexts[getMapPointContextKey(point)] ?? mapPointContexts[getMapPointContextKey(point)] ?? null;
      const recentPoints = evidencePoints.slice(0, 40);
      const latestPoint = recentPoints[0] || visibleMapPoints[0] || null;
      const partialPoints = recentPoints.slice(0, 28).map((point) => {
        const context = getEvidenceContext(point);
        return {
          clave: getMapReportPointClave(point, context) || "—", jornada: formatMapDiaryLabel(point.evidence_date_key || getMapDiaryDateKey(point)),
          zona: getMapReportBarrioZone(point, context, safeBarrioCodes), tipo: getMapPointTypeLabel(point.point_type),
          coordenada: `${formatCoordinate(point.latitude)}, ${formatCoordinate(point.longitude)}`,
          referencia: getMapPointReferenceNote(point) || point.suggested_reference || getMapPointTechnicalDescription(point) || "—"
        };
      });
      const evidenceZoneMap = evidencePoints.reduce((accumulator, point) => {
        const context = getEvidenceContext(point);
        const zone = getMapReportBarrioZone(point, context, safeBarrioCodes);
        const current = accumulator.get(zone) ?? { zone, total: 0, dates: new Set(), types: new Set(), claves: new Set() };
        current.total += 1;
        current.dates.add(point.evidence_date_key || getMapDiaryDateKey(point));
        current.types.add(getMapPointTypeLabel(point.point_type));
        const clave = getMapReportPointClave(point, context);
        if (clave) current.claves.add(clave);
        accumulator.set(zone, current);
        return accumulator;
      }, new Map());
      const formatWorkDuration = (minutes) => {
        const safeMinutes = Math.max(0, Math.round(Number(minutes || 0)));
        const hours = Math.floor(safeMinutes / 60);
        const rest = safeMinutes % 60;
        if (!hours) return `${rest} min`;
        return rest ? `${hours} h ${rest} min` : `${hours} h`;
      };
      const getJourneyStats = (entry) => {
        const sortedPoints = [...entry.points].sort(
          (left, right) => new Date(left.created_at || left.updated_at) - new Date(right.created_at || right.updated_at)
        );
        const first = sortedPoints[0] ?? null;
        const last = sortedPoints[sortedPoints.length - 1] ?? null;
        const firstTime = first ? new Date(first.created_at || first.updated_at).getTime() : 0;
        const lastTime = last ? new Date(last.updated_at || last.created_at).getTime() : 0;
        const rangeMinutes = firstTime && lastTime ? Math.max(0, Math.round((lastTime - firstTime) / 60000)) : 0;
        const estimatedMinutes = entry.points.length ? Math.max(rangeMinutes, Math.min(entry.points.length * 4, 600)) : 0;
        return { first, last, rangeMinutes, estimatedMinutes };
      };
      const journeyStatsByDate = Object.fromEntries(journeyEntries.map((entry) => [entry.dateKey, getJourneyStats(entry)]));
      const totalEstimatedMinutes = Object.values(journeyStatsByDate).reduce(
        (sum, stats) => sum + Number(stats.estimatedMinutes || 0),
        0
      );
      const auditActors = new Map();
      safeAuditLogs.forEach((log) => {
        const actor = String(log.actor_name || log.actor_email || "Sistema").trim();
        if (!actor || actor === "Sistema") return;
        const current = auditActors.get(actor) ?? { actor, total: 0, latest: log.created_at };
        current.total += 1;
        if (new Date(log.created_at) > new Date(current.latest)) {
          current.latest = log.created_at;
        }
        auditActors.set(actor, current);
      });
      const appUsers = (safeUsers.length ? safeUsers : [session?.user].filter(Boolean))
        .map((user) => {
          const actorActivity = auditActors.get(user.full_name) || auditActors.get(user.email) || auditActors.get(user.username);
          return {
            name: user.full_name || user.username || user.email || "Usuario",
            username: user.username || user.email || "--",
            role: roleLabel(user.role || "operador"),
            sessions: Number(user.active_sessions || 0),
            latest: actorActivity?.latest || user.last_login_at || "",
            events: actorActivity?.total || 0,
            isOnline: Boolean(user.is_online || Number(user.active_sessions || 0) > 0)
          };
        })
        .sort((left, right) => {
          if (right.sessions !== left.sessions) return right.sessions - left.sessions;
          return new Date(right.latest || 0) - new Date(left.latest || 0);
        })
        .slice(0, 12);
      const getJourneyEvidenceSummary = (entry) => {
        const creators = Array.from(
          new Set(entry.points.map((point) => String(point.created_by_name || "").trim()).filter(Boolean))
        );
        const zones = new Set();
        const claves = new Set();
        const references = new Set();
        const types = entry.points.reduce((accumulator, point) => {
          const context = getEvidenceContext(point);
          zones.add(getMapReportBarrioZone(point, context, safeBarrioCodes));
          const clave = getMapReportPointClave(point, context);
          if (clave) claves.add(clave);
          const reference = getMapPointReferenceNote(point) || getMapPointTechnicalDescription(point) || context?.reference || "";
          if (reference) references.add(reference);
          const label = getMapPointTypeLabel(point.point_type);
          accumulator[label] = (accumulator[label] || 0) + 1;
          return accumulator;
        }, {});
        return {
          creators,
          zones: Array.from(zones).filter(Boolean),
          claves: Array.from(claves).filter(Boolean),
          references: Array.from(references).filter(Boolean),
          types
        };
      };
      const tecnicos = getMapReportTechniciansLabel(mapReportStaff);
      const [{ salida }, { hojaEnteRegulador }] = await Promise.all([import("../impresion/salida"), import("./enteReguladorHoja")]);
      await salida(hojaEnteRegulador({
        subtitulo: mapReportSettings.subtitle.trim() || defaultMapReportSettings.subtitle,
        jornadas: journeyEntries.map((entry) => ({ nombre: formatMapDiaryLabel(entry.dateKey), puntos: entry.points.length, tiempo: formatWorkDuration(journeyStatsByDate[entry.dateKey].estimatedMinutes), ...getJourneyEvidenceSummary(entry) })),
        total: evidencePoints.length, zonas: evidenceZoneMap.size, tiempo: formatWorkDuration(totalEstimatedMinutes), tecnicos, responsable: mapReportStaff.data_engineer || "",
        ultimo: latestPoint ? formatDateTime(latestPoint.updated_at || latestPoint.created_at) : "", observaciones: mapReportSettings.report_notes.trim(),
        mapa: mapImageDataUrl ? await medirImagen(mapImageDataUrl) : null, puntos: partialPoints,
        usuarios: appUsers.map((user) => ({ ...user, latest: user.latest ? formatDateTime(user.latest) : "—" })), archivo: `resumen-trabajo-realizado-${selectedDateKeys[0] || generatedAtIso.slice(0, 10)}`
      }));
    } catch (error) {
      showAlert(error.message || "No se pudo preparar el resumen para el ente regulador.");
    } finally {
      setGeneratingRegulatorReport(false);
    }
  };

  return { handleDownloadRegulatorEvidencePdf };
}
