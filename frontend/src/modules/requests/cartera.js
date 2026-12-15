export function tendencia([saldo,previo,antes]=[]) {
  if (previo==null) return "Sin comparación";
  if (previo<=0) return "Nueva mora";
  if (saldo<previo) return "En descenso";
  if (antes>0 && previo>antes && saldo>previo) return "Mora creciente";
  if (antes>0) return "Mora persistente";
  return saldo>previo?"Aumentó":"Sin cambios";
}

export function analizar(filas,historial) {
  const barrios=new Map();
  let total=0, capital=0, intereses=0, completo=true;
  const serie=(historial?.fechas || []).map(fecha=>({fecha,saldo:0,cuentas:0}));
  const disponibles=serie.map((_,i)=>i).filter(i=>filas.some(f=>historial.series[f.id]?.[i]!=null));
  let cambio=0, comparables=0;
  for (const f of filas) {
    total+=f.saldo;
    if(f.capital==null || f.intereses==null) completo=false;
    capital+=f.capital;
    intereses+=f.intereses;
    if(!barrios.has(f.barrio)) barrios.set(f.barrio,{nombre:f.barrio,saldo:0,n:0});
    const b=barrios.get(f.barrio);
    b.n++; b.saldo+=f.saldo;
    const historia=historial?.series[f.id];
    if(historia?.[1]!=null) {cambio+=f.saldo-historia[1]; comparables++;}
    if(historia && disponibles.every(i=>historia[i]!=null)) historia.forEach((saldo,i)=>{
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
