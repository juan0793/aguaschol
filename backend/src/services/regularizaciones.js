import { claveCanonica } from "../utils/claveCanonica.js";

const servicios = [
  ["agua","conexion_agua","Agua"],
  ["alcantarillado","conexion_alcantarillado","Alcantarillado"],
  ["recoleccion","recoleccion_desechos","Aseo"],
  ["barrido",null,"Barrido"],
  ["desechos_peligrosos",null,"Desechos peligrosos"]
];

// Cinco bits de presencia y cinco de ausencia explícita. Una celda vacía es desconocida.
export function indiceServicios(registros) {
  if (!registros?.length) return null;
  const mapa=new Map();
  for (const r of registros) {
    const clave=claveCanonica(r.clave_catastral);
    if (!clave) continue;
    let dato=0;
    servicios.forEach(([campo],i)=>{
      const valor=String(r[campo]||"").trim().toUpperCase();
      if(valor==="S") dato|=1<<i;
      if(valor==="N") dato|=32<<i;
    });
    mapa.set(clave,mapa.has(clave)?-1:dato);
  }
  return mapa.size?mapa:null;
}

// Cortes del más reciente al más antiguo. No saltar huecos ni mezclar unidades.
export function revisarFichas(fichas,cortes) {
  const casos=[];
  const prior=[ "alta","servicio","diferencia","pendiente","existente","revisar" ];
  const claves=new Set(), duplicadas=new Set();
  for(const f of fichas){
    const k=claveCanonica(f.clave_catastral);
    if(claves.has(k)) duplicadas.add(k);
    claves.add(k);
  }
  for(const f of fichas) {
    const clave=claveCanonica(f.clave_catastral);
    const caso={id:f.id,clave:clave||f.clave_catastral,barrio:f.barrio_colonia,estado:f.estado_operativo,
      tecnico:f.levantamiento_datos,desde:f.created_at,senales:[],serie:[]};
    const agregar=(tipo,texto,fecha=null)=>caso.senales.push({tipo,texto,fecha});
    if(!clave || duplicadas.has(clave)) {
      agregar("revisar",clave?"Varias fichas con la misma clave":"Clave incompleta");
    } else {
      const valores=cortes.map(c=>c.indice ? c.indice.get(clave) : null);
      const actual=valores[0];
      caso.presencia=valores.map(v=>v!=null && v>=0);
      caso.servicios=servicios.slice(0,3).map(([,campo],i)=>({
        ficha:f[campo] || null,
        padron:actual==null || actual<0 ? null : actual&(1<<i) ? "Si" : actual&(32<<i) ? "No" : null
      }));
      const posterior=i=>cortes[i]?.fecha && new Date(cortes[i].fecha)>=new Date(f.created_at);
      caso.serie=valores.map(v=>v===null?"Sin corte":v===undefined?"Sin registro":v===-1?"Duplicada":
        servicios.filter((_,i)=>v&(1<<i)).map(s=>s[2]).join(", ") || "Registrada sin servicios confirmados");
      if(actual===-1) agregar("revisar","Clave duplicada en el padrón");
      else if(actual===undefined) {
        let n=0;
        while(n<cortes.length && posterior(n) && valores[n]===undefined) n++;
        if(n>=3) agregar("pendiente",n+" cortes consecutivos sin registro");
      } else if(actual!=null) {
        let inicio=0;
        while(valores[inicio+1]!=null && valores[inicio+1]>=0) inicio++;
        const previo=valores[inicio+1];
        if(inicio+1<cortes.length && previo===undefined && posterior(inicio))
          agregar("alta","Apareció en el padrón",cortes[inicio].fecha);
        else if(cortes[inicio].fecha && new Date(cortes[inicio].fecha)<new Date(f.created_at))
          agregar("existente","Ya figuraba antes de la ficha",cortes[inicio].fecha);
        else agregar("revisar","Figura en el padrón · alta sin fecha comprobada");
        servicios.forEach(([,campo,nombre],i)=>{
          if(actual&(1<<i)){
            let j=0;
            while(j<inicio && (valores[j+1]&(1<<i))) j++;
            if(j<inicio && posterior(j) && (valores[j+1]&(32<<i)))
              agregar("servicio",nombre+" incorporado",cortes[j].fecha);
          }
          if(campo && ((f[campo]==="Si" && (actual&(32<<i))) || (f[campo]==="No" && (actual&(1<<i)))))
            agregar("diferencia",nombre+" · ficha "+f[campo]+", padrón "+(f[campo]==="Si"?"No":"Sí"));
        });
      }
    }
    if(caso.senales.length) casos.push(caso);
  }
  const orden=c=>Math.min(...c.senales.map(s=>prior.indexOf(s.tipo)));
  return casos.sort((a,b)=>orden(a)-orden(b));
}
