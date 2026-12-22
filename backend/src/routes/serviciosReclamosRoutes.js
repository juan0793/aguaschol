import { Router } from "express";
import { barriosServicios, buscarAbonado, cambiarServicio, crearServicio, eliminarServicio, listServicios } from "../services/serviciosReclamosService.js";

// Reclamos de servicio (agua, alcantarillado, basura…). Cada servicio valida el perfil.
const router = Router();
const handle = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json(await fn(req)); } catch (error) { next(error); }
};

router.get("/", handle((req) => listServicios(req.query, req.authUser)));
router.get("/barrios", handle((req) => barriosServicios(req.authUser)));
router.get("/buscar", handle((req) => buscarAbonado(req.query, req.authUser)));
router.post("/", handle((req) => crearServicio(req.body, req.authUser), 201));
router.post("/estado", handle((req) => cambiarServicio(req.body, req.authUser)));
router.delete("/:id", handle((req) => eliminarServicio(req.params.id, req.authUser)));

export default router;
