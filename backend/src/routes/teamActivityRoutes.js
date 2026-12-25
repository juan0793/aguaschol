import { Router } from "express";
import { getConsumo } from "../services/consumoService.js";
import { listTeamActivity, markTeamActivitySeen } from "../services/teamActivityService.js";

// Actividad del equipo (solo administración; el montaje en app.js exige admin).
const router = Router();

router.get("/", async (req, res, next) => {
  try {
    const { actor, categoria, desde, hasta, tz, pagina, antes, limit, resumen, hitos } = req.query;
    res.json(await listTeamActivity({ actor, categoria, desde, hasta, tz, pagina, antes, limit, resumen, hitos }, req.authUser));
  } catch (error) { next(error); }
});

// Cuánto usa la aplicación cada persona y departamento (solo administración).
router.get("/consumo", async (req, res, next) => {
  try { res.json(await getConsumo({ desde: req.query.desde, hasta: req.query.hasta }, req.authUser)); } catch (error) { next(error); }
});

router.post("/seen", async (req, res, next) => {
  try { res.json(await markTeamActivitySeen(req.authUser)); } catch (error) { next(error); }
});

export default router;
