import { Router } from "express";
import { crearConstancia, eliminarConstancia, listConstancias, revisarClave } from "../services/constanciasService.js";
import { leerConsulta } from "../services/consultaCuentas.js";
import { consultaDe } from "../services/serviciosReclamosRules.js";

// Constancias de Comercialización. Cada servicio valida el perfil.
const router = Router();
const handle = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json(await fn(req)); } catch (error) { next(error); }
};

router.get("/", handle((req) => listConstancias(consultaDe(req), req.authUser)));
router.get("/revisar", (req, res, next) => (req.headers["x-consulta"] === "preparar" ? res.status(204).end() : next()),
  handle((req) => revisarClave(leerConsulta(req), req.authUser)));
router.post("/", handle((req) => crearConstancia(req.body, req.authUser), 201));
router.delete("/:id", handle((req) => eliminarConstancia(req.params.id, req.authUser)));

export default router;
