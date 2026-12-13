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
    r2:{configured:true,loadHistorical:async key=>({records:[fila("101",key==="previo"?0:150)]})}
  };
  const actual = await tableroCortes({},mocks);
  assert.equal(actual.lotes.length,3);
  assert.equal(actual.resumen.global.total,10000);
  assert.equal((await tableroCortes({codigo:"previo"},mocks)).resumen.global.total,0);
  const detalle = await tableroCortes({codigo:"actual",detalle:"1",disponibles:"actual,previo,viejo",anterior:"viejo",filtro:"reincidente"},mocks);
  assert.deepEqual(detalle.filas[0].serie,[10000,0,15000]);
  assert.equal(detalle.filas[0].antes,15000);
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
