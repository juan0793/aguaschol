import test from "node:test";
import assert from "node:assert/strict";
import { bajasDelCorte, cambiosImpresos, analizarCobranza, seguimiento, seleccionarReporte } from "./cobranza.js";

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
  activateMasterRecordsInMemory([fila(1,1200),fila(2,1000),fila(7,200000,{valor:150000,intereses:50000})],{codigoLote:"uno"});
  await llamar({accion:"nota",corte:"uno",id:"2",nota:"Revisar",excluido:true});
  await llamar({accion:"impresion",corte:"uno",ids:["1","2","7"],impreso:true});
  const lista=(await llamar(null)).data.filas;
  assert.equal(lista.find(f=>f.id==="2").nota,"Revisar");
  assert.ok(lista.every(f=>f.impreso));
  await llamar({accion:"impresion",corte:"uno",ids:["1"],impreso:false});
  assert.equal((await llamar(null)).data.filas.find(f=>f.id==="1").impreso,false);
  assert.equal((await llamar({accion:"reporte",corte:"uno",ids:["2"]})).codigo,409);
  const {data} = await llamar({accion:"reporte",corte:"uno",ids:["1"]});
  await llamar({accion:"impresion",corte:"uno",ids:["1"],impreso:true});
  activateMasterRecordsInMemory([fila(1,0),fila(2,1000),fila(7,165000,{valor:125000,intereses:40000})],{codigoLote:"dos"});
  assert.equal((await llamar(null)).data.filas.find(f=>f.id==="2").impreso,false);
  assert.equal((await llamar({accion:"reporte",corte:"uno",ids:["1"]})).codigo,409);
  assert.equal((await llamar(null,{reporte:data.id})).data.filas[0].estado,"Al día");
  const cambios = async () => (await llamar(null,{cambios:"1"})).data.filas;
  assert.equal((await cambios()).find(f=>f.id==="1").antes,120000);
  assert.equal((await cambios()).find(f=>f.id==="1").abono,120000);
  assert.equal((await cambios()).find(f=>f.id==="2").abono,0);
  const f = (await cambios()).find(f=>f.id==="7");
  assert.deepEqual([f.capitalAntes,f.interesesAntes,f.capital,f.intereses,f.abono],
    [15000000,5000000,12500000,4000000,3500000]);
  assert.equal((await llamar({accion:"reporte",corte:"dos",ids:["2"]})).data.filas[0].saldo,100000);
});

test("impresos incluye saldo cero y deuda inferior al mínimo sin atribuir cambios de titular", () => {
  const { porId } = analizarCobranza([fila(1,0),fila(2,500),fila(3,2000),fila(4,0,{nombre:"Otro"}),fila(5,null)]);
  const anteriores = [...analizarCobranza([1,2,3,4,5,6].map(id=>fila(id,1500))).porId.values()];
  const resultado = cambiosImpresos(anteriores,porId);
  assert.deepEqual(resultado.filas.map(f=>[f.id,f.estado,f.antes,f.saldo]),[["1","Al día",150000,0],["2","Disminuyó",150000,50000]]);
  assert.equal(resultado.verificar,3);
});

test("el abono refleja la baja neta sin sumar dos veces capital e intereses",()=>{
  const antes = analizarCobranza([fila(1,200000,{valor:150000,intereses:50000})]).pendientes;
  const comparar = (valor,intereses)=>cambiosImpresos(antes,analizarCobranza([
    fila(1,valor+intereses,{valor,intereses})
  ]).porId,true).filas[0].abono;
  assert.equal(comparar(120000,55000),2500000);
  assert.equal(comparar(150000,49000),100000);
  assert.equal(comparar(150000,51000),0);
  assert.equal(comparar(0,0),20000000);
});

test("quién abonó sin estar marcado sale de comparar con el corte anterior", async () => {
  const { resumirCorte } = await import("./tableroCortes.js");
  const antes = resumirCorte([fila(1,1500),fila(2,800,{agua:"N"}),fila(3,900),fila(4,700),fila(5,-10),fila(6,600),fila(6,600)]);
  const { porId } = analizarCobranza([fila(1,1200),fila(2,0,{agua:"N"}),fila(3,950),fila(4,100,{nombre:"Otro"}),fila(5,-60),fila(6,10)]);
  const filas = bajasDelCorte(antes.saldos,porId);
  assert.deepEqual(filas.map(f=>[f.id,f.abono,f.estado]),[["2",80000,"Al día"],["1",30000,"Disminuyó"]]);
  assert.equal(filas[1].capitalAntes,150000);
});
