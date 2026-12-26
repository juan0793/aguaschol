import test from "node:test";
import assert from "node:assert/strict";
import { resumirCorte, listarAbonados } from "./tableroCortes.js";

const fila = (abonado,total) => ({ abonado, total, valor:total, barrio_colonia:"Centro", agua:"S" });
const corte = (...saldos) => resumirCorte(saldos.map((n,i)=>fila(String(i+1),n)));

test("suma centavos y servicios sin incluir cuentas inactivas",()=>{
  const { resumen } = resumirCorte([fila("1",0.10),fila("2",0.20),{...fila("3",1000),agua:"N"}]);
  assert.equal(resumen.global.total,100030);
  assert.equal(resumen.global.alta,1);
  assert.equal(resumen.barrios[0].servicios.agua.total,30);
});
test("reincidencia exige tres saldos observados, independiente del comparador",()=>{
  const lista = [corte(102,30,40),corte(0,12),corte(100,20,33)];
  const params = { filtro:"reincidente", comparar:2 };
  const resultado = listarAbonados(lista,params);
  assert.equal(resultado.cantidad,1);
  assert.equal(resultado.filas[0].antes,10000);
  assert.equal(listarAbonados([lista[0],null,lista[2]],params).cantidad,0);
  assert.equal(listarAbonados(lista,{...params,barrio:"Otro"}).cantidad,0);
});
test("detalle paginado y búsquedas sin confundir cuentas nuevas con saldo cero",()=>{
  const lista = [corte(...Array(13).fill(1300)),corte(0)];
  assert.equal(listarAbonados(lista,{pagina:1,comparar:1}).filas.length,3);
  assert.equal(listarAbonados(lista,{buscar:"13",comparar:1}).filas[0].antes,null);
  assert.equal(listarAbonados(lista,{servicio:"barrido"}).cantidad,0);
});

test("consulta de cortes y detalle con historial R2 simulado",async()=>{
  const { activateMasterRecordsInMemory } = await import("./claveLookupService.js");
  const { tableroCortes } = await import("./tableroCortes.js");
  activateMasterRecordsInMemory([{ ...fila("101",100), clave_catastral:"01-01-001-001", intereses:0 }],{ codigoLote:"actual" });
  const lotes = ["actual","previo","viejo"].map((codigo_lote,id)=>({ id, codigo_lote, r2_historico_key:codigo_lote }));
  const mocks = {
    pool:{query:async sql=>[sql.includes("importacion_padron_lotes") ? lotes : []]},
    r2:{configured:true,loadHistorical:async key=>({records:[{...fila("101",key==="previo"?0:150),nombre:key==="previo"?"Ana":"Otro",clave_catastral:"01-01-001-001"}]})}
  };
  const actual = await tableroCortes({},mocks);
  const consulta = await tableroCortes({fichas:JSON.stringify(["10","101","101"])},mocks);
  assert.deepEqual(consulta.filas.map(f=>f.nombre),["101"]);
  assert.deepEqual(consulta.filas[0].serie,[10000,0,15000]);
  assert.ok(consulta.lotes.every(l=>l.disponible));
  await assert.rejects(tableroCortes({fichas:JSON.stringify(Array(31).fill("101"))},mocks),{status:400});
  assert.equal(actual.lotes.length,3);
  assert.equal(actual.resumen.global.total,10000);
  assert.equal((await tableroCortes({codigo:"previo"},mocks)).resumen.global.total,0);
  const detalle = await tableroCortes({codigo:"actual",detalle:"1",disponibles:"actual,previo,viejo",anterior:"viejo",filtro:"reincidente"},mocks);
  assert.deepEqual(detalle.filas[0].serie,[10000,0,15000]);
  assert.equal(detalle.filas[0].antes,15000);
  await tableroCortes({},{...mocks,previoCobranza:true});
  const cartera=[{id:"101",nombre:"Ana",clave:"01-01-01-01",saldo:10000}];
  const historial=await tableroCortes({},{...mocks,cartera});
  assert.deepEqual(historial.series["101"],[10000,0,null]);
  const revision=await tableroCortes({},{...mocks,regularizaciones:true});
  assert.deepEqual(revision.cortes.map(c=>c.indice.get("01-01-01-01")),[1,1,1]);
});

test("la ficha conserva clave, servicios y desglose del corte elegido", () => {
  const actual = resumirCorte([{...fila("001", 105.27), nombre:"Ana", clave_catastral:"01-02", valor:100, intereses:5.27}]);
  const { filas:[ficha] } = listarAbonados([actual,corte(22)],{comparar:1});
  assert.equal(ficha.nombre,"001");
  assert.equal(ficha.clave,"01-02");
  assert.equal(ficha.titular,"Ana");
  assert.deepEqual(ficha.servicios,["agua"]);
  assert.equal(ficha.capital,10000);
  assert.equal(ficha.intereses,527);
  assert.equal(ficha.capital + ficha.intereses, ficha.total);
});
test("la ficha agregada evita atribuir varias claves a un único inmueble", () => {
  const actual = resumirCorte(["A","B"].map(clave => ({...fila("2",50), clave_catastral:clave, nombre:clave})));
  const { filas:[ficha] } = listarAbonados([actual],{});
  assert.equal(ficha.clave,null);
  assert.equal(ficha.titular,null);
  assert.equal(ficha.total,10000);
});

test("combina 21 respaldos en 20 cortes y conserva la serie completa al consultar un corte antiguo",async()=>{
  const { activateMasterRecordsInMemory } = await import("./claveLookupService.js");
  const { tableroCortes } = await import("./tableroCortes.js");
  const { buildHistoricalPadronKey } = await import("./r2PadronService.js");
  const codigos = Array.from({length:20},(_,i)=>"FOXPRO-202607"+String(20-i).padStart(2,"0")+"-092000-abc");
  codigos[19] = "FOXPRO-20260702-080000-abc";
  const objetos = codigos.map(c=>({key:buildHistoricalPadronKey(c)}));
  objetos.push({key:buildHistoricalPadronKey(codigos[19],"2026-07-05")});
  activateMasterRecordsInMemory([{...fila("101",20),clave_catastral:"01-01-001-001"}],{codigoLote:codigos[0]});
  let cargas=0, listados=0;
  const mocks = {
    pool:{query:async sql=>[sql.includes("importacion_padron_lotes") ? codigos.slice(0,2).map((codigo_lote,id)=>({id,codigo_lote,estado:"APLICADO"})) : []]},
    r2:{configured:true,listHistorical:async()=>{listados++;return objetos;},loadHistorical:async key=>{
      cargas++;
      const i=codigos.findIndex(c=>key.includes(c));
      return {records:[fila(i===4?"202":"101",20-i)]};
    }}
  };
  const catalogo=await tableroCortes({},mocks);
  assert.deepEqual(catalogo.lotes.map(l=>l.codigo),codigos);
  assert.equal(catalogo.lotes[19].fecha,"2026-07-02T14:00:00.000Z");
  for (const codigo of codigos.slice(1)) assert.ok((await tableroCortes({codigo},mocks)).resumen);
  assert.equal(cargas,19);
  const params={codigo:codigos[2],anterior:codigos[19],detalle:"1",disponibles:codigos.join(",")};
  const {filas:[f]}=await tableroCortes(params,mocks);
  assert.equal(f.total,1800);
  assert.equal(f.antes,100);
  assert.equal(f.serie.length,20);
  assert.equal(f.serie[0],2000);
  assert.equal(f.serie[4],null);
  await tableroCortes(params,mocks);
  assert.equal(cargas,20);
  assert.equal(listados,1);
});

test("una falla de listado R2 conserva el catálogo MySQL y advierte que está incompleto",async()=>{
  const { tableroCortes } = await import("./tableroCortes.js");
  const datos=await tableroCortes({},{
    pool:{query:async()=>[[{id:1,codigo_lote:"anterior",estado:"APLICADO"}]]},
    r2:{configured:true,listHistorical:async()=>{throw new Error("sin conexión");}}
  });
  assert.equal(datos.incompleto,true);
  assert.ok(datos.lotes.some(l=>l.codigo==="anterior"));
});

test("un catálogo solo en R2 usa el último corte, omite lotes pendientes y claves ajenas",async()=>{
  const { unirCortes } = await import("./tableroCortes.js");
  const { buildHistoricalPadronKey } = await import("./r2PadronService.js");
  const codigos = ["FOXPRO-20261201-130746-8dd72e33","FOXPRO-20261204-130200-6dc24980","FOXPRO-20261210-145709-dcc675c7"];
  const objetos = codigos.map(c=>({key:buildHistoricalPadronKey(c)}));
  objetos.push({key:"padron/activo/padron-maestro.json.gz"});
  const lista=unirCortes([{estado:"LISTO",codigo_lote:codigos[2]}],objetos,{});
  assert.deepEqual(lista.map(l=>l.codigo_lote),[codigos[1],codigos[0]]);
});

test("el historial por grupos aísla fallos y solo acepta códigos del catálogo",async()=>{
  const { tableroCortes } = await import("./tableroCortes.js");
  const { buildHistoricalPadronKey } = await import("./r2PadronService.js");
  const codigos=["FOXPRO-20260701-100000-abc","FOXPRO-20260701-110000-abc"];
  let cargas=0;
  const r2={configured:true,listHistorical:async()=>codigos.map(c=>({key:buildHistoricalPadronKey(c)})),
    loadHistorical:async key=>{
      cargas++;
      if (key.includes(codigos[1])) throw new Error("Sin conexión");
      return {records:[fila("1",12)]};
    }};
  const result=await tableroCortes({grupo:codigos.join(",")+",ajeno"},{pool:null,r2});
  assert.equal(cargas,2);
  assert.equal(result.resumenes[codigos[0]].global.total,1200);
  assert.equal(result.resumenes[codigos[1]],null);
  assert.ok(!("ajeno" in result.resumenes));
});

test("la primera respuesta incluye los cortes que ya están en memoria",async()=>{
  const { tableroCortes } = await import("./tableroCortes.js");
  const { buildHistoricalPadronKey } = await import("./r2PadronService.js");
  const codigos=["FOXPRO-20260601-100000-abc","FOXPRO-20260602-100000-abc"];
  const r2={configured:true,listHistorical:async()=>codigos.map(c=>({key:buildHistoricalPadronKey(c)})),
    loadHistorical:async()=>({records:[fila("1",12)]})};
  assert.deepEqual((await tableroCortes({resumenes:"1"},{pool:null,r2})).resumenes,{});
  await tableroCortes({grupo:codigos[0]},{pool:null,r2});
  assert.deepEqual(Object.keys((await tableroCortes({resumenes:"1"},{pool:null,r2})).resumenes),[codigos[0]]);
  await tableroCortes({},{pool:null,r2,preparar:true});
  assert.equal(Object.keys((await tableroCortes({resumenes:"1"},{pool:null,r2})).resumenes).length,2);
  assert.equal("resumenes" in await tableroCortes({},{pool:null,r2}),false);
});

test("cada barrio lleva el código que más se repite en sus claves", () => {
  const { resumen } = resumirCorte([
    ...["24-01-01", "24-01-02", "25-01-01"].map((clave_catastral, i) => ({ ...fila(String(i + 1), 10), clave_catastral })),
    { ...fila("9", 10), barrio_colonia: "Sin clave" }
  ]);
  assert.equal(resumen.barrios[0].codigo, "24");
  assert.equal(resumen.barrios[1].codigo, undefined);
});
