import {
  compareAlcaldiaWithAguas,
  exportClavePadronWorkbook,
  getAguasServiceReport,
  getBarrioAccounts,
  getServiceAccounts,
  getAlcaldiaLookupMeta,
  generatePadronRequestReport,
  getClaveLookupMeta,
  getPadronRequestTemplates,
  reprocessClavePadron,
  resumenCruceAlcaldia,
  searchAlcaldiaClaveCatastral,
  searchClaveCatastral,
  sugerenciasPadron,
  uploadAlcaldiaPadron,
  uploadClavePadron,
  verifyClavePadronIntegrity
} from "../services/claveLookupService.js";
import { getBarriosSinAguas, getClavesDeBarrioAlcaldia } from "../services/barriosSinAguasService.js";
import { compararLotesPadron } from "../services/padronLotesService.js";
import { tableroCortes } from "../services/tableroCortes.js";
import { getCiudadTablero } from "../services/entregasRepartoService.js";

const noStore = (res) => {
  res.setHeader("Cache-Control", "no-cache, no-store, must-revalidate");
  res.setHeader("Pragma", "no-cache");
  res.setHeader("Expires", "0");
};

const attachPadronVerification = async (result) => {
  const verification = await verifyClavePadronIntegrity();

  return {
    ...result,
    cache: {
      cleared: true,
      refreshed_at: new Date().toISOString()
    },
    verification
  };
};

export const sugerirPadron = (req, res) => {
  noStore(res);
  res.json(sugerenciasPadron(req.query.q, req.authUser?.role === "admin"));
};

export const searchClave = async (req, res, next) => {
  try {
    // Evitar caché HTTP en el navegador para asegurar datos frescos
    noStore(res);
    
    const result = await searchClaveCatastral(req.query.clave ?? req.params.clave ?? "", {
      field: req.query.field ?? "clave"
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getPadronMeta = async (_req, res, next) => {
  try {
    noStore(res);
    const result = await getClaveLookupMeta();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getAlcaldiaMeta = async (_req, res, next) => {
  try {
    noStore(res);
    const result = await getAlcaldiaLookupMeta();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getPadronRequestMeta = async (_req, res, next) => {
  try {
    noStore(res);
    const result = await getPadronRequestTemplates();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getPadronServiceAccounts = async (req, res, next) => {
  try {
    const result = await getServiceAccounts({
      field: req.query.field,
      barrio: req.query.barrio,
      limit: req.query.limit
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const getPadronBarrioAccounts = async (req, res, next) => {
  try {
    noStore(res);
    res.json(await getBarrioAccounts({ barrios: String(req.query.barrios ?? "").split("|") }));
  } catch (error) {
    next(error);
  }
};

export const getPadronServiceReport = async (_req, res, next) => {
  try {
    noStore(res);
    const result = await getAguasServiceReport();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const runPadronRequest = async (req, res, next) => {
  try {
    noStore(res);
    const result = await generatePadronRequestReport(req.body ?? {});
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const uploadPadron = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Debes seleccionar un archivo Excel del padron." });
    }

    const result = await uploadClavePadron(
      {
        buffer: req.file.buffer,
        originalName: req.file.originalname
      },
      {
        actorUserId: req.authUser?.id
      }
    );
    return res.json(await attachPadronVerification(result));
  } catch (error) {
    return next(error);
  }
};

export const uploadAlcaldia = async (req, res, next) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "Debes seleccionar un archivo Excel del padron de alcaldia." });
    }

    const result = await uploadAlcaldiaPadron(
      {
        buffer: req.file.buffer,
        originalName: req.file.originalname
      },
      {
        actorUserId: req.authUser?.id
      }
    );
    return res.json(result);
  } catch (error) {
    return next(error);
  }
};

export const searchAlcaldia = async (req, res, next) => {
  try {
    // Evitar caché HTTP en el navegador para asegurar datos frescos
    noStore(res);
    
    const result = await searchAlcaldiaClaveCatastral(req.query.clave ?? req.params.clave ?? req.query.q ?? "", {
      field: req.query.field ?? "clave"
    });
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const compareAlcaldia = async (req, res, next) => {
  try {
    noStore(res);
    const result = req.query.resumen === "1" ? await resumenCruceAlcaldia() : await compareAlcaldiaWithAguas();
    res.json(result);
  } catch (error) {
    next(error);
  }
};

export const reprocessPadron = async (req, res, next) => {
  try {
    noStore(res);
    const result = await reprocessClavePadron({
      actorUserId: req.authUser?.id
    });
    return res.json(await attachPadronVerification(result));
  } catch (error) {
    return next(error);
  }
};

export const syncPadron = async (req, res, next) => {
  try {
    noStore(res);
    const result = await reprocessClavePadron({
      actorUserId: req.authUser?.id
    });
    return res.json(await attachPadronVerification(result));
  } catch (error) {
    return next(error);
  }
};

export const downloadPadron = async (_req, res, next) => {
  try {
    const exportResult = await exportClavePadronWorkbook();
    res.setHeader("Content-Type", exportResult.contentType || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
    res.setHeader("Content-Disposition", `attachment; filename="${exportResult.fileName}"`);
    return res.send(exportResult.buffer);
  } catch (error) {
    return next(error);
  }
};

export const getBarriosSinAguasHandler = async (_req, res, next) => {
  try {
    noStore(res);
    res.json(await getBarriosSinAguas());
  } catch (error) {
    next(error);
  }
};

export const getClavesBarrioAlcaldiaHandler = async (req, res, next) => {
  try {
    noStore(res);
    res.json(await getClavesDeBarrioAlcaldia(req.query.barrio));
  } catch (error) {
    next(error);
  }
};

export const getTableroCortes = async (req, res, next) => {
  try {
    noStore(res);
    res.json(await tableroCortes(req.query));
  } catch (error) {
    next(error);
  }
};

// El dibujo de la ciudad no cambia entre despliegues: se deja guardar un día.
export const getCiudad = (_req, res, next) => {
  try {
    const ciudad = getCiudadTablero();
    res.set("Cache-Control", "private, max-age=86400").json(ciudad);
  } catch (error) {
    next(error);
  }
};

export const getComparacionLotesHandler = async (req, res, next) => {
  try {
    noStore(res);
    res.json(await compararLotesPadron({ anterior: String(req.query.anterior || "").trim() }));
  } catch (error) {
    next(error);
  }
};
