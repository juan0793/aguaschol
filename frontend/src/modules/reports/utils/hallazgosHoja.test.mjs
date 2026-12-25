import test from "node:test";
import assert from "node:assert/strict";
import { hojaHallazgos } from "./hallazgosHoja.js";

const items = [
  { base: "10-01-01", clave: "10-01-01", barrio: "10 - Barrio San", puntos: [7, 9], cuentas: [
    { abonado: "1", clave: "10-01-01-01", nombre: "ANA", agua: true, alcantarillado: false, deuda: 120.5 },
    { abonado: "2", clave: "10-01-01-02", nombre: "LUIS", agua: false, alcantarillado: false, deuda: 0 }
  ] }
];

test("cobro lista solo las cuentas que deben y las suma", () => {
  const hoja = hojaHallazgos(items, { tipo: "cobro", periodo: "Septiembre 2026", total: 120.5 });
  assert.deepEqual(hoja.secciones[0].filas.map((fila) => fila[3]), ["ANA"]);
  assert.equal(hoja.secciones[0].pie[5], "L 120.50");
});

test("facturación lista todas las cuentas del predio, con los puntos GPS una vez", () => {
  const { filas } = hojaHallazgos(items, { tipo: "facturacion", periodo: "Septiembre 2026" }).secciones[0];
  assert.deepEqual(filas.map((fila) => [fila[3], fila[6]]), [["ANA", "#7 #9"], ["LUIS", ""]]);
});

test("un punto sin coordenadas lo dice", () => {
  const { filas } = hojaHallazgos([{ id: 4, point_type: "otro", barrio: "Sin barrio" }], { tipo: "sin_clave" }).secciones[0];
  assert.equal(filas[0][7], "Sin coordenadas");
});
