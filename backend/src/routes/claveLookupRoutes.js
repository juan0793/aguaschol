import { consultaCuentas } from "../services/consultaCuentas.js";
import { buscadorClaves } from "../services/buscadorClaves.js";
import { getTerceraEdad, subirTerceraEdad } from "../services/terceraEdadService.js";
import { CONSULTA_ROLES } from "../utils/userRoles.js";
import { Router } from "express";
import { cobranza } from "../controllers/cobranzaController.js";
import {
  compareAlcaldia,
  getBarriosSinAguasHandler,
  getClavesBarrioAlcaldiaHandler,
  getComparacionLotesHandler,
  getCiudad,
  getTableroCortes,
  downloadPadron,
  getAlcaldiaMeta,
  getPadronBarrioAccounts,
  getPadronMeta,
  getPadronRequestMeta,
  getPadronServiceAccounts,
  getPadronServiceReport,
  reprocessPadron,
  runPadronRequest,
  searchAlcaldia,
  searchClave,
  sugerirPadron,
  syncPadron,
  uploadAlcaldia,
  uploadPadron
} from "../controllers/claveLookupController.js";
import { requireAdmin, requireAuth, requireRoles } from "../middleware/authMiddleware.js";
import { padronUpload } from "../middleware/padronUpload.js";

const router = Router();

router.get("/consulta", requireRoles(...CONSULTA_ROLES, "admin"), consultaCuentas);
// Buscar clave de administración, técnicos y Gerencia. El plano es el mismo del Tablero.
const BUSCADOR_ROLES = ["admin", "operator", "validadora_campo", "gerente"];
router.get("/buscador", requireRoles(...BUSCADOR_ROLES), buscadorClaves);
router.get("/buscador/plano", requireRoles(...BUSCADOR_ROLES), getCiudad);
router.get("/meta", requireRoles("admin", "gerente"), getPadronMeta);
router.get("/alcaldia/meta", requireRoles("admin", "gerente"), getAlcaldiaMeta);
router.get("/alcaldia/compare", requireRoles("admin", "gerente"), compareAlcaldia);
router.get("/alcaldia/barrios-sin-aguas", requireRoles("admin", "gerente"), getBarriosSinAguasHandler);
router.get("/alcaldia/barrios-sin-aguas/claves", requireRoles("admin", "gerente"), getClavesBarrioAlcaldiaHandler);
router.get("/padron/lotes/tablero", requireRoles("admin", "gerente"), getTableroCortes);
router.get("/padron/lotes/tablero/ciudad", requireAdmin, getCiudad);
router.get("/padron/lotes/comparacion", requireRoles("admin", "gerente"), getComparacionLotesHandler);
router.get("/alcaldia/search", searchAlcaldia);
router.get("/alcaldia/search/:clave", searchAlcaldia);
router.post("/alcaldia/upload", requireAdmin, padronUpload.single("padron"), uploadAlcaldia);
router.get("/tercera-edad", requireAdmin, getTerceraEdad);
router.post("/tercera-edad", requireAdmin, padronUpload.single("lista"), subirTerceraEdad);
router.get("/requests/meta", requireRoles("admin", "gerente"), getPadronRequestMeta);
router.post("/requests/run", requireRoles("admin", "gerente"), runPadronRequest);
router.get("/services/report", requireRoles("admin", "gerente"), getPadronServiceReport);
router.get("/services/accounts", requireRoles("admin", "gerente"), getPadronServiceAccounts);
router.get("/services/barrio-accounts", requireRoles("admin", "gerente"), getPadronBarrioAccounts);
router.get("/download", requireAuth, downloadPadron);
router.post("/reprocess", requireAdmin, reprocessPadron);
router.post("/sync", requireAdmin, syncPadron);
router.get("/search", searchClave);
router.get("/sugerencias", sugerirPadron);
router.get("/cobranza", requireAdmin, cobranza);
router.post("/cobranza", requireAdmin, cobranza);
router.get("/search/:clave", searchClave);
router.post("/upload", requireAdmin, padronUpload.single("padron"), uploadPadron);

export default router;
