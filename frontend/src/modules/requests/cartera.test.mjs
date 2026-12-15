import test from "node:test";
import assert from "node:assert/strict";
import {analizar,balance,tendencia} from "./cartera.js";

test("compara las mismas cuentas sin convertir ausencias en pagos",()=>{
  const filas=[{id:"1",saldo:600,barrio:"N"},{id:"2",saldo:400,barrio:"S"}];
  const a=analizar(filas,{fechas:["a","b","c"],series:{1:[600,500,300],2:[400,500,null]}});
  assert.deepEqual(a.serie.map(p=>p.saldo),[600,500,300]);
  assert.equal(a.cambio,0);
  assert.equal(a.mitad,1);
  assert.equal(a.media,500);
  assert.equal(a.completo,false);
  assert.equal(a.barrios[0].nombre,"N");
  assert.equal(balance([{antes:700,saldo:null},{antes:10,saldo:0}]).cambio,-10);
});
test("clasifica la mora usando cortes consecutivos",()=>{
  assert.equal(tendencia([300,200,100]),"Mora creciente");
  assert.equal(tendencia([300,300,300]),"Mora persistente");
  assert.equal(tendencia([300,null,100]),"Sin comparación");
  assert.equal(tendencia([300,0]),"Nueva mora");
  assert.equal(tendencia([300,400]),"En descenso");
});
