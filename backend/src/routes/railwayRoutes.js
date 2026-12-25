import { Router } from "express";
import { getRailwaySummary } from "../services/railwayUsageService.js";

// Solo el costo del ciclo, para el tablero de Gerencia.
const router = Router();
router.get("/summary", async (_req, res) => {
  try {
    res.json(await getRailwaySummary());
  } catch (error) {
    res.status(error.status || 502).json({ message: error.message || "No se pudo consultar Railway." });
  }
});

export default router;
