import test from "node:test";
import assert from "node:assert/strict";
import { compararGrupos, limiteAtipico, grupo, escalaGrafica, serieGrafica } from "./cortes.js";
const corte = total=>({ barrios:[{nombre:"Centro",total,servicios:{agua:{total}}}] });
test("el filtro de barrio conserva montos por servicio y diferencia sin historial de cero",()=>{
  assert.equal(grupo(corte(100),"Centro","agua").total,100);
  assert.equal(compararGrupos(corte(100),null,"",false)[0].cambio,null);
  assert.equal(compararGrupos(corte(100),corte(0),"",false)[0].cambio,100);
  assert.equal(compararGrupos(corte(100),corte(200),"Centro",true)[0].nombre,"Alcantarillado");
});
test("atípicos solo con muestra suficiente",()=>{
  const filas=[-5,-4,-1,0,1,2,3,80].map(cambio=>({cambio}));
  assert.equal(limiteAtipico(filas.slice(1)),Infinity);
  assert.equal(limiteAtipico(filas),9);
});

test("un barrio ausente no genera saldos ni variaciones artificiales",()=>{
  const sinBarrio = {barrios:[]};
  assert.equal(grupo(sinBarrio,"Centro"),null);
  assert.equal(compararGrupos(corte(100),sinBarrio,"",false)[0].cambio,null);
  assert.equal(compararGrupos(sinBarrio,corte(100),"",false)[0].cambio,null);
  assert.equal(grupo(corte(0),"Centro").total,0);
});
test("la variación conserva ceros reales y no salta cortes sin datos",()=>{
  const serie=[100,0,300,null,50,50].map((valor,corte)=>({valor,corte}));
  assert.deepEqual(serieGrafica(serie,"cambio").map(p=>p.valor),[-100,300,null,null,0]);
  assert.deepEqual(serieGrafica(serie,"barras"),serie);
});
test("la escala de barras incluye el cero y la de línea permite ver variaciones pequeñas",()=>{
  for (const valores of [[0,0],[50,60],[-30,-90],[-112,33]]) {
    const {base,paso,tramos} = escalaGrafica(valores,"barras");
    assert.ok(base<=Math.min(0,...valores));
    assert.ok(base+paso*tramos>=Math.max(0,...valores));
  }
  assert.ok(escalaGrafica([1284936436,1287810376],"linea").base>1200000000);
});
