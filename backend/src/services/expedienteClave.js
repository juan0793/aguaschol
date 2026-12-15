import {getPool} from "../config/db.js";
import {env} from "../config/env.js";
import {claveCanonica} from "../utils/claveCanonica.js";
import {canReadInstitutionally} from "../utils/permissions.js";
import {listInmuebles} from "./inmuebleService.js";
import {listStateHistory} from "./clandestinosService.js";

const etiquetas={draft:"Borrador",pending:"Por visitar",visit:"En visita",confirmed:"Confirmado",
  regularization:"En seguimiento",regularized:"Regularizado",discarded:"Descartado",
  SIN_RESPUESTA:"Sin respuesta",RESPONDIDO:"Respondido",CERRADO:"Cerrado",
  pendiente:"Por revisar",enviado:"Enviado a ficha",descartado:"Descartado"};
const etiqueta=s=>etiquetas[s] || String(s||"").replaceAll("_"," ");

export async function agregarReclamos(items,user,pool=env.useMemoryDb?null:getPool()){
  if(!pool || !items.length || !["admin","operator","validadora_campo","gerente"].includes(user?.role))return;
  const [rows]=await pool.query(`SELECT clave_catastral,COUNT(*) cantidad FROM entrega_reclamos
    WHERE estado IN ('SIN_RESPUESTA','RESPONDIDO') AND clave_catastral<>'' GROUP BY clave_catastral`);
  const porClave=new Map();
  for(const row of rows){
    const k=claveCanonica(row.clave_catastral);
    if(k) porClave.set(k,(porClave.get(k)||0)+Number(row.cantidad));
  }
  for(const f of items) f.reclamos_abiertos=porClave.get(claveCanonica(f.clave_catastral))||0;
}

export function armarExpediente(clave,fichas,banco,reclamos,reportes,historial,inspecciones=[]) {
  const eventos=[];
  const agregar=(fecha,tipo,id,detalle)=>{
    if(fecha) eventos.push({fecha,tipo,id,detalle});
  };
  for(const f of fichas){
    agregar(f.created_at,"Ficha",f.id,"Registro en Clandestinos");
    agregar(f.printed_at,"Ficha",f.id,"Ficha impresa");
    agregar(f.aviso_impreso_at,"Ficha",f.id,"Aviso impreso");
    agregar(f.archived_at,"Ficha",f.id,"Archivada");
  }
  for(const h of historial) agregar(h.created_at,"Ficha",h.entidad_id,etiqueta(h.estado_nuevo));
  for(const b of banco){
    agregar(b.created_at,"Banco",b.id,"Candidato registrado");
    agregar(b.procesado_at,"Banco",b.id,etiqueta(b.estado));
  }
  for(const r of reclamos){
    agregar(r.created_at,"Reclamo",r.id,etiqueta(r.motivo));
    agregar(r.respondido_en,"Reclamo",r.id,"Respuesta registrada");
    agregar(r.cerrado_en,"Reclamo",r.id,"Cerrado");
  }
  for(const r of reportes) agregar(r.created_at,"Reporte técnico",r.id,r.codigo);
  for(const i of inspecciones){
    agregar(i.fecha_asignacion,"Inspección",i.id,"Asignada");
    agregar(i.fecha_inicio,"Inspección",i.id,"Iniciada");
    agregar(i.fecha_finalizacion,"Inspección",i.id,"Finalizada");
  }
  eventos.sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
  return {clave,eventos,
    fichas:fichas.map(f=>({id:f.id,estado:f.archived_at?"Archivada":etiqueta(f.estado_operativo||"pending")})),
    banco:banco.map(b=>({id:b.id,estado:etiqueta(b.estado)})),
    reclamos:reclamos.length,abiertos:reclamos.filter(r=>r.estado!=="CERRADO").length,
    reportes:reportes.length,inspecciones:inspecciones.length};
}

export async function expedienteClave(valor,user,pool=env.useMemoryDb?null:getPool()){
  if(!["admin","operator","validadora_campo","gerente"].includes(user?.role))
    throw Object.assign(new Error("Acceso restringido."),{status:403});
  const clave=claveCanonica(valor);
  if(!clave || !/^[\d .\/-]{5,40}$/.test(String(valor))) throw Object.assign(new Error("Revisá la clave catastral."),{status:400});
  if(!pool){
    const registros=await Promise.all([false,true].map(archived=>listInmuebles({query:"",archived})));
    const fichas=registros.flat().filter(f=>claveCanonica(f.clave_catastral)===clave);
    const historia=await Promise.all(fichas.map(f=>listStateHistory("ficha",f.id)));
    return armarExpediente(clave,fichas,[],[],[],historia.flat());
  }
  const oficina=["admin","gerente"].includes(user.role);
  const archivo=oficina && !user.preview;
  // Coincidencia por bloques completos. Una parcela y sus unidades son expedientes distintos.
  const patron="^ *"+clave.split("-").map(n=>"0*"+Number(n)).join("[- ./]+")+" *$";
  const filas=async(sql,args)=> (await pool.query(sql,args))[0];
  const todas=canReadInstitutionally(user);
  const [fichas,banco,reclamos,reportes,inspecciones]=await Promise.all([
    filas(`SELECT id,estado_operativo,created_at,printed_at,aviso_impreso_at,archived_at
      FROM inmuebles_clandestinos WHERE clave_norm=? ${archivo?"":"AND archived_at IS NULL"}`,[clave]),
    filas(`SELECT id,estado,created_at,procesado_at FROM banco_clandestinos
      WHERE duplicado_de IS NULL AND clave_catastral REGEXP ? ${oficina?"":"AND asignado_a=?"}`,oficina?[patron]:[patron,user.id]),
    filas(`SELECT id,motivo,estado,created_at,respondido_en,cerrado_en FROM entrega_reclamos
      WHERE clave_catastral REGEXP ? ${archivo?"":"AND estado <> 'CERRADO'"}`,[patron]),
    filas(`SELECT id,codigo,created_at FROM reportes_tecnicos WHERE clave_consultada REGEXP ?
      OR inmueble_id IN (SELECT id FROM inmuebles_clandestinos WHERE clave_norm=? AND archived_at IS NULL)`,[patron,clave]),
    filas(`SELECT id,fecha_asignacion,fecha_inicio,fecha_finalizacion FROM inspecciones WHERE clave_catastral REGEXP ?
      ${todas?"":"AND (tecnico_responsable_id=? OR EXISTS(SELECT 1 FROM inspeccion_tecnicos it WHERE it.inspeccion_id=inspecciones.id AND it.tecnico_id=? AND it.removed_at IS NULL))"}`,
      todas?[patron]:[patron,user.id,user.id])
  ]);
  const historia=fichas.length?await filas("SELECT entidad_id,estado_nuevo,created_at FROM historial_estados WHERE entidad_tipo='ficha' AND entidad_id IN (?)",[fichas.map(f=>f.id)]):[];
  return armarExpediente(clave,fichas,banco,reclamos,reportes,historia,inspecciones);
}
