import ConsultaCuentas from "./modules/lookup/ConsultaCuentas";
import { useCobranza } from "./app/useCobranza";
import { useRegularizaciones } from "./app/useRegularizaciones";
import { ROLES_CAMPO, canOpenWorkspace, esConsulta, vistaGerencia } from "./utils/roleAccess.js";
import { abrirMisAsignaciones } from "./modules/clandestinos/hooks/useBanco";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import "@blossom-carousel/core/style.css";
import { Toaster } from "sonner";
import { emptyBarrioForm } from "./components/BarrioCodesWorkspace";
import AppSidebar from "./components/sidebar/AppSidebar";
import { ModuleSkeleton } from "./components/ds/Skeleton";
import "./components/ds/design-system.css";
import "./styles/request-workspace.css";
import { API_URL } from "./config/api";
import {
  AUTH_STORAGE_KEY,
  DRAFT_STORAGE_KEY,
  DRAFT_SAVED_AT_STORAGE_KEY,
  MI_DIA_STORAGE_KEY,
  SIDEBAR_COLLAPSED_STORAGE_KEY,
} from "./constants/storageKeys";
import {
  defaultPadronRequestForm,
  emptyForm,
  emptyMapDraft,
} from "./constants/formsAndUi";
import {
  buildPhotoUrl,
  roleLabel
} from "./utils/formatting";
import {
  getMapDiaryDateKey,
} from "./utils/datesAndBusiness";
import {
  comparableFormShape,
} from "./utils/records";
import { loadStoredLookupHistory, loadStoredRecordNotifications } from "./utils/localStorage";
import {
  resolveBarrioFromPayload,
} from "./utils/barrioCodes";
import {
  FieldValidationWorkspace,
  MyProfileWorkspace,
  RailwayUsageWorkspace,
  TeamActivityWorkspace,
  FallasWorkspace,
  BarriosSinAguasWorkspace,
  PlanosWorkspace,
  PozosWorkspace,
  ManagerDashboardWorkspace,
  DashboardWorkspace,
  TransportWorkspace,
  ImportacionWorkspace,
  SigTerritorialWorkspace,
  ClandestinosPage,
  InspeccionesPage,
  EntregasPage,
  MiDiaWorkspace,
  ReclamosWorkspace,
  ServiciosWorkspace,
  NotesPage,
  FieldMapWorkspace, PadronWorkspace, LookupWorkspace, AdminWorkspace,
  prefetchModule
} from "./app/lazyModules";
import {
  formatDashboardSyncRelativeTime,
} from "./utils/timeFormat";
import {
  getDefaultWorkspaceView,
} from "./utils/appShell";
import MapaOperaciones from "./modules/operaciones/MapaOperaciones";
import AppHeader from "./app/AppHeader";
import RolePreviewBar, { RolePreviewPicker } from "./app/RolePreviewControls";
import UpdateNotice from "./app/UpdateNotice";
import AuditReportViewerDialog from "./modules/audit/AuditReportViewerDialog";
import DashboardAlertsDialog from "./modules/dashboard/DashboardAlertsDialog";
import PrintComparisonDialog from "./modules/clandestinos/dialogs/PrintComparisonDialog";
import PrintBatchDialog from "./modules/clandestinos/dialogs/PrintBatchDialog";
import MapDiaryArchiveDialog from "./modules/campo/MapDiaryArchiveDialog";
import FieldDebtDialog from "./modules/campo/FieldDebtDialog";
import PasswordChangeModal from "./components/PasswordChangeModal";
import GotaMarca from "./app/ingreso/GotaMarca";
import LoginScreen from "./app/LoginScreen";
import { useLookupState } from "./modules/lookup/useLookupState";
import { useLookupActions } from "./modules/lookup/useLookupActions";
import { createExecutiveReportPdf } from "./modules/reports/createExecutiveReportPdf";
import { createRegulatorEvidencePdf } from "./modules/reports/createRegulatorEvidencePdf";
import { createMapReportPrinters } from "./modules/reports/createMapReportPrinters";
import { createFieldDebtReports } from "./modules/campo/createFieldDebtReports";
import { createPadronReportPrinters } from "./modules/requests/createPadronReportPrinters";
import { createFichaPrinting } from "./modules/clandestinos/printing/createFichaPrinting";
import { createUserAdminActions } from "./modules/users/createUserAdminActions";
import { createPadronAdminActions } from "./modules/padron/createPadronAdminActions";
import { createAuditActions } from "./modules/audit/createAuditActions";
import { createAuthActions } from "./app/createAuthActions";
import { useReportMapActions } from "./modules/reports/useReportMapActions";
import { createFieldMapActions } from "./modules/campo/createFieldMapActions";
import { useFieldMapPoints } from "./modules/campo/useFieldMapPoints";
import { useRecordFilters } from "./modules/clandestinos/useRecordFilters";
import { useMapReportData } from "./modules/reports/useMapReportData";
import { usePadronReportData } from "./modules/requests/usePadronReportData";
import { useExecutiveReportData } from "./modules/reports/useExecutiveReportData";
import { useDashboardData } from "./modules/dashboard/useDashboardData";
import { useAppNavigation } from "./app/useAppNavigation";
import { usePrintBatchSelection } from "./modules/clandestinos/usePrintBatchSelection";
import { createRecordLoaders } from "./modules/clandestinos/createRecordLoaders";
import { createUserLoaders } from "./modules/users/createUserLoaders";
import { createAuditLoaders } from "./modules/audit/createAuditLoaders";
import { createBarrioCodeActions } from "./modules/barrios/createBarrioCodeActions";
import { createMapDataLoaders } from "./modules/campo/createMapDataLoaders";
import { createPadronDataActions } from "./modules/padron/createPadronDataActions";
import { createRecordFormActions } from "./modules/clandestinos/createRecordFormActions";
import { createLookupRecordBridge } from "./modules/lookup/createLookupRecordBridge";
import { useRecordEffects } from "./modules/clandestinos/useRecordEffects";
import { useFieldMapEffects } from "./modules/campo/useFieldMapEffects";
import { useAdminDataEffects } from "./app/useAdminDataEffects";
import { useAppShellEffects } from "./app/useAppShellEffects";
import { useAuditState } from "./modules/audit/useAuditState";
import { useUsersState } from "./modules/users/useUsersState";
import { usePadronState } from "./modules/padron/usePadronState";
import { useFieldMapState } from "./modules/campo/useFieldMapState";
import { useMapPointOutbox } from "./modules/campo/useMapPointOutbox";
import { useBarrioCodesState } from "./modules/barrios/useBarrioCodesState";
import { usePadronRequestState } from "./modules/requests/usePadronRequestState";
import { useDashboardState } from "./modules/dashboard/useDashboardState";
import { useAppShellState } from "./app/useAppShellState";
import { useRecordsState } from "./modules/clandestinos/useRecordsState";
import { useSessionState } from "./app/useSessionState";
import { useMapDiaryData } from "./modules/campo/useMapDiaryData";
import { useAuditView } from "./modules/audit/useAuditView";
import { useDashboardRefresh } from "./modules/dashboard/useDashboardRefresh";
import { useApiSession } from "./app/useApiSession";
import ConfirmDeleteRecordModal from "./modules/clandestinos/dialogs/ConfirmDeleteRecordModal";

function App() {
  const sheetRef = useRef(null);
  const reportMapCaptureRef = useRef(null);
  const mapPointsRequestRef = useRef({ id: 0, controller: null });
  const intentionalLogoutRef = useRef(false);
  const sessionInvalidatingRef = useRef(false);
  const sessionState = useSessionState();
  const {
    session,
    setSession,
    sessionVerified,
    setSessionVerified,
    setLoginForm,
    setShowLoginPassword,
    showPasswordModal,
    setShowPasswordModal,
    setPasswordFeedback,
    setPasswordForm,
    authFx
  } = sessionState;
  const recordsState = useRecordsState();
  const { records, setRecords, form, draftForm, setDraftForm, selectedFile, setNotifiedRecordAlerts } = recordsState;
  const lookupState = useLookupState();
  const { setLookupSearchMode, setLookupQuery, setLookupResult, setLookupFeedback, setLookupHistory } = lookupState;
  const appShellState = useAppShellState({ ...sessionState });
  const {
    notificationUserId,
    setNotificationUserId,
    workspaceView,
    setWorkspaceView,
    crossModuleFocus,
    setCrossModuleFocus,
    clandestinosCommand,
    setClandestinosStatus,
    setCargandoDatos,
    showMobileModuleMenu,
    closeMobileModuleMenu
  } = appShellState;
  // De "Mi día" a la pantalla que toca, ya con el reclamo, lote, inspección o barrio abierto.
  const irDesdeMiDia = (destino) => {
    const conHash = (hash, view) => { window.location.hash = hash; setWorkspaceView(view); };
    if (destino.tipo === "reclamo") return navigateWithFocus("reclamos", { reclamoId: destino.id });
    if (destino.tipo === "reclamos") return setWorkspaceView("reclamos");
    if (destino.tipo === "lote") return conHash(`entregas/lotes?lote=${Number(destino.id)}`, "entregas");
    if (destino.tipo === "plan") return conHash("entregas/lotes?plan=1", "entregas");
    if (destino.tipo === "entregas") return conHash("entregas/lotes", "entregas");
    if (destino.tipo === "inspeccion") return conHash(`inspecciones/resumen?inspeccion=${Number(destino.id)}`, "inspecciones");
    if (destino.tipo === "inspecciones") return conHash("inspecciones/resumen", "inspecciones");
    if (destino.tipo === "banco") {
      abrirMisAsignaciones({ barrio: destino.barrio === "Sin barrio" ? "" : destino.barrio });
      return conHash("clandestinos/banco", "records");
    }
    return setWorkspaceView(destino.vista);
  };
  const navigateWithFocus = (view, focus) => { setCrossModuleFocus(focus ? { view, requestId: Date.now(), ...focus } : null); setWorkspaceView(view); };
  // Abre el registro de un evento de la actividad del equipo (campana o pantalla).
  const abrirActividadEquipo = (activity) => {
    const enlace = activity?.enlace;
    if (isManager && vistaGerencia(enlace) === "teamActivity") return setWorkspaceView("teamActivity");
    if (enlace?.view === "map" && isManager) return setWorkspaceView("fieldValidation");
    if (enlace?.view === "records" && enlace.fichaId) navigateWithFocus("records", { fichaId: enlace.fichaId });
    else if (enlace?.view === "entregas" && enlace.loteId) { window.location.hash = `entregas/lotes?lote=${Number(enlace.loteId)}`; setWorkspaceView("entregas"); }
    else if (enlace?.view === "banco") { window.location.hash = "clandestinos/banco"; setWorkspaceView("records"); }
    else if (enlace?.view === "inspecciones") {
      window.location.hash = enlace.inspeccionId ? `inspecciones/resumen?inspeccion=${Number(enlace.inspeccionId)}` : "inspecciones/ver";
      setWorkspaceView("inspecciones");
    }
    else {
      // Sin registro propio en el hash: se quita el del aviso anterior.
      if (window.location.hash) window.history.replaceState(null, "", window.location.pathname);
      if (enlace?.view === "reclamos") navigateWithFocus("reclamos", enlace.reclamoId ? { reclamoId: enlace.reclamoId } : null);
      else setWorkspaceView(enlace?.view || "teamActivity");
    }
  };
  const dashboardState = useDashboardState();
  const {
    dashboardNow,
    dashboardLastUpdatedAt,
    setDashboardLastUpdatedAt,
    dashboardRefreshing,
    setDashboardRefreshing,
    dashboardManualRefreshing,
    setDashboardManualRefreshing,
    dashboardConnectionStatus,
    setDashboardConnectionStatus
  } = dashboardState;
  const [rolePreviewAnchor, setRolePreviewAnchor] = useState(null);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY)
      ?? window.localStorage.getItem("aguaschol-sidebar-collapsed");
    return saved === null ? window.matchMedia?.("(max-width: 1100px)").matches : saved === "true";
  });
  const [showUserMenu, setShowUserMenu] = useState(false);
  const padronRequestState = usePadronRequestState();
  const {
    setPadronRequestTemplates,
    setPadronRequestForm,
    setPadronRequestResult,
    padronServiceReport,
    setSelectedAguasServiceBarrios
  } = padronRequestState;
  const barrioCodesState = useBarrioCodesState();
  const { barrioCodes, setBarrioCodes, setBarrioCodeForm } = barrioCodesState;
  const fieldMapState = useFieldMapState();
  const {
    mapPoints,
    setMapPoints,
    mapDiaryGroupsSummary,
    setMapDiaryGroupsSummary,
    selectedArchiveMapDiaryKey,
    mapReportSettingsByDate,
    setMapReportSettingsByDate,
    regulatorReportDiaryKeys,
    setSelectedMapPointId,
    setMapStatus,
    setMapDraft,
    setMapFocusRequest,
    mapDiaryDateKey
  } = fieldMapState;
  const padronState = usePadronState();
  const { padronMeta, setPadronMeta, setPadronImportSummary, setPadronFile } = padronState;
  const usersState = useUsersState();
  const {
    users,
    setUsers,
    selectedUserId,
    pendingDeleteRecord,
    setPendingDeleteRecord,
    latestUserResult,
    setLatestUserResult
  } = usersState;
  const auditState = useAuditState();
  const { auditLogs, setAuditLogs, loadingLogs, auditFilters, auditFiltersQuery } = auditState;
  const isAuthenticated = Boolean(session?.token) && sessionVerified;
  const soloConsulta = esConsulta(session?.user?.role);
  const accesoOperativo = isAuthenticated && !soloConsulta;
  const cacheCortes = useMemo(() => ({}), [session?.user?.id, session?.user?.role, session?.user?.preview, isAuthenticated]);
  useEffect(() => () => cacheCortes.control?.abort(), [cacheCortes]);
  const isAdmin = session?.user?.role === "admin";
  const isManager = session?.user?.role === "gerente";
  const isReadOnly = soloConsulta || isManager || Boolean(session?.user?.preview);
  const isTransport = session?.user?.role === "transport";
  const isFieldValidator = session?.user?.role === "validadora_campo";
  const mustChangePassword = Boolean(session?.user?.force_password_change);
  const passwordModalVisible = isAuthenticated && (mustChangePassword || showPasswordModal);
  const safeRecords = Array.isArray(records) ? records : [];
  const safeMapPoints = Array.isArray(mapPoints) ? mapPoints : [];
  const safeMapDiaryGroupsSummary = Array.isArray(mapDiaryGroupsSummary) ? mapDiaryGroupsSummary : [];
  const safeUsers = Array.isArray(users) ? users : [];
  const safeAuditLogs = Array.isArray(auditLogs) ? auditLogs : [];
  const safeBarrioCodes = Array.isArray(barrioCodes) ? barrioCodes : [];
  const getRecordBarrioName = useCallback(
    (record = {}, fallback = "Sin barrio") =>
      String(resolveBarrioFromPayload(record, safeBarrioCodes, fallback)).trim() || fallback,
    [safeBarrioCodes]
  );
  const selectedUser =
    safeUsers.find((user) => user.id === selectedUserId) ?? latestUserResult?.user ?? safeUsers[0] ?? null;
  const onlineUsers = useMemo(
    () => safeUsers.filter((user) => user.is_online),
    [safeUsers]
  );
  const mapDiaryData = useMapDiaryData({
    mapDiaryDateKey,
    mapReportSettingsByDate,
    regulatorReportDiaryKeys,
    safeMapDiaryGroupsSummary,
    safeMapPoints,
    selectedArchiveMapDiaryKey,
    setMapReportSettingsByDate
  });
  const fieldMapPoints = useFieldMapPoints({ ...mapDiaryData, ...fieldMapState, safeMapPoints });
  const mapReportModel = useMapReportData({ ...mapDiaryData, ...fieldMapState, ...fieldMapPoints, safeBarrioCodes });
  const isDirty = useMemo(() => {
    const baseline = form.id
      ? comparableFormShape(safeRecords.find((record) => record.id === form.id) ?? emptyForm)
      : comparableFormShape(draftForm ?? emptyForm);

    return (
      JSON.stringify(comparableFormShape(form)) !== JSON.stringify(baseline) || Boolean(selectedFile)
    );
  }, [draftForm, form, safeRecords, selectedFile]);
  const todayDateKey = getMapDiaryDateKey(new Date());
  const padronReportData = usePadronReportData({ ...padronState, ...padronRequestState });
  const { aguasServiceReportData, getAguasServiceBarrioName } = padronReportData;
  useEffect(() => {
    setSelectedAguasServiceBarrios((current) => {
      if (!current.length) return current;
      const validNames = new Set(aguasServiceReportData.barrios.map((barrio) => getAguasServiceBarrioName(barrio)));
      const next = current.filter((name) => validNames.has(name));
      return next.length === current.length ? current : next;
    });
  }, [aguasServiceReportData.barrios, getAguasServiceBarrioName]);

  const recordFilterModel = useRecordFilters({ ...recordsState, getRecordBarrioName, safeRecords, todayDateKey });

  // Mi perfil › Mi cuenta: el nombre nuevo se ve al momento en el saludo, el menú y la lista
  // de usuarios, y queda en la sesión guardada.
  const handleOwnNameChanged = (fullName) => {
    setSession((current) => {
      if (!current?.user) return current;
      const next = { ...current, user: { ...current.user, full_name: fullName } };
      try {
        window.localStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Sin almacenamiento local, la sesión en memoria ya tiene el nombre nuevo.
      }
      return next;
    });
    setUsers((current) => (Array.isArray(current) ? current.map((item) => (item.id === session?.user?.id ? { ...item, full_name: fullName } : item)) : current));
  };

  const clearSession = () => {
    window.localStorage.removeItem(AUTH_STORAGE_KEY);
    window.localStorage.removeItem(DRAFT_STORAGE_KEY);
    window.localStorage.removeItem(DRAFT_SAVED_AT_STORAGE_KEY);
    window.localStorage.removeItem(MI_DIA_STORAGE_KEY);
    window.sessionStorage.removeItem(MI_DIA_STORAGE_KEY);
    setSession(null);
    setSessionVerified(true);
    setLoginForm({ username: "", password: "" });
    setShowLoginPassword(false);
    setShowPasswordModal(false);
    setPasswordFeedback("");
    setPasswordForm({
      current_password: "",
      new_password: "",
      confirm_password: ""
    });
    setRecords([]);
    setUsers([]);
    setAuditLogs([]);
    setLatestUserResult(null);
    setLookupSearchMode("clave");
    setLookupQuery("");
    setLookupResult(null);
    setLookupFeedback("");
    setPadronRequestResult(null);
    setPadronRequestForm(defaultPadronRequestForm);
    setPadronRequestTemplates([]);
    setMapPoints([]);
    setMapDiaryGroupsSummary([]);
    setSelectedMapPointId(null);
    setMapStatus("Sincronizado");
    setMapDraft(emptyMapDraft);
    setMapFocusRequest(null);
    setLookupHistory(loadStoredLookupHistory());
    setDraftForm(null);
    setNotifiedRecordAlerts(loadStoredRecordNotifications());
    setPadronMeta(null);
    setPadronImportSummary(null);
    setPadronFile(null);
    setBarrioCodes([]);
    setBarrioCodeForm(emptyBarrioForm);
    setWorkspaceView("records");
    resetForm();
  };
  const apiSession = useApiSession({ clearSession, intentionalLogoutRef, session, sessionInvalidatingRef, setCargandoDatos });
  const { showAlert, apiFetch } = apiSession;
  // Puntos de campo guardados en el celular hasta que hay señal (Puntos GPS).
  const mapPointOutbox = useMapPointOutbox({
    apiFetch,
    session: soloConsulta ? null : session,
    setMapPoints: fieldMapState.setMapPoints,
    setMapDiaryGroupsSummary: fieldMapState.setMapDiaryGroupsSummary,
    onPointSent: (localId, point) => {
      fieldMapState.setSelectedMapPointId((current) => (current === localId ? point.id : current));
      fieldMapState.setEditingMapPointId((current) => (current === localId ? point.id : current));
    }
  });

  const lookupActions = useLookupActions({
    ...apiSession,
    ...lookupState,
    ...padronState,
    ...appShellState,
    clearSession,
    isAuthenticated: accesoOperativo
  });

  const selectedPhotoUrl = useMemo(() => {
    if (!form.foto_path) return "";
    const version = form.updated_at || Date.now();
    return buildPhotoUrl(form.foto_path, version);
  }, [form.foto_path, form.updated_at]);

  const localSelectedPhotoUrl = useMemo(() => {
    if (!selectedFile) return "";
    return URL.createObjectURL(selectedFile);
  }, [selectedFile]);

  const fieldDebtReports = createFieldDebtReports({
    ...mapDiaryData,
    ...apiSession,
    ...mapReportModel,
    ...fieldMapState,
    ...padronState,
    ...fieldMapPoints
  });
  const dashboardData = useDashboardData({
    ...mapDiaryData,
    ...padronState,
    ...recordFilterModel,
    ...dashboardState,
    ...fieldMapState,
    getRecordBarrioName,
    isAdmin,
    onlineUsers,
    safeAuditLogs,
    safeBarrioCodes,
    safeMapDiaryGroupsSummary,
    safeMapPoints,
    safeRecords,
    safeUsers,
    todayDateKey
  });
  const { dashboardLiveMetrics, dashboardLiveFeed, dashboardPriorityItems } = dashboardData;
  const { executiveReportData } = useExecutiveReportData({
    ...mapDiaryData,
    ...padronState,
    ...dashboardData,
    ...fieldMapState,
    ...mapReportModel,
    ...padronRequestState,
    ...recordFilterModel,
    getRecordBarrioName,
    onlineUsers,
    safeAuditLogs,
    safeBarrioCodes,
    safeMapPoints,
    safeRecords,
    safeUsers
  });
  const { handleDownloadExecutiveReportPdf } = createExecutiveReportPdf({
    ...mapDiaryData,
    ...apiSession,
    ...recordFilterModel,
    executiveReportData,
    safeAuditLogs,
    safeMapPoints,
    safeRecords,
    safeUsers
  });
  const reportMapActions = useReportMapActions({
    ...apiSession,
    ...mapDiaryData,
    ...fieldMapState,
    ...fieldMapPoints,
    clearSession,
    reportMapCaptureRef,
    safeBarrioCodes,
    safeMapPoints
  });
  const { handleDownloadRegulatorEvidencePdf } = createRegulatorEvidencePdf({
    ...mapDiaryData,
    ...apiSession,
    ...reportMapActions,
    ...fieldMapState,
    ...sessionState,
    ...fieldMapPoints,
    isAdmin,
    safeAuditLogs,
    safeBarrioCodes,
    safeMapPoints,
    safeUsers
  });
  const mapReportPrinters = createMapReportPrinters({
    ...mapDiaryData,
    ...apiSession,
    ...fieldDebtReports,
    ...reportMapActions,
    ...mapReportModel,
    ...fieldMapState,
    safeBarrioCodes
  });
  const printBatchSelection = usePrintBatchSelection({ ...recordsState, ...recordFilterModel, getRecordBarrioName, safeRecords });
  const recordLoaders = createRecordLoaders({ ...apiSession, ...recordsState, clearSession, isAdmin, isAuthenticated });
  const { loadRecordSummary } = recordLoaders;
  const fichaPrinting = createFichaPrinting({
    ...apiSession,
    ...printBatchSelection,
    ...recordsState,
    ...recordLoaders,
    getRecordBarrioName,
    selectedPhotoUrl
  });
  const { handlePrintFicha, handlePrintAviso, printLote } = fichaPrinting;
  const cobranza = useCobranza({ apiFetch, habilitada: isAdmin && isAuthenticated && !session?.user?.preview,
    usuario: session?.user?.id, fecha: padronServiceReport?.source?.updated_at, setWorkspaceView });
  const regularizaciones=useRegularizaciones(apiFetch,isAdmin && isAuthenticated && !session?.user?.preview ? session.user.id : null,
    padronServiceReport?.source?.updated_at,workspaceView==="records");
  const [consultaTab, setConsultaTab] = useState("todos");
  const vistasConsultas = useMemo(() => ({}), [session?.token, session?.user?.role, session?.user?.preview, isAuthenticated]);
  const informeServicios = useMemo(() => ({}), [session?.token, isAdmin, isAuthenticated]);
  useEffect(() => () => { informeServicios.pendiente = null; }, [informeServicios]);
  const padronDataActions = createPadronDataActions({
    informeServicios,
    ...apiSession,
    ...padronRequestState,
    ...lookupActions,
    ...padronState,
    ...dashboardState,
    ...fieldMapState,
    ...lookupState,
    ...appShellState,
    clearSession,
    isAdmin,
    isAuthenticated
  });
  const padronReportPrinters = createPadronReportPrinters({
    ...apiSession,
    ...padronReportData,
    ...padronState,
    ...dashboardData,
    ...padronDataActions,
    ...fichaPrinting,
    ...padronRequestState,
    ...recordsState,
    getRecordBarrioName,
    safeBarrioCodes
  });

  const { loadUsers } = createUserLoaders({ ...apiSession, ...usersState, clearSession, isAdmin, isAuthenticated });
  const auditLoaders = createAuditLoaders({ ...apiSession, ...auditState, clearSession, isAdmin, isAuthenticated });
  const { loadAuditLogs } = auditLoaders;
  const userAdminActions = createUserAdminActions({ ...apiSession, ...usersState, ...auditLoaders, clearSession, loadUsers });
  const { handleDeleteUser } = userAdminActions;
  const padronAdminActions = createPadronAdminActions({ ...apiSession, ...padronState, ...padronDataActions, ...dashboardState, clearSession });
  const auditActions = createAuditActions({ ...apiSession, ...auditState });
  const authActions = createAuthActions({
    ...apiSession,
    ...auditLoaders,
    ...sessionState,
    ...appShellState,
    clearSession,
    intentionalLogoutRef,
    sessionInvalidatingRef
  });
  const { handleLogout } = authActions;
  const fieldMapActions = createFieldMapActions({
    ...apiSession,
    session,
    ...fieldMapState,
    ...fieldMapPoints,
    ...mapPointOutbox,
    clearSession,
    isAdmin,
    safeBarrioCodes,
    safeMapPoints
  });
  const appNavigation = useAppNavigation({
    previewRole: session?.user?.preview ? session.user.role : null,
    isManager,
    ...mapDiaryData,
    ...mapReportModel,
    ...padronState,
    ...padronRequestState,
    ...fieldMapPoints,
    ...appShellState,
    isAdmin,
    isFieldValidator,
    safeAuditLogs,
    safeBarrioCodes,
    safeRecords,
    safeUsers
  });
  const { sidebarNavigationSections } = appNavigation;
  // Cobranza vive dentro de Consultas: su menú abre esa pestaña. En la vista previa de rol no existe.
  const abrirMenu = (key) => {
    if (key === "cobranza" && cobranza) return cobranza.abrir("resumen");
    if (key === "requests" && cobranza) return cobranza.consultar();
    setWorkspaceView(key === "cobranza" ? "requests" : key);
  };
  const barrioCodeActions = createBarrioCodeActions({ ...apiSession, ...barrioCodesState, clearSession, isAuthenticated });
  const mapDataLoaders = createMapDataLoaders({
    ...apiSession,
    ...mapDiaryData,
    ...fieldMapState,
    clearSession,
    isAdmin,
    isAuthenticated,
    mapPointsRequestRef,
    safeMapPoints
  });
  const { loadMapDiaryGroups } = mapDataLoaders;
  const recordFormActions = createRecordFormActions({
    ...apiSession,
    ...recordsState,
    ...recordLoaders,
    ...usersState,
    getRecordBarrioName,
    safeBarrioCodes,
    sheetRef
  });
  const { resetForm, handleDeleteArchivedRecord } = recordFormActions;
  const lookupRecordBridge = createLookupRecordBridge({
    ...apiSession,
    clearSession,
    navigateWithFocus,
    safeBarrioCodes,
    showAlert
  });
  useRecordEffects({
    ...recordFilterModel,
    ...recordsState,
    ...barrioCodeActions,
    ...recordLoaders,
    ...dashboardState,
    ...appShellState,
    getRecordBarrioName,
    isAdmin,
    isAuthenticated: isAuthenticated && !isReadOnly,
    localSelectedPhotoUrl,
    safeBarrioCodes
  });
  useFieldMapEffects({
    ...mapDiaryData,
    ...apiSession,
    ...fieldMapState,
    ...mapDataLoaders,
    ...mapReportModel,
    ...padronState,
    ...fieldMapPoints,
    ...appShellState,
    isAdmin,
    isAuthenticated: isAuthenticated && !isReadOnly,
    mapPointsRequestRef,
    safeBarrioCodes
  });
  const { refreshDashboard } = useDashboardRefresh({
    isAdmin,
    isAuthenticated: accesoOperativo,
    loadAuditLogs,
    loadMapDiaryGroups,
    loadRecordSummary,
    setDashboardConnectionStatus,
    setDashboardLastUpdatedAt,
    setDashboardRefreshing,
    workspaceView
  });
  useAdminDataEffects({
    ...apiSession,
    ...padronState,
    ...auditState,
    ...padronDataActions,
    ...auditLoaders,
    ...barrioCodeActions,
    ...mapDataLoaders,
    ...recordLoaders,
    ...appShellState,
    isAdmin,
    isAuthenticated,
    loadUsers,
    refreshDashboard,
    enCobranza: workspaceView === "requests" && Boolean(cobranza && (cobranza.destino?.vista || consultaTab === "cobranza"))
  });
  useAppShellEffects({
    ...apiSession,
    ...sessionState,
    ...fieldMapState,
    ...appShellState,
    clearSession,
    intentionalLogoutRef,
    isAdmin,
    isAuthenticated,
    isFieldValidator,
    mustChangePassword,
    sessionInvalidatingRef,
    setShowUserMenu,
    sidebarCollapsed
  });
  const auditView = useAuditView({ auditFilters, auditFiltersQuery, loadingLogs, safeAuditLogs });
  if (session?.token && !sessionVerified) {
    return (
      <div className="ingreso-espera" role="status" aria-live="polite">
        <GotaMarca />Validando sesión…
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <LoginScreen
        model={{ ...sessionState, ...authActions }}
      />
    );
  }

  if (isManager && !canOpenWorkspace("gerente", workspaceView)) return <ModuleSkeleton title="Gerencia" />;
  if (session.user.preview?.expired) return <><RolePreviewBar session={session} /><section className="role-preview-expired"><h1>La prueba de perfil venció</h1><p>Vuelve a administrador para seguir trabajando. Tu cuenta nunca dejó de ser administradora.</p></section></>;

  if (soloConsulta) return <>
    <Toaster position="top-right" richColors closeButton />
    <RolePreviewBar session={session} />
    {passwordModalVisible && <PasswordChangeModal model={{ ...sessionState, ...authActions, mustChangePassword }} />}
    {!mustChangePassword && <ConsultaCuentas key={session.user.id} apiFetch={apiFetch} user={session.user} session={session} showAlert={showAlert}
      onLogout={handleLogout} onPassword={()=>setShowPasswordModal(true)} />}
  </>;

  return (
    <div
      className={[
        "page-shell",
        sidebarCollapsed ? "sidebar-collapsed" : "",
        ["requests", "mapReports", "mapAnalytics"].includes(workspaceView) ? "reports-layout-mode" : "",
        workspaceView === "mapReports" ? "map-reports-mode" : "",
        workspaceView === "dashboard" ? "dashboard-refactor-mode" : ""
      ].filter(Boolean).join(" ")}
    >
      {authFx ? (
        <div className={`auth-fx auth-fx-${authFx.mode}`}>
          <div className="auth-fx-card">
            <span className="auth-fx-dot" />
            <strong>{authFx.text}</strong>
          </div>
        </div>
      ) : null}
      <Toaster position="top-right" richColors closeButton duration={5000} visibleToasts={3} />
      {passwordModalVisible ? (
        <PasswordChangeModal
          model={{ ...sessionState, ...authActions, mustChangePassword }}
        />
      ) : null}
      {pendingDeleteRecord ? (
        <ConfirmDeleteRecordModal
          model={{ handleDeleteArchivedRecord, pendingDeleteRecord, setPendingDeleteRecord }}
        />
      ) : null}
      <FieldDebtDialog
        model={{ ...mapDiaryData, ...fieldMapState, ...mapReportModel, ...fieldDebtReports }}
      />
      <MapDiaryArchiveDialog
        model={{
          ...mapDiaryData,
          ...fieldMapState,
          ...mapDataLoaders,
          setSidebarCollapsed,
          sidebarCollapsed
        }}
      />
      <PrintBatchDialog
        model={{
          ...fichaPrinting,
          ...recordsState,
          ...printBatchSelection,
          ...recordFormActions,
          getRecordBarrioName
        }}
      />
      <PrintComparisonDialog
        model={{ ...dashboardData, ...padronReportPrinters, ...recordsState, getRecordBarrioName }}
      />
      <DashboardAlertsDialog
        model={{
          ...recordsState,
          ...dashboardData,
          ...dashboardState,
          ...fichaPrinting,
          ...recordFormActions,
          ...printBatchSelection,
          ...appShellState
        }}
      />
      <AuditReportViewerDialog
        model={{ ...auditLoaders, ...auditState }}
      />
      <RolePreviewBar session={session} />
      <UpdateNotice session={session} />
      {rolePreviewAnchor ? <RolePreviewPicker session={session} anchor={rolePreviewAnchor} onClose={() => setRolePreviewAnchor(null)} /> : null}
      <AppHeader
        model={{
          cobranza,
          regularizaciones,
          navigateWithFocus,
          ...mapDiaryData,
          ...apiSession,
          ...dashboardData,
          ...appNavigation,
          ...appShellState,
          ...mapReportPrinters,
          ...fieldMapActions,
          ...authActions,
          ...fieldDebtReports,
          ...auditLoaders,
          ...mapDataLoaders,
          ...padronDataActions,
          ...fieldMapState,
          ...auditState,
          ...lookupState,
          ...mapReportModel,
          ...reportMapActions,
          ...recordsState,
          ...sessionState,
          ...padronState,
          ...fieldMapPoints,
          executiveReportData,
          handleDownloadExecutiveReportPdf,
          isAdmin,
          isDirty,
          onlineUsers,
          safeAuditLogs,
          safeMapPoints,
          safeRecords,
          setShowUserMenu,
          showUserMenu,
          abrirActividadEquipo
        }}
      />
      <AppSidebar
        sections={cobranza ? sidebarNavigationSections.map(s => s.key === "gestion" ? {...s, items:[{key:"cobranza",label:"Cobranza",icon:"records"}, ...s.items]} : s) : sidebarNavigationSections}
        activeKey={workspaceView === "requests" && cobranza && consultaTab === "cobranza" ? "cobranza" : workspaceView}
        collapsed={sidebarCollapsed}
        mobileOpen={showMobileModuleMenu}
        userName={session?.user?.full_name || session?.user?.username || "Usuario"}
        userRole={roleLabel(session?.user?.role)}
        onToggleCollapsed={() => setSidebarCollapsed((current) => !current)}
        onNavigate={abrirMenu}
        onPrefetch={prefetchModule}
        homeKey={session.user.preview && isTransport ? "transport" : getDefaultWorkspaceView(session?.user?.role)}
        profileKey={isManager ? "dashboard" : session.user.preview ? (isTransport ? "transport" : "inspecciones") : "profile"}
        onCloseMobile={closeMobileModuleMenu}
        onChangePassword={session.user.preview ? null : () => setShowPasswordModal(true)}
        onRolePreview={session.user.role === "admin" && !session.user.preview ? (anchor) => setRolePreviewAnchor((current) => (current ? null : anchor)) : null}
        rolePreviewOpen={Boolean(rolePreviewAnchor)}
        onLogout={handleLogout}
      />
      {isManager && ["dashboard", "requests"].includes(workspaceView) ? (
        <Suspense fallback={<ModuleSkeleton title="Gerencia" />}><ManagerDashboardWorkspace showAlert={showAlert} apiFetch={apiFetch} navigate={setWorkspaceView} reportsOnly={workspaceView === "requests"} /></Suspense>
      ) : workspaceView === "dashboard" ? (
        <Suspense fallback={<ModuleSkeleton title="el tablero" />}>
          <DashboardWorkspace model={{
            apiFetch: isAdmin ? apiFetch : null,
            menus: sidebarNavigationSections.flatMap((section) => section.items),
            abrirMenu,
            cacheCortes,
            userName: session?.user?.full_name || session?.user?.username || "admin",
            connectionStatus: dashboardConnectionStatus,
            refreshing: dashboardRefreshing,
            manualRefreshing: dashboardManualRefreshing,
            refresh: async () => {
              setDashboardManualRefreshing(true);
              try {
                await refreshDashboard({ force: true });
              } finally {
                setDashboardManualRefreshing(false);
              }
            },
            syncLabel: dashboardConnectionStatus === "retrying" ? "Reintentando conexión…" : dashboardRefreshing ? "Actualizando…" : `Sincronizado ${formatDashboardSyncRelativeTime(dashboardLastUpdatedAt, dashboardNow)}`,
            // Hora de las cifras para el encabezado de la página ("cifras de las 08:42").
            lastUpdatedAt: dashboardLastUpdatedAt,
            metrics: dashboardLiveMetrics,
            debtBarrios: Array.isArray(padronServiceReport?.barrios) ? padronServiceReport.barrios : [],
            // El informe de servicios llega agregado por barrio; las cuentas de
            // un servicio se piden aparte, solo cuando alguien abre el desglose.
            fetchServiceAccounts: async (field, limit = 25) => {
              const response = await apiFetch(`/claves/services/accounts?field=${encodeURIComponent(field)}&limit=${encodeURIComponent(limit)}`);
              const data = await response.json();
              if (!response.ok) throw new Error(data.message || "No fue posible cargar las cuentas del servicio.");
              return data;
            },
            // Diferencias entre el lote FoxPro activo y el anterior (o el que se elija).
            fetchCorte: async (params, signal) => {
              const response = await apiFetch(`/claves/padron/lotes/tablero?${new URLSearchParams(params)}`, { signal });
              if (!response.ok) throw new Error("No se pudo consultar el corte.");
              return response.json();
            },
            fetchLotesComparacion: async (anterior = "") => {
              const response = await apiFetch(`/claves/padron/lotes/comparacion${anterior ? `?anterior=${encodeURIComponent(anterior)}` : ""}`);
              const data = await response.json();
              if (!response.ok) throw new Error(data.message || "No fue posible comparar los lotes del padrón.");
              return data;
            },
            // Contador de facturas entregadas del ciclo (Control de entregas).
            fetchAvanceEntregas: async () => {
              const response = await apiFetch("/entregas/avance-mes");
              const data = await response.json();
              if (!response.ok) throw new Error(data.message || "No fue posible consultar el avance de entregas.");
              return data;
            },
            fetchReclamos: async () => {
              const response = await apiFetch("/entregas/reclamos");
              if (!response.ok) throw new Error("No se pudieron consultar los reclamos.");
              return response.json();
            },
            debtSummary: padronServiceReport?.summary?.deuda || {},
            padronTotals: {
              records: Number(padronServiceReport?.summary?.total_records || 0),
              barrios: Number(padronServiceReport?.summary?.total_barrios || 0),
              // Fecha de la ultima carga del padron: de ese corte salen las cifras.
              updatedAt: padronMeta?.updated_at || null
            },
            onlineUsers: onlineUsers.map((user) => ({ ...user, roleLabel: roleLabel(user.role) })),
            attention: dashboardPriorityItems,
            alertas: dashboardData.dashboardAlertCounts,
            abrirAlertas: filtro => {
              dashboardState.setDashboardAlertFilter(filtro);
              recordsState.setShowDashboardAlertsModal(true);
            },
            feed: dashboardLiveFeed,
            prefetchModule,
            navigate: setWorkspaceView
          }} />
        </Suspense>
      ) : workspaceView === "profile" ? (
        <main className="profile-layout">
          <Suspense fallback={<ModuleSkeleton title="mi perfil" toolbar={false} rows={5} />}>
            <MyProfileWorkspace
              apiFetch={apiFetch}
              isAdmin={isAdmin}
              safeUsers={safeUsers}
              session={session}
              showAlert={showAlert}
              initialTargetUserId={notificationUserId}
              onTargetUserSelected={() => setNotificationUserId(null)}
              onChangePassword={session.user.preview ? null : () => setShowPasswordModal(true)}
              onOwnNameChanged={handleOwnNameChanged}
            />
          </Suspense>
        </main>
      ) : workspaceView === "teamActivity" && (isAdmin || isManager) ? (
        <main className="team-activity-layout">
          <Suspense fallback={<ModuleSkeleton title="la actividad del equipo" toolbar={false} rows={6} />}>
            <TeamActivityWorkspace apiFetch={apiFetch} session={session} onOpen={abrirActividadEquipo} />
          </Suspense>
        </main>
      ) : workspaceView === "pozos" && (isAdmin || isManager) ? (
        <Suspense fallback={<ModuleSkeleton title="los pozos" />}>
          <PozosWorkspace apiFetch={apiFetch} isAdmin={isAdmin} />
        </Suspense>
      ) : workspaceView === "barriosSinAguas" && (isAdmin || isManager) ? (
        <Suspense fallback={<ModuleSkeleton title="los barrios sin Aguas" toolbar={false} rows={6} />}>
          <BarriosSinAguasWorkspace apiFetch={apiFetch} />
        </Suspense>
      ) : workspaceView === "fallas" && (isAdmin || isManager) ? (
        <main className="team-activity-layout">
          <Suspense fallback={<ModuleSkeleton title="las fallas del equipo" toolbar={false} rows={6} />}>
            <FallasWorkspace apiFetch={apiFetch} session={session} />
          </Suspense>
        </main>
      ) : workspaceView === "railwayUsage" ? (
        <main className="railway-usage-layout">
          <Suspense fallback={<ModuleSkeleton title="uso en Railway" toolbar={false} rows={4} />}>
            <RailwayUsageWorkspace apiFetch={apiFetch} />
          </Suspense>
        </main>
      ) : workspaceView === "executiveReport" ? (
      <main className="operaciones-layout">
        <MapaOperaciones apiFetch={apiFetch} onGo={setWorkspaceView} onDownloadMemoria={handleDownloadExecutiveReportPdf} />
      </main>
      ) : workspaceView === "transport" ? (
      <main className="layout transport-layout-page">
        <section className="preview-panel transport-preview-panel">
          <Suspense fallback={<ModuleSkeleton title="transporte" />}>
            <TransportWorkspace
              apiFetch={apiFetch}
              clearSession={clearSession}
              isActive={workspaceView === "transport" && isAuthenticated}
              isAdmin={isAdmin}
              session={session}
              showAlert={showAlert}
            />
          </Suspense>
        </section>
      </main>
      ) : workspaceView === "inspecciones" ? (
      <Suspense fallback={<ModuleSkeleton title="Inspecciones" />}>
        <InspeccionesPage
          apiFetch={apiFetch}
          session={session}
          showAlert={showAlert}
          focusRequest={crossModuleFocus?.view === "inspecciones" ? crossModuleFocus : null}
          onFocusConsumed={() => setCrossModuleFocus(null)}
        />
      </Suspense>
      ) : workspaceView === "entregas" ? (
      <Suspense fallback={<ModuleSkeleton title="Control de entregas" />}>
        <EntregasPage apiFetch={apiFetch} session={session} showAlert={showAlert} navigate={navigateWithFocus} />
      </Suspense>
      ) : workspaceView === "midia" && ROLES_CAMPO.includes(session?.user?.role) ? (
      <main className="midia-layout">
        <Suspense fallback={<ModuleSkeleton title="tu día" toolbar={false} rows={5} />}>
          <MiDiaWorkspace apiFetch={apiFetch} session={session} onIr={irDesdeMiDia} />
        </Suspense>
      </main>
      ) : workspaceView === "reclamos" && !isTransport ? (
      <main className="reclamos-layout">
        <Suspense fallback={<ModuleSkeleton title="los reclamos de entrega" toolbar={false} rows={6} />}>
          <ReclamosWorkspace
            apiFetch={apiFetch}
            session={session}
            showAlert={showAlert}
            focusRequest={crossModuleFocus?.view === "reclamos" ? crossModuleFocus : null}
            onFocusConsumed={() => setCrossModuleFocus(null)}
          />
        </Suspense>
      </main>
      ) : workspaceView === "servicios" && isAdmin ? (
      <main className="reclamos-layout">
        <Suspense fallback={<ModuleSkeleton title="los reclamos de servicio" toolbar={false} rows={6} />}>
          <ServiciosWorkspace apiFetch={apiFetch} session={session} showAlert={showAlert} />
        </Suspense>
      </main>
      ) : workspaceView === "notes" && isAdmin ? (
      <Suspense fallback={<ModuleSkeleton title="Apuntes" />}>
        <NotesPage
          apiFetch={apiFetch}
          onSendToInspeccion={(note) => navigateWithFocus("inspecciones", {
            from_note_id: note.id,
            trabajo_solicitado: [note.title, note.content].map((part) => String(part || "").trim()).filter(Boolean).join("\n")
          })}
        />
      </Suspense>
      ) : workspaceView === "sigTerritorial" ? (
        <Suspense fallback={<ModuleSkeleton title="SIG Territorial" toolbar={false} rows={4} />}>
          <SigTerritorialWorkspace
            apiFetch={apiFetch}
            session={session}
            showAlert={showAlert}
            focusRequest={crossModuleFocus?.view === "sigTerritorial" ? crossModuleFocus : null}
            onFocusConsumed={() => setCrossModuleFocus(null)}
            onOpenFieldValidation={(payload) => navigateWithFocus("fieldValidation", payload)}
            onCreateInspection={(payload) => navigateWithFocus("inspecciones", {
              clave_catastral: payload?.clave_catastral || payload?.catastro_clave || "",
              abonado: payload?.abonado_actual?.abonado || payload?.abonado || "",
              abonado_nombre: payload?.abonado_actual?.nombre || payload?.inquilino || "",
              barrio: payload?.barrio || "",
              referencia: `SIG Territorial · lote ${payload?.numero_lote || payload?.id || ""}`.trim()
            })}
            onOpenFicha={(payload) => navigateWithFocus("records", { fichaId: payload?.id, clave_catastral: payload?.clave_catastral })}
          />
        </Suspense>
      ) : workspaceView === "records" ? (
      <Suspense fallback={<ModuleSkeleton title="Clandestinos" />}>
        <ClandestinosPage
          regularizaciones={regularizaciones}
          apiFetch={apiFetch}
          session={session}
          showAlert={showAlert}
          navigate={setWorkspaceView}
          focusRequest={crossModuleFocus?.view === "records" ? crossModuleFocus : null}
          onFocusConsumed={() => setCrossModuleFocus(null)}
          onPrintFicha={handlePrintFicha}
          onPrintAviso={handlePrintAviso}
          onPrintLote={printLote}
          command={clandestinosCommand}
          onStatusChange={setClandestinosStatus}
        />
      </Suspense>
      ) : workspaceView === "lookup" ? (
        <Suspense fallback={<ModuleSkeleton title="la búsqueda" />}>
          <LookupWorkspace
            model={{
              ...apiSession,
              ...lookupRecordBridge,
              ...padronState,
              ...padronAdminActions,
              ...lookupActions,
              ...lookupState,
              readOnly: isReadOnly
            }}
          />
        </Suspense>
      ) : workspaceView === "importacion" ? (
        <Suspense fallback={<main className="import-workspace"><ModuleSkeleton title="la importación" /></main>}>
          <ImportacionWorkspace apiFetch={apiFetch} showAlert={showAlert} />
        </Suspense>
      ) : workspaceView === "padron" ? (
        <Suspense fallback={<ModuleSkeleton title="el padrón" />}>
          <PadronWorkspace
            model={{ ...padronState, ...padronAdminActions, ...padronDataActions }}
          />
        </Suspense>
      ) : workspaceView === "map" ? (
        <Suspense fallback={<ModuleSkeleton title="el mapa" />}>
          <FieldMapWorkspace
            model={{
              ...mapDiaryData,
              ...fieldMapActions,
              ...fieldMapState,
              ...mapReportPrinters,
              ...fieldMapPoints,
              ...mapDataLoaders,
              ...appShellState,
              ...mapPointOutbox,
              isAdmin,
              showAlert,
              userName: session?.user?.full_name || session?.user?.username || ""
            }}
          />
        </Suspense>
      ) : workspaceView === "planos" ? (
        <Suspense fallback={<ModuleSkeleton title="planos y croquis" toolbar={false} rows={4} />}>
          <PlanosWorkspace apiFetch={apiFetch} isAdmin={isAdmin} readOnly={isReadOnly} users={safeUsers} />
        </Suspense>
      ) : workspaceView === "fieldValidation" ? (
        <Suspense fallback={<ModuleSkeleton title="la validación de campo" />}>
          <FieldValidationWorkspace
            readOnly={isReadOnly}
            apiFetch={apiFetch}
            apiUrl={API_URL}
            barrioCodes={safeBarrioCodes}
            isActive={workspaceView === "fieldValidation" && isAuthenticated}
            focusRequest={crossModuleFocus?.view === "fieldValidation" ? crossModuleFocus : null}
            onFocusConsumed={() => setCrossModuleFocus(null)}
            onOpenSig={(payload) => navigateWithFocus("sigTerritorial", payload)}
          />
        </Suspense>
      ) : (
        <Suspense fallback={<ModuleSkeleton title="administración" />}>
          <AdminWorkspace
            model={{
              vistasConsultas, cobranza: cobranza && {...cobranza,onTab:setConsultaTab},
              ...mapDiaryData,
              ...apiSession,
              ...auditView,
              ...reportMapActions,
              ...padronReportData,
              ...padronState,
              ...auditState,
              ...barrioCodesState,
              ...usersState,
              ...mapReportModel,
              ...fieldMapState,
              ...auditActions,
              ...barrioCodeActions,
              ...userAdminActions,
              ...padronReportPrinters,
              ...fieldDebtReports,
              ...mapReportPrinters,
              ...auditLoaders,
              ...padronDataActions,
              ...fieldMapActions,
              ...mapDataLoaders,
              ...padronRequestState,
              ...sessionState,
              ...appShellState,
              ...fieldMapPoints,
              handleDownloadRegulatorEvidencePdf,
              loadUsers,
              safeAuditLogs,
              safeBarrioCodes,
              safeUsers,
              selectedUser
            }}
          />
        </Suspense>
      )}
    </div>
  );
}

export default App;
