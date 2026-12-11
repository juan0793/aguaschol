import { Router } from "express";
import { getMiDia } from "../services/miDiaService.js";

// Portada de los técnicos (solo lectura). El servicio valida el perfil.
const router = Router();
router.get("/", async (req, res, next) => {
  try {
    res.setHeader("Cache-Control", "private, no-store");
    res.json(await getMiDia({ tecnico: req.query.tecnico }, req.authUser));
  } catch (error) { next(error); }
});

export default router;
