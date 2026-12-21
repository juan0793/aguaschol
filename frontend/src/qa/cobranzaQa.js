// Datos ficticios de Cobranza con la forma de /claves/cobranza. Ningún nombre, clave ni saldo es real.
let semilla=7;
const azar=n=>{ semilla=(semilla*16807)%2147483647; return semilla%n; };
const BARRIOS=["COL. EJEMPLO","BO. FICTICIO NORTE","COL. MUESTRA","BO. DE PRUEBA","RES. IMAGINARIA DEL VALLE ALTO","COL. PATRÓN","BO. SIMULADO","COL. BORRADOR","BO. MAQUETA","COL. ENSAYO SUR"];
const NOMBRES=["ANA","LUIS","MARTA","JORGE","ELENA","CARLOS","ROSA","PEDRO","SOFÍA","MARIO"], APELLIDOS=["PRUEBA","EJEMPLO","FICTICIO","MUESTRA","ENSAYO","MODELO","PATRÓN","BORRADOR"];
const MOTIVOS=["Clave compartida","Sin titular","Clave incompleta","Sin servicios activos","Clave compartida · Sin titular"];
export const CORTE="FOXPRO-20261221-093500-PRUEBA", PREVIO="FOXPRO-20261214-083000-PRUEBA";

export function crear({cuentas=1900,sinPrevio=false}={}) {
  const filas=Array.from({length:cuentas},(_,i)=>{
    const saldo=i<8?9000000+azar(30000000):i<120?1000000+azar(5000000):100000+azar(900000);
    const intereses=Math.round(saldo*azar(55)/100), motivo=i%11===5?MOTIVOS[azar(MOTIVOS.length)]:"";
    const nombre=motivo.includes("titular")?"":i===1?"INSTITUTO FICTICIO DE SERVICIOS SOCIALES Y ATENCIÓN GENERAL DE LA REGIÓN DE PRUEBA":
      [NOMBRES[azar(10)],NOMBRES[azar(10)],APELLIDOS[azar(8)],APELLIDOS[azar(8)]].join(" ");
    return {id:String(90001+i),clave:"99-"+String(1+azar(40)).padStart(2,"0")+"-"+String(1+azar(30)).padStart(2,"0")+"-"+String(1+azar(90)).padStart(2,"0"),
      barrio:BARRIOS[Math.min(azar(10),azar(10))],nombre,saldo,capital:saldo-intereses,intereses,agua:true,motivo,impreso:i%9===2&&!motivo,nota:i%97===3?"Prometió pagar el viernes":"",excluido:i===20,nuevo:i%23===4&&!motivo,unica:true};
  }).sort((a,b)=>b.saldo-a.saldo).map((f,i)=>({...f,indice:i}));
  const series=Object.fromEntries(filas.map((f,i)=>[f.id,[f.saldo,i%14===3?null:Math.max(0,f.saldo+(azar(5)-2)*20000),f.saldo-azar(40000)]]));
  const bajo=(f,i)=>{ const abono=i%4===0?f.saldo:Math.max(5000,Math.round(f.saldo*(5+azar(60))/100)), aInt=Math.min(f.intereses,Math.round(abono/3));
    const saldo=f.saldo-abono;
    return {id:f.id,clave:f.clave,nombre:f.nombre,barrio:f.barrio,antes:f.saldo,capitalAntes:f.capital,interesesAntes:f.intereses,saldo,capital:f.capital-(abono-aInt),intereses:f.intereses-aInt,abono,estado:saldo?"Disminuyó":"Al día"}; };
  const validas=filas.filter(f=>!f.motivo);
  const impresas=validas.filter((_,i)=>i%31===7).map((f,i)=>({...(i%3===2?{...bajo(f,i),saldo:f.saldo,capital:f.capital,intereses:f.intereses,abono:0,estado:"Sin cambios"}:bajo(f,i)),origen:PREVIO}));
  const otros=validas.filter((_,i)=>i%9===4&&i%31!==7).map(bajo).sort((a,b)=>b.abono-a.abono);
  const revisar=validas.filter(f=>!f.excluido);
  const datos={corte:CORTE,fecha:"2026-12-21T15:35:00Z",comparado:true,revisar:revisar.length,inconsistencias:filas.length-validas.length,nuevos:revisar.filter(f=>f.nuevo).length,filas,
    reportes:[{id:12,corte:PREVIO,creado:"2026-12-14T16:00:00Z",cantidad:180},{id:11,corte:"FOXPRO-20261130-083000-PRUEBA",creado:"2026-11-30T16:00:00Z",cantidad:60}]};
  const cambios={corte:CORTE,filas:impresas,verificar:2,incompleto:false,otros:sinPrevio?null:otros,previo:sinPrevio?null:{codigo:PREVIO,fecha:"2026-12-14T14:30:00Z"}};
  const reporte=n=>validas.slice(n===12?0:200,n===12?180:260).map((f,i)=>{ const saldo=i%20===9?null:i%3===0?Math.round(f.saldo*.7):i%7===0?0:i%5===0?f.saldo+15000:f.saldo;
    return {...f,antes:f.saldo,saldo,estado:saldo==null?"Verificar identidad o saldo":saldo<=0?"Al día":saldo<f.saldo?"Disminuyó":saldo>f.saldo?"Aumentó":"Sin cambios"}; });
  return {datos,cambios,reporte,historial:{corte:CORTE,fechas:["2026-12-21","2026-12-14","2026-11-30"],series}};
}
