import test from "node:test";
import assert from "node:assert/strict";
import { barriosDe, planTraspaso, resumenTraspaso } from "./traspaso.js";

const barrios = [
  { codigo: "10", claves: 300, responsable_id: 1, orden_ruta: 2 },
  { codigo: "11", claves: 200, responsable_id: 1, orden_ruta: 1 },
  { codigo: "12", claves: 100, responsable_id: 1, orden_ruta: null },
  { codigo: "20", claves: 400, responsable_id: 2, orden_ruta: 1 },
  { codigo: "21", claves: 50, responsable_id: 2, orden_ruta: 3 },
  { codigo: "30", claves: 80, responsable_id: null, orden_ruta: null }
];

test("los barrios de una persona salen en su orden de ruta", () => {
  assert.deepEqual(barriosDe(barrios, 1).map((barrio) => barrio.codigo), ["11", "10", "12"]);
  assert.deepEqual(barriosDe(barrios, ""), []);
});

test("el traspaso deja los barrios al final de la ruta del que los recibe", () => {
  assert.deepEqual(planTraspaso({ barrios, origen: 1, destino: 2 }), [
    { barrio_codigo: "11", responsable_id: 2, orden_ruta: 4 },
    { barrio_codigo: "10", responsable_id: 2, orden_ruta: 5 },
    { barrio_codigo: "12", responsable_id: 2, orden_ruta: 6 }
  ]);
  assert.deepEqual(planTraspaso({ barrios, origen: 1, destino: 2, codigos: ["12"] }), [{ barrio_codigo: "12", responsable_id: 2, orden_ruta: 4 }]);
});

test("sin destino los barrios quedan sin asignar; sin barrios no hay cambios", () => {
  assert.deepEqual(planTraspaso({ barrios, origen: 2, destino: "" }), [
    { barrio_codigo: "20", responsable_id: "", orden_ruta: "" },
    { barrio_codigo: "21", responsable_id: "", orden_ruta: "" }
  ]);
  assert.deepEqual(planTraspaso({ barrios, origen: 9, destino: 2 }), []);
});

test("el resumen dice cómo queda cada uno", () => {
  const resumen = resumenTraspaso({ barrios, origen: 1, destino: 2, codigos: ["10", "12"] });
  assert.equal(resumen.pasan, 2);
  assert.equal(resumen.claves, 400);
  assert.deepEqual(resumen.origen, { antes: 3, despues: 1, claves: 200 });
  assert.deepEqual(resumen.destino, { antes: 2, despues: 4, claves: 850 });
});
