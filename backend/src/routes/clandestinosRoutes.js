import { Router } from "express";
import { expedienteClave } from "../services/expedienteClave.js";
import { alertasRegularizacion } from "../services/alertasRegularizacion.js";
import { avisoLote, avisosImpresos, fichasPorIds, fichasRapidas, banco, bancoAssign, bancoDiscard, bancoFromAlcaldia, bancoRefs, bancoListado, bancoTecnicos, bancoUnassign, bancoImport, bancoRestore, bancoSend, bancoVerify, compareFichas, config, configAjustes, createReport, evidence, fichaInternalNotes, fichaState, fichas, fichasRitmo, history, linkReport, reports, reportState, seguimiento } from "../controllers/clandestinosController.js";
import { imageUpload } from "../middleware/upload.js";

const router = Router();
router.get("/regularizaciones",async(req,res,next)=>{
  try{
    res.set("Cache-Control","private, no-store");
    res.json(await alertasRegularizacion(req.authUser,req.query.resumen==="1"));
  }catch(error){next(error);}
});
router.get("/expediente",async(req,res,next)=>{
  try {
    res.set("Cache-Control","private, no-store");
    res.json(await expedienteClave(req.query.clave,req.authUser));
  } catch(error){next(error);}
});
router.get("/config", config);
router.put("/config/ajustes", configAjustes);
router.get("/seguimiento", seguimiento);
router.get("/fichas", fichas);
router.get("/fichas/ritmo", fichasRitmo);
router.post("/fichas/compare-padrones", compareFichas);
router.post("/fichas/por-ids", fichasPorIds);
router.post("/fichas/rapidas", fichasRapidas);
router.patch("/fichas/aviso-lote", avisoLote);
router.post("/fichas/avisos-impresos", avisosImpresos);
router.patch("/fichas/:id/state", fichaState);
router.patch("/fichas/:id/internal-notes", fichaInternalNotes);
router.get("/history/:entityType/:id", history);
router.get("/reportes", reports);
router.post("/reportes", createReport);
router.patch("/reportes/:id/state", reportState);
router.post("/reportes/:id/link", linkReport);
router.get("/banco", banco);
router.get("/banco/listado", bancoListado);
router.get("/banco/tecnicos", bancoTecnicos);
router.post("/banco/asignar", bancoAssign);
router.post("/banco/desasignar", bancoUnassign);
router.post("/banco/importar", bancoImport);
router.post("/banco/desde-alcaldia", bancoFromAlcaldia);
router.get("/banco/refs", bancoRefs);
router.post("/banco/verificar", bancoVerify);
router.post("/banco/:id/enviar", bancoSend);
router.post("/banco/:id/descartar", bancoDiscard);
router.post("/banco/:id/restaurar", bancoRestore);
router.post("/reportes/:id/evidencias", imageUpload.single("evidence"), evidence);
export default router;
