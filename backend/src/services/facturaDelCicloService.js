// Foto en memoria de las facturas del ciclo para la consulta de cuentas: los lotes de
// facturas por barrio, lo anotado como no entregado y las exclusiones. Se toma una vez
// y se renueva en segundo plano cada 30 s, así la búsqueda nunca espera a la base.
import { getPool } from "../config/db.js";
import { jornadaEntregas } from "./entregasReminderService.js";
import { addDays, toIsoDate } from "./entregasRules.js";
import { indexarFoto } from "./facturaDelCicloRules.js";

const VIGENCIA_MS = 30_000;
let foto = null;
let tomada = 0;
let enCurso = null;

const tomarFoto = async () => {
  const pool = getPool();
  const hasta = jornadaEntregas().fecha;
  const [cortes] = await pool.query("SELECT fecha_corte FROM entrega_ciclos ORDER BY fecha_corte DESC, id DESC LIMIT 1");
  const desde = cortes[0] ? addDays(toIsoDate(cortes[0].fecha_corte), 1) : `${hasta.slice(0, 7)}-01`;
  const [[lotes], [documentos], [exclusiones]] = await Promise.all([
    pool.query(
      `SELECT l.id, l.fecha, l.estado, l.barrio_codigo, l.tipo_documento, p.nombre_completo AS tecnico
       FROM entrega_lotes l LEFT JOIN personal_campo p ON p.id = l.responsable_id
       WHERE l.tipo_documento = 'FACTURA' AND l.fecha BETWEEN ? AND ?`,
      [desde, hasta]
    ),
    pool.query(
      `SELECT d.id, d.lote_id, d.numero_abonado, d.clave_catastral, d.estado, d.fecha_entrega_final,
         COALESCE(m.etiqueta, d.motivo) AS motivo, l.fecha, l.tipo_documento, p.nombre_completo AS tecnico
       FROM entrega_no_entregadas d
       INNER JOIN entrega_lotes l ON l.id = d.lote_id
       LEFT JOIN personal_campo p ON p.id = l.responsable_id
       LEFT JOIN entrega_motivos m ON m.codigo = d.motivo
       WHERE d.estado <> 'CANCELADA' AND l.tipo_documento = 'FACTURA' AND l.fecha BETWEEN ? AND ?`,
      [desde, hasta]
    ),
    pool.query("SELECT tipo, llave, nota FROM entrega_exclusiones")
  ]);
  return indexarFoto({ desde, hasta, lotes, documentos, exclusiones });
};

const renovar = () => {
  enCurso ||= tomarFoto()
    .then((nueva) => { foto = nueva; tomada = Date.now(); return nueva; })
    .catch((error) => { console.warn("No se pudo leer las facturas del ciclo:", error.message); return foto; })
    .finally(() => { enCurso = null; });
  return enCurso;
};

// La primera vez espera la foto; después responde con la que hay y la renueva aparte.
// Si la base falla, la consulta sigue sin el estado de la factura (null).
export const fotoFacturas = async () => {
  if (!foto) return renovar();
  if (Date.now() - tomada > VIGENCIA_MS) renovar();
  return foto;
};

// Para que la próxima consulta vea un lote recién cerrado sin esperar los 30 s.
export const caducarFotoFacturas = () => { tomada = 0; };
