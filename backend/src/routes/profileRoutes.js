import { avisosPersonales, quitarAvisos } from "../services/profileService.js";
import { Router } from "express";
import {
  awardProfileAchievementHandler,
  deleteGeneralProfileMessageHandler,
  getProfileHandler,
  markGeneralProfileMessagesReadHandler,
  markProfileMessageReadHandler,
  sendGeneralProfileMessageHandler,
  sendProfileMessageHandler,
  updateGeneralProfileMessagePinHandler
} from "../controllers/profileController.js";
import { imageUpload } from "../middleware/upload.js";
import { borrarSuscripcion, estadoPush, guardarSuscripcion } from "../services/pushService.js";
import { difundir, getDifusion } from "../services/difusionService.js";
import { updateUserName } from "../services/userService.js";

const router = Router();

router.get("/", getProfileHandler);
router.get("/avisos", async (req,res,next)=>{
  try { res.json(await avisosPersonales(req.authUser.id)); }
  catch(error) { next(error); }
});
// Difusión: un mensaje de administración para todos los técnicos, con quién lo leyó.
router.get("/difusion", async (req, res, next) => {
  try { res.json(await getDifusion(req.authUser)); } catch (error) { next(error); }
});
router.post("/difusion", async (req, res, next) => {
  try { res.status(201).json(await difundir(req.body, req.authUser)); } catch (error) { next(error); }
});
router.post("/messages", sendProfileMessageHandler);
router.post("/messages/general", imageUpload.single("image"), sendGeneralProfileMessageHandler);
router.patch("/messages/general/:id/pin", updateGeneralProfileMessagePinHandler);
router.delete("/messages/general/:id", deleteGeneralProfileMessageHandler);
router.patch("/messages/general/read", markGeneralProfileMessagesReadHandler);
router.patch("/messages/:id/read", markProfileMessageReadHandler);
router.patch("/avisos/quitar", async (req, res, next) => {
  try { res.json(await quitarAvisos({ authUser: req.authUser, ids: req.body?.ids, quitado: req.body?.quitado !== false })); } catch (error) { next(error); }
});
router.post("/achievements", awardProfileAchievementHandler);
// Mi perfil › Mi cuenta: la administración cambia el nombre con que aparece. Solo el nombre:
// el rol, el usuario de acceso y el correo no cambian aquí. Los demás perfiles lo piden a
// administración (su nombre firma fichas y entregas). Nunca durante la vista previa de rol.
router.patch("/name", async (req, res, next) => {
  try {
    const user = req.authUser;
    if (user?.preview) return res.status(403).json({ message: "Sal de la vista previa de perfil para cambiar tu nombre." });
    if (user?.role !== "admin") return res.status(403).json({ message: "Para corregir tu nombre, pídelo a administración." });
    const result = await updateUserName(user.id, req.body?.full_name, user);
    res.json({ full_name: result.user?.full_name ?? String(req.body?.full_name ?? "").replace(/\s+/g, " ").trim(), fichas: result.fichas, personal: result.personal });
  } catch (error) {
    next(error);
  }
});
// El mapa del equipo se quitó el 2026-12-20. Un teléfono con la versión anterior abierta
// todavía manda su GPS: se responde vacío, sin guardar nada, para no llenar "Fallas".
router.post("/ubicacion", (_req, res) => res.status(204).end());

// Avisos con la app cerrada (Web Push): clave pública, alta y baja de este dispositivo.
router.get("/push", (req, res) => res.json(estadoPush(req.authUser)));
router.post("/push/subscription", async (req, res, next) => {
  try { res.status(201).json(await guardarSuscripcion(req.authUser, req.body, req.get("user-agent"))); } catch (error) { next(error); }
});
router.delete("/push/subscription", async (req, res, next) => {
  try { res.json(await borrarSuscripcion(req.authUser, req.body)); } catch (error) { next(error); }
});

export default router;
