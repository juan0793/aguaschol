import test from "node:test";
import assert from "node:assert/strict";
import { opcionesTotal, totalDesdeAvance, totalDesdeCuadre, totalValido } from "./totalBarrio.js";

test("solo vale un número entero de facturas", () => {
  assert.equal(totalValido("1,250"), 1250);
  for (const texto of ["", "0", "20001", "doce", null]) assert.equal(totalValido(texto), null);
});

test("el avance ofrece lo registrado, los ciclos anteriores y el padrón", () => {
  const barrio = { codigo: "14", nombre: "Barrio Ejemplo", claves: 210, total: { registradas: 150, anteriores: 300, corregido: null } };
  assert.equal(totalDesdeAvance(barrio).actual, 300);
  assert.deepEqual(opcionesTotal(totalDesdeAvance(barrio)).map((opcion) => opcion.valor), [150, 300, 210]);
  assert.equal(totalDesdeAvance({ ...barrio, total: { ...barrio.total, corregido: { facturas: 150 } } }).actual, 150);
  assert.equal(totalDesdeAvance({ codigo: "14" }), null);
});

test("el cuadre ofrece el total automático aunque ya esté corregido", () => {
  const datos = totalDesdeCuadre({ codigo: "14", nombre: "Barrio Ejemplo", facturas: 150, automatico: 205, registradas: 0, corregido: { facturas: 150 } });
  assert.equal(datos.actual, 150);
  assert.deepEqual(opcionesTotal(datos).map((opcion) => opcion.valor), [205]);
});
