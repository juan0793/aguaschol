import test from "node:test";
import assert from "node:assert/strict";
import { diaCorto, filasDelDia, pendientesDeOtrosDias, sumarDias, textoDiferencia, valorCasilla } from "./cuadre.js";

test("las fechas del cuadre se mueven por día y se leen cortas", () => {
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.equal(sumarDias("2026-12-01", -1), "2026-11-30");
  assert.equal(diaCorto("2026-12-18"), "vie 18 dic");
});

test("la diferencia se explica en palabras", () => {
  assert.equal(textoDiferencia({ estado: "DIFERENCIA", dif_entregadas: 5, dif_devueltas: 0 }), "Le diste 5 documentos más de lo que registró");
  assert.equal(textoDiferencia({ estado: "DIFERENCIA", dif_entregadas: 0, dif_devueltas: -1 }), "Te devolvió 1 documento menos que sus sobrantes");
  assert.equal(textoDiferencia({ estado: "DIFERENCIA", dif_entregadas: -2, dif_devueltas: 3 }), "Le diste 2 documentos menos de lo que registró · devolvió 3 documentos más que sus sobrantes");
  assert.equal(textoDiferencia({ estado: "CUADRA", dif_entregadas: 0 }), "");
});

test("filas del día y pendientes de otros días por tipo", () => {
  const filas = [
    { fecha: "2026-12-18", tipo_documento: "FACTURA", estado: "CUADRA" },
    { fecha: "2026-12-18", tipo_documento: "NOTA_COBRO", estado: "SIN_CUADRE" },
    { fecha: "2026-12-17", tipo_documento: "FACTURA", estado: "DIFERENCIA" },
    { fecha: "2026-12-16", tipo_documento: "FACTURA", estado: "EN_RUTA" }
  ];
  assert.equal(filasDelDia(filas, "2026-12-18", "FACTURA").length, 1);
  assert.deepEqual(pendientesDeOtrosDias(filas, "2026-12-18", "FACTURA").map((fila) => fila.fecha), ["2026-12-17"]);
});

test("una casilla vacía es sin anotar y lo demás debe ser entero", () => {
  assert.equal(valorCasilla(" "), null);
  assert.equal(valorCasilla("12"), 12);
  assert.ok(Number.isNaN(valorCasilla("1,5")));
});
