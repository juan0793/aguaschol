import { createHash } from "node:crypto";
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { getClaveLookupMeta, getMasterRecords } from "../services/claveLookupService.js";
import { tableroCortes } from "../services/tableroCortes.js";
import { bajasDelCorte, cambiosImpresos, analizarCobranza, portadaCobranza, contarCobranza, seguimiento, seleccionarReporte, MINIMO } from "../services/cobranza.js";

const memoria = { notas: new Map(), reportes: [] };
const indices = new WeakMap();
const impresos = new Map();
const vacio = new Map();

// Sello de lo que se responde: si el navegador ya tiene el mismo, basta un 304 sin rearmar ni
// bajar la lista. Lleva el arranque porque otro despliegue puede cambiar la forma de los datos.
const ARRANQUE = Date.now();
const huella = datos => createHash("sha1").update(JSON.stringify(datos)).digest("base64url");
function sinCambios(req, res, partes) {
  const sello = huella([ARRANQUE, ...partes]);
  res.set("ETag", '"'+sello+'"');
  if (!String(req.headers?.["if-none-match"] || "").includes(sello)) return false;
  res.status(304).end();
  return true;
}

async function compararImpresos(db, corte, indice) {
  const marcas = db ? (await db.query("SELECT corte,abonado,instantanea FROM cobranza_impresos"))[0] :
    [...impresos].flatMap(([codigo, lista]) => [...lista].map(([abonado, instantanea]) => ({ corte: codigo, abonado, instantanea })));
  // Las marcadas en un corte anterior se comparan desde su impresión, no como «sin marcar».
  const otras = marcas.filter(m => m.corte !== corte);
  const marcadas = new Set(otras.map(m => m.abonado));
  if (!marcadas.size) return { filas: [], verificar: 0, marcadas };
  // Con el mismo padrón y las mismas marcas el resultado no cambia: no se vuelve a R2.
  const clave = huella(otras);
  if (indice.impresas?.clave === clave) return indice.impresas;
  const { anteriores, sinCorte, incompleto } = await tableroCortes({}, { impresiones: marcas });
  const cambios = cambiosImpresos(anteriores, indice.porId, true);
  const resultado = { clave, filas: cambios.filas, verificar: cambios.verificar + sinCorte, incompleto, marcadas };
  if (!incompleto) indice.impresas = resultado;
  return resultado;
}

const indiceDe = registros => {
  if (!indices.has(registros)) indices.set(registros, analizarCobranza(registros, 1));
  return indices.get(registros);
};
const corteDe = meta => meta.last_import_summary?.codigo_lote || meta.updated_at;

// Al arrancar se deja lista la comparación con el corte anterior (baja una copia de R2), para
// que no la espere la primera persona que entra después de un despliegue.
export async function prepararCobranza() {
  const registros = getMasterRecords();
  const corte = corteDe((await getClaveLookupMeta()).meta);
  if (!registros.length || !corte) return;
  const indice = indiceDe(registros);
  await compararPrevio(indice);
  await compararImpresos(env.useMemoryDb ? null : getPool(), corte, indice);
}

// Solo una comparación por versión. No retener el padrón anterior completo.
function compararPrevio(indice) {
  return indice.comparacion ??= tableroCortes({}, {previoCobranza:true}).then(previo => {
    if (!previo) return false;
    for (const f of indice.pendientes) {
      const antes = previo.saldos.get(f.id);
      f.nuevo = !f.motivo && f.saldo >= MINIMO && (!antes || antes.total < MINIMO || !(antes.servicios & 1));
    }
    indice.bajas = { filas:bajasDelCorte(previo.saldos, indice.porId), codigo:previo.codigo, fecha:previo.fecha };
    indice.comparado = true;
    return true;
  }).catch(() => { indice.comparacion = null; return false; });
}

async function obtenerNotas(db, corte) {
  if (!db) return memoria.notas.get(corte) || new Map();
  const [rows] = await db.query("SELECT abonado,nota,excluido FROM cobranza_notas WHERE corte=?", [corte]);
  return new Map(rows.map(r => [r.abonado, r]));
}

async function marcasDe(db, corte) {
  if (!db) return impresos.get(corte) || vacio;
  return new Set((await db.query("SELECT abonado FROM cobranza_impresos WHERE corte=? ORDER BY abonado", [corte]))[0].map(r => r.abonado));
}

async function reportes(db) {
  if (!db) return memoria.reportes.map(({ filas, ...r }) => r);
  return (await db.query("SELECT id,corte,creado,cantidad FROM cobranza_reportes ORDER BY id DESC"))[0];
}

async function recuperar(db, id) {
  if (!db) return memoria.reportes.find(r => r.id === id)?.filas;
  const [rows] = await db.query("SELECT filas FROM cobranza_reportes WHERE id=?", [id]);
  return rows.length ? JSON.parse(rows[0].filas) : null;
}

export async function cobranza(req, res, next) {
  res.set("Cache-Control", "private, no-store");
  try {
    const db = env.useMemoryDb ? null : getPool();
    const { meta } = await getClaveLookupMeta();
    const registros = getMasterRecords();
    if (!registros.length) return res.status(503).json({message:"El padrón no está disponible."});
    const corte = corteDe(meta);
    if (!corte) return res.status(409).json({message:"El padrón no tiene fecha de corte."});
    const indice = indiceDe(registros);
    const { pendientes, porId } = indice;
    if (req.method === "GET" && req.query.cambios === "1") {
      const [{ marcadas, clave, ...cambios }] = await Promise.all([compararImpresos(db, corte, indice), compararPrevio(indice)]);
      if (registros !== getMasterRecords()) return res.status(409).json({ message: "Cambió el padrón. Actualizá el listado." });
      const bajas = indice.bajas;
      if (sinCambios(req, res, ["cambios", corte, meta.updated_at, clave, cambios.incompleto, Boolean(bajas)])) return;
      return res.json({ corte, ...cambios, otros: bajas ? bajas.filas.filter(f => !marcadas.has(f.id)) : null,
        previo: bajas ? { codigo:bajas.codigo, fecha:bajas.fecha } : null });
    }
    if (req.method === "GET" && req.query.historial === "1") {
      indice.historial ??= tableroCortes({}, {cartera:pendientes});
      try {
        const historico = await indice.historial;
        if (historico.incompleto) indice.historial = null;
        return res.json({corte,...historico});
      } catch (err) { indice.historial = null; throw err; }
    }
    const notas = await obtenerNotas(db, corte);
    if (req.method === "POST") {
      const body = req.body || {};
      const usuario = req.authUser.id;
      if (body.corte !== corte || registros !== getMasterRecords()) {
        return res.status(409).json({message:"Cambió el padrón. Actualizá el listado."});
      }
      if (body.accion === "excel") {
        const {indices, reporte} = body;
        if (!Array.isArray(indices) || !indices.length || indices.length>registros.length+1000 ||
            new Set(indices).size!==indices.length || !indices.every(Number.isSafeInteger))
          return res.status(400).json({message:"Selección no válida."});
        const base = reporte ? seguimiento(await recuperar(db,Number(reporte)) || [],porId) : pendientes;
        const mapa = new Map(base.map(f=>[f.indice,f]));
        const filas = indices.map(i=>mapa.get(i));
        if (filas.some(f=>!f)) return res.status(409).json({message:"Actualizá el listado."});
        const {libroCobranza} = await import("../services/libroCobranza.js");
        const libro = await libroCobranza(filas,corte,notas,reporte);
        res.set("Content-Type","application/vnd.openxmlformats-officedocument.spreadsheetml.sheet");
        return res.send(Buffer.from(libro));
      }
      if (body.accion === "nota") {
        const { id, nota, excluido } = body;
        if (!porId.get(id) || typeof nota !== "string" || nota.length > 300 || typeof excluido !== "boolean") {
          return res.status(400).json({message:"Observación no válida."});
        }
        if (db) await db.query("INSERT INTO cobranza_notas (corte,abonado,nota,excluido,usuario) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE nota=VALUES(nota),excluido=VALUES(excluido),usuario=VALUES(usuario)", [corte,id,nota,excluido,usuario]);
        else memoria.notas.set(corte, notas.set(id,{nota,excluido}));
        return res.json({ok:true});
      }
      if (body.accion === "impresion") {
        const { ids, impreso } = body;
        if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || typeof impreso !== "boolean" ||
            ids.some(id => !porId.get(id))) return res.status(400).json({message:"Selección no válida."});
        const snapshot = id => {
          const { clave, nombre, saldo, capital, intereses } = porId.get(id);
          return JSON.stringify({ clave, nombre, saldo, capital, intereses });
        };
        if (!db) {
          const marcas = impresos.get(corte) || new Map();
          ids.forEach(id => impreso ? marcas.set(id, snapshot(id)) : marcas.delete(id));
          impresos.set(corte, marcas);
        } else if (impreso) {
          await db.query("INSERT INTO cobranza_impresos (corte,abonado,usuario,instantanea) VALUES ? ON DUPLICATE KEY UPDATE usuario=VALUES(usuario), instantanea=VALUES(instantanea)", [ids.map(id=>[corte,id,usuario,snapshot(id)])]);
        } else await db.query("DELETE FROM cobranza_impresos WHERE corte=? AND abonado IN (?)",[corte,ids]);
        return res.json({ok:true});
      }
      const filas = body.accion === "reporte" && seleccionarReporte(body.ids,porId,notas,body.desde,body.hasta);
      if (!filas) return res.status(409).json({message:"Revisá la selección. Solo se admiten hasta 1,000 cuentas vigentes por reporte, sin exclusiones ni inconsistencias."});
      const creado = new Date();
      let id;
      if (db) {
        const [result] = await db.query("INSERT INTO cobranza_reportes (corte,usuario,cantidad,filas) VALUES (?,?,?,?)",[corte,usuario,filas.length,JSON.stringify(filas)]);
        id = result.insertId;
      } else {
        id = memoria.reportes.length + 1;
        memoria.reportes.unshift({id,creado,corte,cantidad:filas.length,filas});
      }
      return res.json({id, creado, corte, filas});
    }
    if (req.query.reporte) {
      const filas = await recuperar(db, Number(req.query.reporte));
      if (!filas) return res.status(404).json({message:"Reporte no encontrado."});
      return res.json({corte, filas:seguimiento(filas,porId)});
    }
    const comparacion = compararPrevio(indice);
    // La lista puede abrirse mientras R2 prepara la comparación anterior.
    const comparado = req.query.rapido==="1" ? !!indice.comparado : await comparacion;
    if (req.query.nuevos==="1") return res.json({corte,comparado,indices:pendientes.filter(f=>f.nuevo).map(f=>f.indice)});
    const [marcas, emitidos] = await Promise.all([marcasDe(db, corte), reportes(db)]);
    const partes = [corte, meta.updated_at, [...notas], [...marcas.keys()], emitidos];
    if (req.query.resumen) {
      // Sin la comparación de impresas la portada sale igual; la pantalla la pide aparte.
      const cambios = await compararImpresos(db, corte, indice).catch(() => null);
      if (sinCambios(req, res, ["resumen", ...partes, comparado, cambios?.clave, !cambios || cambios.incompleto])) return;
      return res.json({ corte, fecha:meta.updated_at, comparado, ...portadaCobranza(pendientes, { notas, marcas, cambios, bajas:indice.bajas, reportes:emitidos.length }) });
    }
    if (sinCambios(req, res, ["lista", ...partes])) return;
    const resumen = { corte, fecha:meta.updated_at, comparado, ...contarCobranza(pendientes, notas) };
    const filas = pendientes.map(f => ({...f, impreso:marcas.has(f.id), unica:Boolean(porId.get(f.id)), nota:notas.get(f.id)?.nota || "", excluido:Boolean(notas.get(f.id)?.excluido)}));
    res.json({...resumen, filas, reportes:emitidos});
  } catch (error) { next(error); }
}
