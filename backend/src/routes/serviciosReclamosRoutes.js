import { Router } from "express";
import { barriosServicios, buscarAbonado, cambiarServicio, crearServicio, eliminarServicio, listServicios, prepararBusqueda, versionServicios } from "../services/serviciosReclamosService.js";
import { consultaDe } from "../services/serviciosReclamosRules.js";

// Reclamos de servicio (agua, alcantarillado, basura…). Cada servicio valida el perfil.
const router = Router();
const handle = (fn, status = 200) => async (req, res, next) => {
  try { res.status(status).json(await fn(req)); } catch (error) { next(error); }
};

router.get("/", handle((req) => listServicios(consultaDe(req), req.authUser)));
router.get("/version", handle((req) => versionServicios(req.authUser)));
router.get("/barrios", handle((req) => barriosServicios(req.authUser)));
router.get("/buscar", async (req, res, next) => {
  if (req.headers["x-consulta"] !== "preparar") return next();
  try { await prepararBusqueda(req.authUser); return res.status(204).end(); } catch (error) { return next(error); }
}, handle((req) => buscarAbonado(consultaDe(req), req.authUser)));
router.post("/", handle((req) => crearServicio(req.body, req.authUser), 201));
router.post("/estado", handle((req) => cambiarServicio(req.body, req.authUser)));
router.delete("/:id", handle((req) => eliminarServicio(req.params.id, req.authUser)));

export default router;
