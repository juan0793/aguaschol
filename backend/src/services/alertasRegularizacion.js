import {getPool} from "../config/db.js";
import {env} from "../config/env.js";
import {getMasterRecords} from "./claveLookupService.js";
import {listInmuebles} from "./inmuebleService.js";
import {tableroCortes} from "./tableroCortes.js";
import {revisarFichas} from "./regularizaciones.js";
import {createHash} from "node:crypto";

const cache=new WeakMap();
async function historial(registros){
  let entrada=cache.get(registros);
  if(!entrada || entrada.vence<Date.now()){
    entrada={vence:Infinity,promesa:tableroCortes({},{regularizaciones:true})};
    cache.set(registros,entrada);
    entrada.promesa.then(r=>{entrada.vence=Date.now()+(r.incompleto?60000:300000);},()=>cache.delete(registros));
  }
  return entrada.promesa;
}

export async function alertasRegularizacion(user,resumen=false){
  if(user?.role!=="admin" || user.preview) throw Object.assign(new Error("Solo Administración."),{status:403});
  const registros=getMasterRecords();
  const fichas=env.useMemoryDb?(await listInmuebles()).filter(f=>!["regularized","discarded"].includes(f.estado_operativo)):
    (await getPool().query(`SELECT id,levantamiento_datos,clave_catastral,barrio_colonia,estado_operativo,created_at,
      conexion_agua,conexion_alcantarillado,recoleccion_desechos FROM inmuebles_clandestinos
      WHERE archived_at IS NULL AND estado_operativo NOT IN ('regularized','discarded') ORDER BY id`))[0];
  const {cortes,incompleto}=fichas.length?await historial(registros):{cortes:[],incompleto:false};
  if(fichas.length && (!cortes[0]?.indice || registros!==getMasterRecords()))
    throw Object.assign(new Error("Padrón no disponible o en actualización."),{status:503});
  const casos=revisarFichas(fichas,cortes);
  const version=createHash("sha256").update(JSON.stringify([cortes[0]?.codigo,casos.map(c=>[c.id,c.senales])])).digest("hex");
  const info={version,total:casos.length,incompleto};
  return resumen?info:{...info,casos,cortes:cortes.map(({fecha,codigo,indice})=>({fecha,codigo,disponible:!!indice}))};
}
