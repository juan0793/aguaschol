import { useEffect } from "react";
import { DASHBOARD_REFRESH_INTERVAL_MS, PRESENCE_REFRESH_MS } from "../constants/workspace";

export function useAdminDataEffects({
  apiFetch,
  auditFilters,
  auditFiltersQuery,
  enCobranza,
  isAdmin,
  isAuthenticated,
  loadAlcaldiaMeta,
  loadAuditLogs,
  loadBarrioCodes,
  loadMapDiaryGroups,
  loadMapPoints,
  loadPadronBatches,
  loadPadronMeta,
  loadPadronRequestMeta,
  loadPadronServiceReport,
  loadRecords,
  loadUsers,
  refreshDashboard,
  setAuditFiltersQuery,
  workspaceView
}) {
  useEffect(() => {
    if (!isAuthenticated || !isAdmin) {
      return;
    }

    if (workspaceView === "users") {
      loadUsers();
    }

    if (workspaceView === "padron") {
      loadPadronMeta();
      loadPadronBatches();
      loadAlcaldiaMeta();
      loadBarrioCodes({ silent: true });
    }

    if (workspaceView === "barrioCodes") {
      loadBarrioCodes();
    }

    if (workspaceView === "dashboard") {
      loadPadronServiceReport({ silent: true, reutilizar: true });
    }

  }, [isAuthenticated, isAdmin, workspaceView]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || workspaceView !== "requests") return undefined;
    // Cobranza no usa estos datos: se piden después, para no competir con su lista.
    const espera = window.setTimeout(() => {
      loadPadronServiceReport({ silent: true, reutilizar: true });
      loadPadronRequestMeta();
      loadPadronMeta();
      loadAlcaldiaMeta();
      loadBarrioCodes({ silent: true });
    }, enCobranza ? 2500 : 0);
    return () => window.clearTimeout(espera);
  }, [isAuthenticated, isAdmin, workspaceView, enCobranza]);

  useEffect(() => {
    if (isAuthenticated && isAdmin && workspaceView === "logs") loadAuditLogs();
  }, [auditFiltersQuery, isAuthenticated, isAdmin, workspaceView]);

  useEffect(() => {
    const timeoutId = window.setTimeout(() => setAuditFiltersQuery(auditFilters), 320);
    return () => window.clearTimeout(timeoutId);
  }, [auditFilters]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || !["dashboard", "requests"].includes(workspaceView)) {
      return undefined;
    }

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === "visible") loadPadronServiceReport({ silent: true });
      // El padrón cambia con cada lote importado, no de minuto a minuto.
    }, 5 * 60 * 1000);

    return () => window.clearInterval(intervalId);
  }, [isAuthenticated, isAdmin, workspaceView]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) return undefined;

    const handleReportGenerated = async (event) => {
      const detail = event.detail || {};
      if (!detail.reportId) return;

      try {
        const response = await apiFetch("/users/audit-logs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            report_id: detail.reportId,
            title: detail.title || detail.reportId,
            report_type: detail.reportType || "print-report",
            page_size: detail.pageSize || "Letter portrait",
            page_margin: detail.pageMargin || "10mm",
            body_class_name: detail.bodyClassName || "",
            body_markup: detail.bodyMarkup || "",
            summary: `Reporte generado: ${detail.title || detail.reportId}`,
            details: {
              title: detail.title || "Reporte",
              report_type: detail.reportType || "print-report",
              generated_at: detail.createdAt || new Date().toISOString(),
              archive_available: Boolean(detail.bodyMarkup)
            }
          })
        });

        if (response.ok && workspaceView === "logs") {
          loadAuditLogs({ silent: true });
        }
      } catch {
        // La auditoria no debe interrumpir la vista previa ni la impresion.
      }
    };

    window.addEventListener("aguaschol:report-generated", handleReportGenerated);
    return () => window.removeEventListener("aguaschol:report-generated", handleReportGenerated);
  }, [apiFetch, isAuthenticated, isAdmin, workspaceView]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin) {
      return undefined;
    }

    loadUsers({ silent: true });

    const refreshOnlineUsers = () => {
      if (document.visibilityState === "visible") {
        loadUsers({ silent: true });
      }
    };

    const intervalId = window.setInterval(refreshOnlineUsers, PRESENCE_REFRESH_MS);
    document.addEventListener("visibilitychange", refreshOnlineUsers);
    window.addEventListener("focus", refreshOnlineUsers);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshOnlineUsers);
      window.removeEventListener("focus", refreshOnlineUsers);
    };
  }, [isAuthenticated, isAdmin]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || workspaceView !== "dashboard") {
      return undefined;
    }

    refreshDashboard();
    loadPadronMeta({ silent: true });
    loadAlcaldiaMeta({ silent: true });

    const intervalId = window.setInterval(refreshDashboard, DASHBOARD_REFRESH_INTERVAL_MS);
    document.addEventListener("visibilitychange", refreshDashboard);
    window.addEventListener("focus", refreshDashboard);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", refreshDashboard);
      window.removeEventListener("focus", refreshDashboard);
    };
  }, [isAuthenticated, isAdmin, refreshDashboard, workspaceView]);

  useEffect(() => {
    if (!isAuthenticated || !isAdmin || workspaceView !== "executiveReport") {
      return undefined;
    }

    loadRecords("", "active", { silent: true });
    loadMapDiaryGroups({ silent: true });
    loadMapPoints({ silent: true });
    // El informe muestra el total del padrón maestro y de Alcaldía: sin esto salía 0 si se
    // abría sin haber pasado antes por el tablero, el padrón o los informes.
    loadPadronMeta({ silent: true });
    loadAlcaldiaMeta({ silent: true });
    return undefined;
  }, [isAuthenticated, isAdmin, workspaceView]);
}
