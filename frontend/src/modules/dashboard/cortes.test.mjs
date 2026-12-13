import test from "node:test";
import assert from "node:assert/strict";
import { compararGrupos, limiteAtipico, grupo } from "./cortes.js";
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
