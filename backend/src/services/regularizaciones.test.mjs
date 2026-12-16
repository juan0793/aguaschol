import test from "node:test";
import assert from "node:assert/strict";
import {indiceServicios,revisarFichas} from "./regularizaciones.js";
import {alertasRegularizacion} from "./alertasRegularizacion.js";

const ficha={id:1,clave_catastral:"01-02-03-04",created_at:"2026-01-02",conexion_agua:"Por verificar"};
const casa={clave_catastral:"1-2-003-4",agua:"S"};
const otra={clave_catastral:"1-2-3",agua:"S"};
const corte=(dia,...filas)=>({fecha:"2026-01-0"+dia,indice:indiceServicios(filas)});
const tipos=(...cortes)=>revisarFichas([ficha],cortes).flatMap(c=>c.senales.map(s=>s.tipo));
test("el alta de la unidad es posterior a la ficha y no se confunde con la parcela",()=>{
  assert.deepEqual(tipos(corte(4,casa),corte(3,otra)),["alta"]);
  assert.deepEqual(tipos(corte(4,casa),corte(1,casa)),["existente"]);
});
test("se requiere un servicio explícitamente inactivo para inferir incorporación",()=>{
  assert.ok(tipos(corte(4,casa),corte(3,{...casa,agua:"N"})).includes("servicio"));
  assert.ok(!tipos(corte(4,casa),corte(3,{...casa,agua:""})).includes("servicio"));
  assert.ok(revisarFichas([{...ficha,conexion_agua:"No"}],[corte(4,casa)])[0].senales.some(s=>s.tipo==="diferencia"));
});
test("las ausencias, duplicados y vacíos no inventan una regularización",()=>{
  assert.deepEqual(tipos(corte(4,casa),corte(3),corte(2,otra)),["revisar"]);
  assert.deepEqual(tipos(corte(4,casa,casa),corte(3,otra)),["revisar"]);
  assert.deepEqual(tipos(corte(4,otra),corte(3,otra),corte(2,otra)),["pendiente"]);
  assert.deepEqual(tipos(corte(4,otra),corte(3),corte(2,otra)),[]);
});
test("solo administración sin vista previa puede consultar las alertas",async()=>{
  for(const user of [{role:"operator"},{role:"admin",preview:true}])
    await assert.rejects(alertasRegularizacion(user),{status:403});
});

test("el cruce conserva servicios desconocidos y presencia por corte",()=>{
  const [c]=revisarFichas([ficha],[corte(4,{...casa,alcantarillado:"N"}),corte(3,otra)]);
  assert.deepEqual(c.presencia,[true,false]);
  assert.deepEqual(c.servicios.map(s=>s.padron),["Si","No",null]);
});
