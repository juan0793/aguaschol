import { asignarCandidatos, descartarCandidato, enviarClavesAlcaldiaAlBanco, listarRefsBanco, enviarCandidatoAFicha, importBancoClandestinos, listadoBancoClandestinos, listBancoClandestinos, resumenBancoClandestinos, listTecnicosBanco, quitarAsignacion, restaurarCandidato, verificarBancoClandestinos } from "../services/bancoClandestinosService.js";
import { attachReportEvidence, changeFichaState, getFichasByIds, markAvisosImpresos, setAvisoLote, changeReportState, compareClandestinosFichas, createTechnicalReport, getClandestinosConfig, linkTechnicalReport, listClandestinosFichas, resumenClandestinosFichas, listStateHistory, listTechnicalReports, ritmoClandestinosFichas, updateFichaInternalNotes } from "../services/clandestinosService.js";
import { fichaRapida } from "../services/fichaRapidaService.js";
import { getAjustes, updateAjustes } from "../services/clandestinosAjustesService.js";
import { resumenCasos } from "../services/seguimientoClandestinosService.js";

export const config = async (req, res, next) => { try { res.json({ ...getClandestinosConfig(req.authUser), ajustes: await getAjustes() }); } catch (error) { next(error); } };
export const configAjustes = async (req, res, next) => { try { res.json({ ajustes: await updateAjustes(req.body || {}, req.authUser) }); } catch (error) { next(error); } };
// Seguimiento único: en qué van los casos (banco + fichas). Solo lectura.
export const seguimiento = async (req, res, next) => { try { res.json(await resumenCasos(req.authUser)); } catch (error) { next(error); } };
import {agregarReclamos} from "../services/expedienteClave.js";
export const fichas = async (req, res, next) => { try { if (req.query.resumen === "1") return res.json(await resumenClandestinosFichas()); const data = await listClandestinosFichas({ query: req.query.q, state: req.query.state, barrio: req.query.barrio, page: req.query.page, limit: req.query.limit }); if (req.authUser?.role === "validadora_campo") data.items = data.items.map(({ id, clave_catastral, abonado, barrio_colonia, estado_operativo, created_at }) => ({ id, clave_catastral, abonado, barrio_colonia, estado_operativo, created_at })); await agregarReclamos(data.items, req.authUser); res.json(data); } catch (error) { next(error); } };
export const fichasRitmo = async (req, res, next) => { try { res.json(await ritmoClandestinosFichas({ query: req.query.q, state: req.query.state, barrio: req.query.barrio, granularidad: req.query.granularidad })); } catch (error) { next(error); } };
export const compareFichas = async (req, res, next) => { try { res.json(await compareClandestinosFichas(req.body?.ids)); } catch (error) { next(error); } };
export const fichasPorIds = async (req, res, next) => { try { res.json(await getFichasByIds(req.body?.ids, req.authUser)); } catch (error) { next(error); } };
export const avisoLote = async (req, res, next) => { try { res.json(await setAvisoLote(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const avisosImpresos = async (req, res, next) => { try { res.json(await markAvisosImpresos(req.body?.ids, req.authUser)); } catch (error) { next(error); } };
export const fichaState = async (req, res, next) => { try { res.json(await changeFichaState(req.params.id, req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const fichaInternalNotes = async (req, res, next) => { try { res.json(await updateFichaInternalNotes(req.params.id, req.body?.observaciones_internas, req.authUser)); } catch (error) { next(error); } };
export const history = async (req, res, next) => { try { res.json(await listStateHistory(req.params.entityType, req.params.id)); } catch (error) { next(error); } };
export const reports = async (req, res, next) => { try { res.json(await listTechnicalReports({ query: req.query.q, state: req.query.state })); } catch (error) { next(error); } };
export const createReport = async (req, res, next) => { try { res.status(201).json(await createTechnicalReport(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const reportState = async (req, res, next) => { try { res.json(await changeReportState(req.params.id, req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const linkReport = async (req, res, next) => { try { res.json(await linkTechnicalReport(req.params.id, req.body?.inmueble_id, req.authUser)); } catch (error) { next(error); } };
export const evidence = async (req, res, next) => { try { res.status(201).json(await attachReportEvidence(req.params.id, req.file, req.body?.description, req.authUser)); } catch (error) { next(error); } };
// "mine" en el filtro de asignación se resuelve con la sesión, nunca con un id del cliente.
const bancoFiltros = (req) => ({ query: req.query.q, dictamen: req.query.dictamen, estado: req.query.estado ?? "pendiente", barrio: req.query.barrio, asignado: req.query.asignado === "mine" ? String(req.authUser?.id || -1) : req.query.asignado, page: req.query.page, limit: req.query.limit });
export const banco = async (req, res, next) => { try { if (req.query.resumen === "1") return res.json(await resumenBancoClandestinos(req.authUser)); res.json(await listBancoClandestinos(bancoFiltros(req), req.authUser)); } catch (error) { next(error); } };
export const bancoListado = async (req, res, next) => { try { res.json(await listadoBancoClandestinos(bancoFiltros(req), req.authUser)); } catch (error) { next(error); } };
export const bancoTecnicos = async (req, res, next) => { try { res.json(await listTecnicosBanco(req.authUser)); } catch (error) { next(error); } };
export const bancoAssign = async (req, res, next) => { try { res.json(await asignarCandidatos(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoUnassign = async (req, res, next) => { try { res.json(await quitarAsignacion(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoImport = async (req, res, next) => { try { res.status(201).json(await importBancoClandestinos(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoVerify = async (req, res, next) => { try { res.json(await verificarBancoClandestinos(req.authUser)); } catch (error) { next(error); } };
export const bancoSend = async (req, res, next) => { try { res.json(await enviarCandidatoAFicha(req.params.id, req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoDiscard = async (req, res, next) => { try { res.json(await descartarCandidato(req.params.id, req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoRestore = async (req, res, next) => { try { res.json(await restaurarCandidato(req.params.id, req.authUser)); } catch (error) { next(error); } };
export const bancoFromAlcaldia = async (req, res, next) => { try { res.status(201).json(await enviarClavesAlcaldiaAlBanco(req.body || {}, req.authUser)); } catch (error) { next(error); } };
export const bancoRefs = async (req, res, next) => { try { res.json(await listarRefsBanco({ origen: req.query.origen }, req.authUser)); } catch (error) { next(error); } };

// Ficha rápida: revisa (crear = false) o crea en lote las fichas de una lista en papel.
export const fichasRapidas = async (req, res, next) => { try { res.json(await fichaRapida(req.body || {}, req.authUser)); } catch (error) { next(error); } };
