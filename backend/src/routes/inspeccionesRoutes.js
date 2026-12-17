import { Router } from "express";
import { requireRoles } from "../middleware/authMiddleware.js";
import {
  addTecnico,
  config,
  corregirTexto,
  create,
  createGps,
  detail,
  estado,
  finalizar,
  gps,
  historial,
  list,
  printData,
  printEvent,
  printHistory,
  reabrir,
  reasignar,
  remove,
  removeTecnico,
  resumen,
  stats,
  sugerenciaTecnico,
  tablero,
  tecnicos,
  tecnicosDeInspeccion,
  update
} from "../controllers/inspeccionesController.js";

const router = Router();

router.get("/config", config);
router.get("/tecnicos", tecnicos);
router.get("/sugerencia-tecnico", requireRoles("admin"), sugerenciaTecnico);
router.get("/resumen", resumen);
router.get("/stats", requireRoles("admin", "gerente"), stats);
router.get("/stats/tablero", requireRoles("admin", "gerente"), tablero);
router.get("/", list);
router.post("/", requireRoles("admin", "comercializacion"), create);
router.post("/corregir-texto", corregirTexto);
router.get("/:id", detail);
router.patch("/:id", update);
router.delete("/:id", requireRoles("admin"), remove);
router.patch("/:id/estado", estado);
router.patch("/:id/finalizar", finalizar);
router.patch("/:id/reabrir", requireRoles("admin"), reabrir);
router.patch("/:id/reasignar", requireRoles("admin"), reasignar);
router.get("/:id/tecnicos", tecnicosDeInspeccion);
router.post("/:id/tecnicos", addTecnico);
router.delete("/:id/tecnicos/:tecnicoId", removeTecnico);
router.get("/:id/gps", gps);
router.post("/:id/gps", createGps);
router.get("/:id/historial", historial);
router.get("/:id/print-data", printData);
router.post("/:id/print-events", printEvent);
router.get("/:id/print-history", printHistory);

export default router;
