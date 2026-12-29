import { Router } from "express";
import { buscarComercial, crearComercial, listComercial, prepararComercial } from "../services/reclamosComercialService.js";
import { consultaDe } from "../services/serviciosReclamosRules.js";

// Reclamos vistos y registrados desde Comercialización. Cada servicio valida el perfil.
const router = Router();
const handle = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json(await fn(req)); } catch (error) { next(error); }
};

router.get("/", handle((req) => listComercial(consultaDe(req), req.authUser)));
router.get("/buscar", (req, res, next) => {
  if (req.headers["x-consulta"] !== "preparar") return next();
  try { prepararComercial(req.authUser); return res.status(204).end(); } catch (error) { return next(error); }
}, handle((req) => buscarComercial(consultaDe(req).q, req.authUser)));
router.post("/", handle((req) => crearComercial(req.body, req.authUser), 201));

export default router;
