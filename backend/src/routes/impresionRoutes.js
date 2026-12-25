import { Router } from "express";
import { guardarAjustesImpresion, leerAjustesImpresion } from "../services/impresionService.js";

// Estilo de las hojas impresas: lo lee cualquiera que imprima y lo cambia administración.
const router = Router();
const handle = (fn) => async (req, res, next) => {
  try { res.json({ ajustes: await fn(req) }); } catch (error) { next(error); }
};

router.get("/ajustes", handle(() => leerAjustesImpresion()));
router.put("/ajustes", handle((req) => guardarAjustesImpresion(req.body, req.authUser)));

export default router;
