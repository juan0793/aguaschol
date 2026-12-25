import { getMapReportTechniciansLabel } from "../../utils/mapReport";
import { getMapPointContextKey, getMapPointTypeLabel } from "../../utils/mapField";
import { formatMapDiaryLabel } from "../../utils/datesAndBusiness";
import { fechaLarga, nombreArchivoInforme } from "./utils/informeJornadas";
import { COLORES_DIA, dibujarMapaPuntos } from "./utils/reportMapImage";
import { armarLaminas, unirBarrios } from "./utils/etiquetasMapa";
import { API_URL } from "../../config/api";
import { applyMapReportZoneOverrides, buildMapReportData } from "./utils/mapReportBuilder";
import { selectReportZones } from "./utils/reportSelectors";

// Se conservan entre renders (la fábrica se vuelve a crear en cada uno): marcar otra
// jornada en el diálogo solo pide la nueva, y un barrio ya consultado no se pide otra vez.
const PUNTOS_VIGENCIA_MS = 2 * 60 * 1000;
const puntosPorJornada = new Map(); // dateKey -> { points, at }
const contextosConocidos = {};

export function createMapReportPrinters({
  activeMapDiaryDateKey,
  apiFetch,
  buildMapReportPadronData,
  captureReportMapImage,
  getSelectedCajaTotal,
  getSelectedMapReportData,
  mapPointContexts = {},
  mapReportPrintData,
  mapReportSettings,
  mapReportStaff,
  safeBarrioCodes = [],
  showAlert
}) {
  // Datos del informe para varias jornadas. La jornada activa usa lo que ya está en
  // pantalla; las otras se piden a la API con su contexto (barrio y referencias).
  const cargarPuntosJornada = async (dateKey) => {
    const guardada = puntosPorJornada.get(dateKey);
    if (guardada && Date.now() - guardada.at < PUNTOS_VIGENCIA_MS) return guardada.points;
    const response = await apiFetch(`/map-points?date=${encodeURIComponent(dateKey)}`);
    const data = await response.json().catch(() => []);
    if (!response.ok) throw new Error(data.message || `No se pudieron cargar los puntos del ${formatMapDiaryLabel(dateKey)}.`);
    const points = Array.isArray(data) ? data : [];
    puntosPorJornada.set(dateKey, { points, at: Date.now() });
    return points;
  };

  const loadReportJornadas = async (claves = [], { onProgreso } = {}) => {
    const unicas = [...new Set(claves.filter(Boolean))].sort();
    const otras = unicas.filter((dateKey) => dateKey !== activeMapDiaryDateKey);
    onProgreso?.("Cargando puntos de las jornadas…");
    const puntosPorDia = await Promise.all(otras.map(async (dateKey) => ({ dateKey, points: await cargarPuntosJornada(dateKey) })));
    // Solo se piden los barrios que todavía no se conocen.
    const sinContexto = puntosPorDia
      .flatMap((dia) => dia.points)
      .filter((point) => {
        const clave = getMapPointContextKey(point);
        return clave && !mapPointContexts[clave] && !contextosConocidos[clave];
      });
    if (sinContexto.length) {
      onProgreso?.("Buscando barrios y referencias…");
      try {
        const response = await apiFetch("/map-points/context", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ points: sinContexto.map((point) => ({ latitude: point.latitude, longitude: point.longitude })) })
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) (Array.isArray(data.contexts) ? data.contexts : []).forEach((context) => { contextosConocidos[context.key] = context; });
      } catch {
        // Sin contexto, el barrio sale de la clave de cada punto.
      }
    }
    const contextos = { ...mapPointContexts, ...contextosConocidos };
    return unicas.map((dateKey) => {
      if (dateKey === activeMapDiaryDateKey && mapReportPrintData) return { dateKey, data: mapReportPrintData };
      const dia = puntosPorDia.find((item) => item.dateKey === dateKey);
      const data = buildMapReportData({ points: dia?.points || [], contexts: contextos, barrioCodes: safeBarrioCodes });
      return { dateKey, data: applyMapReportZoneOverrides(data, mapReportSettings) };
    });
  };

  // Informe de campo en PDF (técnico o censo) de una o varias jornadas.
  // `jornadasCargadas`: las que el diálogo ya cargó para listar los barrios; si son las
  // mismas jornadas se usan tal cual y no se vuelven a pedir. Con `imprimir` el mismo PDF
  // va directo al diálogo de impresión en vez de descargarse.
  const descargarInformeCampo = async ({ tipo, includedZoneKeys, jornadas: claves, jornadasCargadas, onProgreso, mapaPorBarrio = true, imprimir = false } = {}) => {
    const modulosPdf = Promise.all([import("../impresion/salida"), import("jspdf-autotable"), import("./fieldReportPdf")]);
    const lista = Array.isArray(claves) && claves.length ? claves : [activeMapDiaryDateKey].filter(Boolean);
    const soloActiva = lista.length === 1 && lista[0] === activeMapDiaryDateKey;
    const mismasCargadas = Array.isArray(jornadasCargadas) && jornadasCargadas.length
      && [...new Set(lista)].sort().join(",") === jornadasCargadas.map((jornada) => jornada.dateKey).join(",");
    const crudas = soloActiva
      ? [{ dateKey: activeMapDiaryDateKey, data: mapReportPrintData }]
      : mismasCargadas ? jornadasCargadas : await loadReportJornadas(lista, { onProgreso });
    const jornadas = crudas.map((jornada) => ({ ...jornada, data: selectReportZones(jornada.data, includedZoneKeys, getMapPointTypeLabel) }));
    // Cada barrio una sola vez (aunque se trabajó en varios días), partido en láminas.
    const { barrios, laminas, folios } = armarLaminas(unirBarrios(jornadas), { conMapa: mapaPorBarrio, claveDe: (punto) => punto.report_key || "" });
    onProgreso?.("Dibujando los mapas…");
    // Padrón, mapas y logo a la vez: cada mapa espera sus mosaicos por la red.
    const padronPromesa = tipo === "census"
      ? buildMapReportPadronData({ zones: barrios }).then((datos) => datos.padronNames)
      : Promise.resolve({});
    // Mapa general con el índice de láminas. Un mapa oficial adjunto en Configurar tiene
    // prioridad sobre el dibujado.
    const varias = jornadas.length > 1;
    const colorDia = Object.fromEntries(jornadas.map((jornada, indice) => [jornada.dateKey, COLORES_DIA[indice % COLORES_DIA.length]]));
    const mapaGeneralPromesa = mapReportSettings.map_image_data_url
      ? Promise.resolve(mapReportSettings.map_image_data_url)
      : dibujarMapaPuntos({
        points: barrios.flatMap((barrio) => barrio.items),
        apiUrl: API_URL,
        colorDe: varias ? (punto) => colorDia[punto.__dia] : null,
        marcos: mapaPorBarrio ? laminas.map((lamina) => ({ puntos: lamina.puntos, etiqueta: `L${lamina.numero}` })) : []
      }).catch(() => "");
    // Lámina: los puntos numerados como en la tabla. De cuatro en cuatro, para no pedir
    // todos los mosaicos de golpe.
    const laminasPromesa = (async () => {
      if (!mapaPorBarrio) return laminas;
      const listas = [];
      for (let inicio = 0; inicio < laminas.length; inicio += 4) {
        listas.push(...await Promise.all(laminas.slice(inicio, inicio + 4).map(async (lamina) => ({
          ...lamina,
          imagen: await dibujarMapaPuntos({ points: lamina.puntos, apiUrl: API_URL, ancho: 1800, alto: 800, calidad: 0.8, etiquetaDe: (punto) => folios.get(punto) }).catch(() => "")
        }))));
        if (laminas.length > 4) onProgreso?.(`Láminas: ${Math.min(inicio + 4, laminas.length)} de ${laminas.length}…`);
      }
      return listas;
    })();
    const [padronNames, mapaGeneral, laminasListas] = await Promise.all([padronPromesa, mapaGeneralPromesa, laminasPromesa]);
    const leyendaGeneral = varias && !mapReportSettings.map_image_data_url
      ? jornadas.map((jornada, indice) => ({ label: `Día ${indice + 1} · ${fechaLarga(jornada.dateKey)}`, color: colorDia[jornada.dateKey] }))
      : null;
    onProgreso?.("Armando el PDF…");
    const [{ crearPdf, entregarPdf }, autoTableModule, { crearInformeCampoPdf }] = await modulosPdf;
    const reportType = "field-report-body";
    const hacer = async ({ papel, orientacion }) => crearInformeCampoPdf({
      ...await crearPdf({ reportType, papel, orientacion }),
      autoTable: autoTableModule.default,
      tipo,
      jornadas,
      barrios,
      laminas: laminasListas,
      folios,
      settings: mapReportSettings,
      staff: mapReportStaff,
      padronNames,
      mapaGeneral,
      leyendaGeneral
    });
    const nombre = nombreArchivoInforme(tipo === "census" ? "reporte-censo" : "reporte-campo", jornadas.map((jornada) => jornada.dateKey));
    await entregarPdf(hacer, { titulo: tipo === "census" ? "Censo de campo" : "Informe técnico de campo", archivo: nombre.replace(/\.pdf$/i, ""), reportType, orientacion: tipo === "census" ? "portrait" : "landscape" }, imprimir ? "imprimir" : "pdf");
    return jornadas;
  };

  // Imprimir usa el mismo PDF que la descarga.
  const imprimirInformeCampo = async (tipo, opciones = {}) => {
    try {
      await descargarInformeCampo({ ...opciones, tipo, imprimir: true });
    } catch (error) {
      showAlert(error.message || "No fue posible preparar el informe para imprimir.");
    }
  };

  const handleDownloadMapReport = async () => {
    try {
      const response = await apiFetch(`/map-points/export?date=${encodeURIComponent(activeMapDiaryDateKey)}`);

      if (!response.ok) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "No fue posible descargar el reporte.");
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `reporte-detallado-puntos-campo-${activeMapDiaryDateKey || new Date().toISOString().slice(0, 10)}.xlsx`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
      showAlert("Reporte detallado de puntos descargado.");
    } catch (error) {
      showAlert(error.message || "No fue posible descargar el reporte.");
    }
  };

  const handlePrintMapFieldReport = (opciones = {}) => imprimirInformeCampo("technical", opciones?.nativeEvent ? {} : opciones);

  const handleDownloadMapFieldPdf = async (opciones = {}) => {
    try {
      const jornadas = await descargarInformeCampo({ ...opciones, tipo: "technical" });
      showAlert(jornadas.length > 1 ? `Reporte PDF de ${jornadas.length} jornadas descargado.` : "Reporte PDF descargado.");
    } catch (error) {
      showAlert(error.message || "No fue posible descargar el reporte PDF.");
    }
  };

  const handlePrintMapCensusReport = (opciones = {}) => imprimirInformeCampo("census", opciones?.nativeEvent ? {} : opciones);

  const handleDownloadMapCensusPdf = async (opciones = {}) => {
    try {
      const jornadas = await descargarInformeCampo({ ...opciones, tipo: "census" });
      showAlert(jornadas.length > 1 ? `Censo de ${jornadas.length} jornadas descargado.` : "Reporte de censo sin coordenadas descargado.");
    } catch (error) {
      showAlert(error.message || "No fue posible descargar el reporte de censo.");
    }
  };

  // Resumen ligero de la jornada activa.
  const resumenLigero = async ({ sharedKeys = false, debtSummary = false, includedZoneKeys } = {}, modo) => {
    try {
      const [{ salida }, { hojaResumenLigero }] = await Promise.all([import("../impresion/salida"), import("./resumenLigeroHoja")]);
      const datos = getSelectedMapReportData(includedZoneKeys);
      const padron = await buildMapReportPadronData(datos);
      await salida(hojaResumenLigero({
        datos, cajas: getSelectedCajaTotal(datos), ...padron, fecha: activeMapDiaryDateKey, ajustes: mapReportSettings,
        tecnicos: getMapReportTechniciansLabel(mapReportStaff), conClaves: sharedKeys, conDeuda: debtSummary
      }), modo);
      if (modo === "pdf") showAlert("Resumen ligero GPS descargado.");
    } catch (error) {
      showAlert(error.message || "No fue posible preparar el resumen ligero.");
    }
  };
  const handlePrintMapBriefReport = (opciones) => resumenLigero(opciones);
  const handleDownloadMapBriefPdf = (opciones) => resumenLigero(opciones, "pdf");

  return {
    loadReportJornadas,
    handleDownloadMapReport,
    handlePrintMapFieldReport,
    handleDownloadMapFieldPdf,
    handlePrintMapCensusReport,
    handleDownloadMapCensusPdf,
    handlePrintMapBriefReport,
    handleDownloadMapBriefPdf
  };
}
