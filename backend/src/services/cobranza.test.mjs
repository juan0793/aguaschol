import test from "node:test";
import assert from "node:assert/strict";
import { analizarCobranza, seguimiento, seleccionarReporte } from "./cobranza.js";

const fila = (id, total, otros = {}) => ({
  abonado:String(id), clave_catastral:"01-01-01-"+String(id).padStart(2,"0"), nombre:"Cuenta "+id,
  barrio_colonia:"Centro", agua:"S", valor:total, intereses:0, total, ...otros
});

test("Excel conserva abonado como texto y dinero como valor numérico",async()=>{
  const {libroCobranza}=await import("./libroCobranza.js");
  const {default:ExcelJS}=await import("exceljs");
  const libro=new ExcelJS.Workbook();
  await libro.xlsx.load(await libroCobranza([{id:"001",capital:120,intereses:3,saldo:123}],"actual",new Map()));
  const hoja=libro.worksheets[0];
  assert.equal(hoja.getCell("A3").value,"001");
  assert.equal(hoja.getCell("G3").value,1.23);
  assert.equal(hoja.getCell("G4").formula,"SUBTOTAL(109,G3:G3)");
});

test("rango inclusivo en centavos y mínimo por defecto",()=>{
  const {porId}=analizarCobranza([fila(1,500),fila(2,999.99),fila(3,1000)],1);
  assert.equal(seleccionarReporte(["1","2"],porId,new Map(),50000,99999).length,2);
  assert.equal(seleccionarReporte(["3"],porId,new Map(),50000,99999),null);
  assert.equal(seleccionarReporte(["1"],porId,new Map()),null);
  assert.equal(seleccionarReporte(["1"],porId,new Map(),60000,50000),null);
});

test("solo agua activa desde L 1,000 y sin inconsistencias", () => {
  const { pendientes, porId } = analizarCobranza([fila(1,999.99),fila(2,1000),fila(3,1200,{agua:"N",barrido:"S"}),
    fila(4,1400,{agua:"N"}),fila(5,1500,{valor:300}),fila(6,1100,{clave_catastral:""}),fila(7,1700,{nombre:""})]);
  assert.deepEqual(pendientes.filter(f=>!f.motivo).map(f=>f.id),["2"]);
  assert.equal(pendientes.filter(f=>f.motivo).length,4);
  for (const id of ["1","3","4","5","6","7","8"]) assert.equal(seleccionarReporte(["2",id],porId,new Map()),null);
  assert.equal(seleccionarReporte(["2"],porId,new Map([["2",{excluido:true}]])),null);
  assert.equal(seleccionarReporte(["2"],porId,new Map())[0].saldo,100000);
});
test("claves compartidas y números duplicados quedan fuera aun con una cuenta al día",()=>{
  const { pendientes,porId } = analizarCobranza([fila(1,1500),fila(2,0,{clave_catastral:"1-1-1-1"}),fila(3,1200),fila(3,0)]);
  assert.equal(pendientes.length,2);
  assert.ok(pendientes.every(f=>f.motivo));
  assert.equal(porId.get("3"),null);
});
test("no cuenta desapariciones o cambios de identidad como saldo cero",()=>{
  const base = analizarCobranza([1,2,3,4,5,6].map(i=>fila(i,1500))).pendientes;
  const actual = analizarCobranza([fila(1,0),fila(2,400),fila(3,1700),fila(4,1500),fila(6,0,{nombre:"Otra persona"})]);
  const filas = seguimiento(base,actual.porId);
  assert.deepEqual(filas.map(f=>f.estado),["Al día","Disminuyó","Aumentó","Sin cambios","Ausente","Verificar identidad o saldo"]);
  assert.equal(filas[4].saldo,null);
});

test("reporte en memoria, exclusión por corte, rechazo de lote obsoleto y comparación", async () => {
  process.env.USE_MEMORY_DB = "true";
  const { activateMasterRecordsInMemory } = await import("./claveLookupService.js");
  const { cobranza } = await import("../controllers/cobranzaController.js");
  const llamar = async (body,query={}) => {
    const res = {set(){},status(n){this.codigo=n;return this;},json(d){this.data=d;}};
    await cobranza({method:body?"POST":"GET",authUser:{id:1},body,query},res,e=>{throw e;});
    return res;
  };
  activateMasterRecordsInMemory([fila(1,1200),fila(2,1000)],{codigoLote:"uno"});
  await llamar({accion:"nota",corte:"uno",id:"2",nota:"Revisar",excluido:true});
  await llamar({accion:"impresion",corte:"uno",ids:["1","2"],impreso:true});
  const lista=(await llamar(null)).data.filas;
  assert.equal(lista.find(f=>f.id==="2").nota,"Revisar");
  assert.ok(lista.every(f=>f.impreso));
  await llamar({accion:"impresion",corte:"uno",ids:["1"],impreso:false});
  assert.equal((await llamar(null)).data.filas.find(f=>f.id==="1").impreso,false);
  assert.equal((await llamar({accion:"reporte",corte:"uno",ids:["2"]})).codigo,409);
  const {data} = await llamar({accion:"reporte",corte:"uno",ids:["1"]});
  activateMasterRecordsInMemory([fila(1,0),fila(2,1000)],{codigoLote:"dos"});
  assert.equal((await llamar(null)).data.filas.find(f=>f.id==="2").impreso,false);
  assert.equal((await llamar({accion:"reporte",corte:"uno",ids:["1"]})).codigo,409);
  assert.equal((await llamar(null,{reporte:data.id})).data.filas[0].estado,"Al día");
  assert.equal((await llamar({accion:"reporte",corte:"dos",ids:["2"]})).data.filas[0].saldo,100000);
});
