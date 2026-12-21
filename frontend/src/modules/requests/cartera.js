export function tendencia([saldo,previo,antes]=[]) {
  if (previo==null) return "Sin comparación";
  if (previo<=0) return "Nueva mora";
  if (saldo<previo) return "En descenso";
  if (antes>0 && previo>antes && saldo>previo) return "Mora creciente";
  if (antes>0) return "Mora persistente";
  return saldo>previo?"Aumentó":"Sin cambios";
}

export function analizar(filas,historial,{detalle=true}={}) {
  const barrios=new Map();
  let total=0, capital=0, intereses=0, completo=true;
  const serie=(detalle && historial?.fechas || []).map(fecha=>({fecha,saldo:0,cuentas:0}));
  const disponibles=serie.map((_,i)=>i).filter(i=>filas.some(f=>historial.series[f.id]?.[i]!=null));
  let cambio=0, comparables=0;
  for (const f of filas) {
    total+=f.saldo;
    if(f.capital==null || f.intereses==null) completo=false;
    capital+=f.capital;
    intereses+=f.intereses;
    if(detalle) {
      if(!barrios.has(f.barrio)) barrios.set(f.barrio,{nombre:f.barrio,saldo:0,n:0});
      const b=barrios.get(f.barrio);
      b.n++; b.saldo+=f.saldo;
    }
    const historia=historial?.series[f.id];
    if(historia?.[1]!=null) {cambio+=f.saldo-historia[1]; comparables++;}
    if(detalle && historia && disponibles.every(i=>historia[i]!=null)) historia.forEach((saldo,i)=>{
      if (saldo!=null) {serie[i].saldo+=saldo; serie[i].cuentas++;}
    });
  }
  for(const p of serie) if(!p.cuentas) p.saldo=null;
  // El servidor entrega los saldos de mayor a menor. Los filtros conservan el orden.
  let mitad=0, suma=0;
  while (suma*2<total && mitad<filas.length) suma+=filas[mitad++].saldo;
  return {total,capital,intereses,completo,mitad,serie,media:filas.length?Math.round(total/filas.length):0,
    comparables,cambio:comparables?cambio:null,barrios:[...barrios.values()].sort((a,b)=>b.saldo-a.saldo)};
}

export function balance(filas) {
  const validas=filas.filter(f=>f.saldo!=null);
  const inicial=validas.reduce((n,f)=>n+f.antes,0);
  const actual=validas.reduce((n,f)=>n+f.saldo,0);
  return {inicial,actual,cambio:actual-inicial,n:validas.length};
}

export function fechaCorta(valor) {
  const d=new Date(valor);
  return isNaN(d)?String(valor):d.toLocaleDateString("es-HN",{day:"numeric",month:"short",year:"2-digit",timeZone:"UTC"});
}

const HONDURAS="America/Tegucigalpa";
// El código FoxPro lleva la fecha del corte: FOXPRO-20261214-083000-…
export function fechaDeCorte(valor) {
  const p=/^FOXPRO-(\d{4})(\d{2})(\d{2})-/.exec(valor||"");
  const solo=p?p.slice(1).join("-"):/^\d{4}-\d\d-\d\d(?=$|T00:00:00(\.000)?Z$)/.exec(valor||"")?.[0];
  const d=new Date(solo?solo+"T12:00:00-06:00":valor||NaN);
  return isNaN(d)?null:d;
}
// Los saldos son del día en que se sacó el corte, no del día en que se subió.
export const fechaVigente=({corte,fecha})=>/^FOXPRO-\d{8}-/.test(corte||"")?corte:fecha||corte;
const formatoDia = month => new Intl.DateTimeFormat("es-HN", {day:"numeric",month,year:"numeric",timeZone:HONDURAS});
const formatosDia = { short:formatoDia("short"), long:formatoDia("long") };
const partes=(d,mes)=>Object.fromEntries(formatosDia[mes]
  .formatToParts(d).map(p=>[p.type,p.value.replace(".","")]));
export function dia(valor,largo=false) {
  const d=fechaDeCorte(valor);
  if(!d) return String(valor||"");
  const p=partes(d,largo?"long":"short");
  return largo?p.day+" de "+p.month+" de "+p.year:p.day+" "+p.month+" "+p.year;
}
// "14 de diciembre", para decir desde cuándo.
export function diaYMes(valor) {
  const d=fechaDeCorte(valor);
  if(!d) return String(valor||"");
  const p=partes(d,"long");
  return p.day+" de "+p.month;
}
export function periodo(desde,hasta) {
  const a=fechaDeCorte(desde),b=fechaDeCorte(hasta);
  if(!a||!b) return dia(hasta||desde,true);
  const x=partes(a,"long"),y=partes(b,"long");
  if(x.year!==y.year) return "del "+dia(desde,true)+" al "+dia(hasta,true);
  if(x.month!==y.month) return "del "+x.day+" de "+x.month+" al "+dia(hasta,true);
  return x.day===y.day?dia(hasta,true):"del "+x.day+" al "+dia(hasta,true);
}

export const porciento=(parte,todo)=>(todo?100*parte/todo:0).toFixed(1)+" %";
export const sumar=(filas,campo)=>filas.reduce((n,f)=>n+(f[campo]||0),0);
// Lo que se cobra: con agua, desde L 1,000, sin datos por corregir ni exclusión.
export const porCobrar=filas=>filas.filter(f=>!f.motivo && !f.excluido && f.saldo>=100000);

// Las que ya se habían impreso y las que bajaron sin que nadie las marcara, juntas.
export function abonosDe(cambios) {
  const impresas=(cambios?.filas||[]).map(f=>({...f,marcada:true}));
  const otros=(cambios?.otros||[]).map(f=>({...f,origen:cambios.previo?.codigo||cambios.previo?.fecha,marcada:false}));
  const abono=impresas.filter(f=>f.abono>0);
  const orden=(a,b)=>b.abono-a.abono;
  const todo=[...abono,...otros].sort(orden);
  // Muchas cuentas comparten un lote. Distintos lotes pueden caer en el mismo día.
  const lotes = new Set(todo.map(f=>f.origen));
  const origenes = new Set();
  for (const lote of lotes) {
    origenes.add(dia(lote));
    if (origenes.size > 1) break;
  }
  return {todo,abono:abono.sort(orden),otros,igual:impresas.filter(f=>!f.abono).sort((a,b)=>b.saldo-a.saldo),
    impresas:impresas.length,desde:origenes.size===1?todo[0].origen:null};
}

// Lo que se ve en el Resumen. El servidor manda lo mismo ya sumado (`portadaCobranza`) para que
// la pantalla abra sin esperar la lista; con la lista en memoria se calcula aquí.
export function portadaDe(datos,cambios,abonos=abonosDe(cambios)) {
  const filas=porCobrar(datos.filas), a=analizar(filas,null);
  const suma=lista=>({n:lista.length,suma:sumar(lista,"abono")});
  return {corte:datos.corte,fecha:datos.fecha,revisar:filas.length,inconsistencias:datos.inconsistencias,reportes:datos.reportes.length,
    total:a.total,capital:a.capital,intereses:a.intereses,completo:a.completo,impresas:filas.filter(f=>f.impreso).length,deudores:filas,barrios:a.barrios,
    abonos:!cambios||cambios.error?null:{todo:suma(abonos.todo),abono:suma(abonos.abono),otros:cambios.otros?suma(abonos.otros):null,igual:abonos.igual.length,
      impresas:abonos.impresas,verificar:cambios.verificar,origenes:[...new Set(abonos.todo.map(f=>f.origen))],primeros:abonos.todo}};
}
// Desde qué día se cuentan los abonos, si todos se comparan contra el mismo.
export const desdeCuando=origenes=>origenes?.length && new Set(origenes.map(o=>dia(o))).size===1?origenes[0]:null;

const TRAMOS=[["Más de L 100,000",10000000,Infinity],["L 50,000 a 100,000",5000000,10000000],["L 20,000 a 50,000",2000000,5000000],
  ["L 10,000 a 20,000",1000000,2000000],["L 5,000 a 10,000",500000,1000000],["Menos de L 5,000",-Infinity,500000]];
export const porMonto=filas=>TRAMOS.map(([nombre,a,b])=>{
  const grupo=filas.filter(f=>f.saldo>=a && f.saldo<b);
  return {nombre,n:grupo.length,saldo:sumar(grupo,"saldo")};
}).filter(t=>t.n);

export function motivos(filas) {
  const cuenta=new Map();
  for(const f of filas) for(const m of (f.motivo||"").split(" · ").filter(Boolean)) cuenta.set(m,(cuenta.get(m)||0)+1);
  return [...cuenta].sort((a,b)=>b[1]-a[1]);
}
