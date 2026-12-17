import { getPool } from "../config/db.js";
import { env } from "../config/env.js";

export function agruparFacturas(lotes) {
  const dias = new Map();
  for (const lote of lotes) {
    if (lote.tipo_documento !== "FACTURA" || !["CERRADO","REVISADO"].includes(lote.estado)) continue;
    const { fecha, responsable_id, tecnico, barrio_nombre } = lote;
    const dia = dias.get(fecha) || { fecha, entregadas:0, detalles:[] };
    const entregadas = Math.max(0, Number(lote.total_asignadas) - Number(lote.total_sobrantes));
    dia.entregadas += entregadas;
    dia.detalles.push({ id:lote.id, responsable_id, tecnico, barrio:barrio_nombre, entregadas });
    dias.set(fecha,dia);
  }
  return [...dias.values()].sort((a,b)=>b.fecha.localeCompare(a.fecha));
}

export async function facturasDiarias(req,res,next) {
  try {
    const { mes } = req.query;
    if (typeof mes !== "string" || !/^20\d\d-(0[1-9]|1[0-2])$/.test(mes))
      return res.status(400).json({message:"Seleccioná un mes válido."});
    const desde = mes+"-01";
    const [lotes] = env.useMemoryDb ? [[]] : await getPool().query(
      `SELECT l.id, DATE_FORMAT(l.fecha,'%Y-%m-%d') AS fecha, l.responsable_id, p.nombre_completo AS tecnico,
              l.barrio_nombre, l.tipo_documento, l.estado, l.total_asignadas, l.total_sobrantes
       FROM entrega_lotes l JOIN personal_campo p ON p.id=l.responsable_id
       WHERE l.fecha >= ? AND l.fecha < DATE_ADD(?, INTERVAL 1 MONTH)
         AND l.tipo_documento='FACTURA' AND l.estado IN ('CERRADO','REVISADO')
       ORDER BY l.fecha DESC, p.nombre_completo, l.barrio_nombre, l.id`, [desde,desde]);
    res.json({mes, dias:agruparFacturas(lotes)});
  } catch(error) { next(error); }
}
