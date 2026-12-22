// Controlador HTTP del modulo Control de Entregas: solo traduce req/res a
// llamadas del servicio. Ninguna regla de negocio vive aqui.

import { corregirTotalBarrio, listCuadre, quitarTotalBarrio } from "../services/entregasCuadreService.js";
import {
  cerrarCicloEntregas,
  comentarLote,
  cerrarLote,
  createLote,
  createNoEntregadas,
  createPersonal,
  deleteLote,
  deleteNoEntregada,
  getDescartes,
  getEntregasConfig,
  getLoteDetail,
  getNoEntregadaDetail,
  getResumen,
  listLotes,
  listNoEntregadas,
  listPersonal,
  reabrirLote,
  registrarIntento,
  avisarTecnicoDocumento,
  updateLote,
  updateNoEntregada,
  updatePersonal,
  getAvanceMes,
  getPlanBarrios,
  getPrioridadBarrios,
  guardarPlanBarrios
} from "../services/entregasService.js";
import {
  anularReporte,
  generarCorreccion,
  generarReporteSemanal,
  getReporteSemanal,
  listReportesSemanales,
  previewReporteSemanal
} from "../services/entregasReportService.js";
import { agregarExclusiones, eliminarExclusion, listExclusionesConDetalle } from "../services/entregasExclusionesService.js";
import { agregarSolares, descartarSolar, fichaSolar, listSolares, quitarSolar } from "../services/solaresBaldiosService.js";
import {
  getReparto,
  getRepartoMapa,
  updateRepartoBarrio,
  updateRepartoLote
} from "../services/entregasRepartoService.js";

const handle = (fn) => async (req, res, next) => {
  try {
    await fn(req, res);
  } catch (error) {
    next(error);
  }
};

export const config = handle(async (req, res) => res.json(await getEntregasConfig(req.authUser)));
export const resumen = handle(async (req, res) => res.json(await getResumen(req.query, req.authUser)));
export const avanceMes = handle(async (req, res) => res.json(await getAvanceMes(req.authUser)));
export const prioridadBarrios = handle(async (req, res) => res.json(await getPrioridadBarrios(req.query, req.authUser)));
export const planBarrios = handle(async (req, res) => res.json(await getPlanBarrios(req.query, req.authUser)));
export const planBarriosGuardar = handle(async (req, res) => res.json(await guardarPlanBarrios(req.body, req.authUser)));

export const personalList = handle(async (req, res) => res.json(await listPersonal(req.query, req.authUser)));
export const personalCreate = handle(async (req, res) =>
  res.status(201).json(await createPersonal(req.body || {}, req.authUser))
);
export const personalUpdate = handle(async (req, res) =>
  res.json(await updatePersonal(req.params.id, req.body || {}, req.authUser))
);

export const cicloCerrar = handle(async (req, res) =>
  res.json(await cerrarCicloEntregas(req.body || {}, req.authUser))
);
export const descartes = handle(async (req, res) => res.json(await getDescartes(req.query, req.authUser)));
export const exclusionesList = handle(async (req, res) => res.json(await listExclusionesConDetalle(req.authUser)));
export const exclusionesCreate = handle(async (req, res) => res.status(201).json(await agregarExclusiones(req.body, req.authUser)));
export const exclusionRemove = handle(async (req, res) => res.json(await eliminarExclusion(req.params.id, req.authUser)));
export const solaresList = handle(async (req, res) => res.json(await listSolares(req.authUser)));
export const solaresCreate = handle(async (req, res) => res.status(201).json(await agregarSolares(req.body, req.authUser)));
export const solarDescartar = handle(async (req, res) => res.json(await descartarSolar(req.body, req.authUser)));
export const solarFicha = handle(async (req, res) => res.json(await fichaSolar(req.query, req.authUser)));
export const solarRemove = handle(async (req, res) => res.json(await quitarSolar(req.params.id, req.authUser)));

export const repartoList = handle(async (req, res) => res.json(await getReparto(req.authUser)));
export const repartoMapa = handle(async (req, res) => {
  // Es el mismo archivo para todos y no cambia entre despliegues: se deja cachear.
  res.set("Cache-Control", "private, max-age=86400");
  res.json(getRepartoMapa());
});
export const repartoBarrioUpdate = handle(async (req, res) =>
  res.json(await updateRepartoBarrio(req.params.codigo, req.body || {}, req.authUser))
);
export const repartoLoteUpdate = handle(async (req, res) =>
  res.json(await updateRepartoLote(req.body || {}, req.authUser))
);

export const lotesList = handle(async (req, res) => res.json(await listLotes(req.query, req.authUser)));
export const loteDetail = handle(async (req, res) => res.json(await getLoteDetail(req.params.id, req.authUser)));
export const loteCreate = handle(async (req, res) =>
  res.status(201).json(await createLote(req.body || {}, req.authUser))
);
export const loteUpdate = handle(async (req, res) =>
  res.json(await updateLote(req.params.id, req.body || {}, req.authUser))
);
export const loteCerrar = handle(async (req, res) =>
  res.json(await cerrarLote(req.params.id, req.body || {}, req.authUser))
);
export const loteComentar = handle(async (req, res) =>
  res.status(201).json(await comentarLote(req.params.id, req.body || {}, req.authUser))
);
export const cuadreList = handle(async (req, res) => res.json(await listCuadre(req.authUser)));
export const totalBarrioUpdate = handle(async (req, res) => res.json(await corregirTotalBarrio(req.params.codigo, req.body || {}, req.authUser)));
export const totalBarrioRemove = handle(async (req, res) => res.json(await quitarTotalBarrio(req.params.codigo, req.authUser)));
export const loteReabrir = handle(async (req, res) =>
  res.json(await reabrirLote(req.params.id, req.body || {}, req.authUser))
);
export const loteRemove = handle(async (req, res) =>
  res.json(await deleteLote(req.params.id, req.body || {}, req.authUser))
);
export const loteNoEntregadasCreate = handle(async (req, res) =>
  res.status(201).json(await createNoEntregadas(req.params.id, req.body || {}, req.authUser))
);

export const noEntregadasList = handle(async (req, res) => res.json(await listNoEntregadas(req.query, req.authUser)));
export const noEntregadaDetail = handle(async (req, res) =>
  res.json(await getNoEntregadaDetail(req.params.id, req.authUser))
);
export const noEntregadaUpdate = handle(async (req, res) =>
  res.json(await updateNoEntregada(req.params.id, req.body || {}, req.authUser))
);
export const noEntregadaRemove = handle(async (req, res) =>
  res.json(await deleteNoEntregada(req.params.id, req.authUser))
);
export const intentoCreate = handle(async (req, res) =>
  res.status(201).json(await registrarIntento(req.params.id, req.body || {}, req.authUser))
);

export const reportesList = handle(async (req, res) => res.json(await listReportesSemanales(req.query)));
export const reportePreview = handle(async (req, res) => res.json(await previewReporteSemanal(req.query, req.authUser)));
export const reporteDetail = handle(async (req, res) => res.json(await getReporteSemanal(req.params.id, req.authUser)));
export const reporteCreate = handle(async (req, res) =>
  res.status(201).json(await generarReporteSemanal(req.body || {}, req.authUser))
);
export const reporteCorreccion = handle(async (req, res) =>
  res.status(201).json(await generarCorreccion(req.params.id, req.body || {}, req.authUser))
);
export const reporteAnular = handle(async (req, res) =>
  res.json(await anularReporte(req.params.id, req.body || {}, req.authUser))
);
export const avisoDocumentoCreate = handle(async (req, res) =>
  res.status(201).json(await avisarTecnicoDocumento(req.params.id, req.body || {}, req.authUser))
);
