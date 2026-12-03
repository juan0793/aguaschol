import test from "node:test";
import assert from "node:assert/strict";
import { barriosDeLaHoja, buildCarteraMoraMarkup, cambioTexto } from "./carteraMoraPrint.js";

const barrio = (name, total, extra = {}) => ({ name, debt: { total, capital: total / 2, intereses: total / 2, deudores: 2, criticos: 1, ...extra } });

test("barriosDeLaHoja: los mayores y el resto suman la mora total", () => {
  const filas = Array.from({ length: 20 }, (_, i) => barrio(`B${i}`, (i + 1) * 100)).concat([barrio("Cero", 0)]);
  const hoja = barriosDeLaHoja(filas, 15);
  assert.equal(hoja.visibles.length, 15);
  assert.equal(hoja.visibles[0].name, "B19");
  assert.equal(hoja.cantidad, 20);
  assert.equal(hoja.resto.cantidad, 5);
  assert.equal(hoja.total.total, hoja.visibles.reduce((s, b) => s + b.debt.total, 0) + hoja.resto.total);
});

test("cambioTexto usa signo menos y porcentaje", () => {
  assert.equal(cambioTexto(-6_200_000, 235_400_000), "−L 6.2 M (−2.6 %)");
  assert.equal(cambioTexto(12, 100, { dinero: false }), "+12 (+12.0 %)");
  assert.equal(cambioTexto(0, 10), "sin cambio");
});

test("la hoja no usa tarjetas y escapa los nombres", () => {
  const html = buildCarteraMoraMarkup({
    debt: { total: 1000, capital: 400, intereses: 600, deudores: 4, criticos: 1 },
    padron: { records: 10, barrios: 2 },
    servicios: [{ label: "Agua potable", active: 3, inactive: 1, unknown: 0, debt: 900 }],
    barrios: [barrio("<Centro>", 1000)],
    padronFecha: "2 de diciembre de 2026",
    generadoEn: "3 de diciembre de 2026"
  });
  assert.match(html, /Cartera en mora/);
  assert.match(html, /&lt;Centro&gt;/);
  assert.doesNotMatch(html, /print-field|print-grid|card/);
  assert.match(html, /60\.0 %/);
});
