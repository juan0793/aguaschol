import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { getClaveLookupMeta, getMasterRecords } from "../services/claveLookupService.js";
import { tableroCortes } from "../services/tableroCortes.js";
import { analizarCobranza, seguimiento, seleccionarReporte, MINIMO } from "../services/cobranza.js";

const memoria = { notas: new Map(), reportes: [] };
const indices = new WeakMap();

async function obtenerNotas(db, corte) {
  if (!db) return memoria.notas.get(corte) || new Map();
  const [rows] = await db.query("SELECT abonado,nota,excluido FROM cobranza_notas WHERE corte=?", [corte]);
  return new Map(rows.map(r => [r.abonado, r]));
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
    const corte = meta.last_import_summary?.codigo_lote || meta.updated_at;
    if (!corte) return res.status(409).json({message:"El padrón no tiene fecha de corte."});
    if (!indices.has(registros)) indices.set(registros, analizarCobranza(registros));
    const indice = indices.get(registros);
    const { pendientes, porId } = indice;
    const notas = await obtenerNotas(db, corte);
    if (req.method === "POST") {
      const body = req.body || {};
      const usuario = req.authUser.id;
      if (body.corte !== corte || registros !== getMasterRecords()) {
        return res.status(409).json({message:"Cambió el padrón. Actualizá el listado."});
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
      const filas = body.accion === "reporte" && seleccionarReporte(body.ids,porId,notas);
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
    // Solo una comparación por versión. No retener el padrón anterior completo.
    if (!indice.comparacion) indice.comparacion = tableroCortes({}, {previoCobranza:true}).then(previo => {
      if (!previo) return false;
      for (const f of pendientes) {
        const antes = previo.saldos.get(f.id);
        f.nuevo = !f.motivo && (!antes || antes.total < MINIMO || !(antes.servicios & 1));
      }
      return true;
    }).catch(() => { indice.comparacion = null; return false; });
    const comparado = await indice.comparacion;
    const resumen = { corte, fecha:meta.updated_at, comparado, revisar:0, inconsistencias:0, nuevos:0 };
    for (const f of pendientes) {
      if (f.motivo) resumen.inconsistencias++;
      else if (!notas.get(f.id)?.excluido) {
        resumen.revisar++;
        if (f.nuevo) resumen.nuevos++;
      }
    }
    if (req.query.resumen) return res.json(resumen);
    const filas = pendientes.map(f => ({...f, unica:Boolean(porId.get(f.id)), nota:notas.get(f.id)?.nota || "", excluido:Boolean(notas.get(f.id)?.excluido)}));
    res.json({...resumen, filas, reportes:await reportes(db)});
  } catch (error) { next(error); }
}
