import test from "node:test";
import assert from "node:assert/strict";
import { debtMetricLabel, debtRanking, debtRankingAll, sumDebtRows } from "./dashboardSelectors.js";
import { barriosDeLaHoja, cambioTexto, hojaCartera, hojaRanking } from "./tableroHojas.js";

const barrio = (name, total) => ({ name, debt: { total, capital: total / 2, intereses: total / 2, deudores: 2, criticos: 1 } });
const barrios = [
  { barrio_colonia: "BO. CABAÑAS", total_registros: 20, deuda: { capital: 60, intereses: 40, total: 100, deudores: 8, criticos: 3 } },
  { barrio_colonia: "COL. JULIO MIDENCE", total_registros: 30, deuda: { capital: 200, intereses: 100, total: 300, deudores: 12, criticos: 5 } },
  { barrio_colonia: "BO. SIN MORA", total_registros: 5, deuda: { capital: 0, intereses: 0, total: 0, deudores: 0, criticos: 0 } },
  ...Array.from({ length: 8 }, (_, i) => ({ barrio_colonia: `BARRIO ${i}`, total_registros: 1, deuda: { capital: 1, intereses: 1, total: 2, deudores: 1, criticos: 1 } }))
];

test("los barrios mayores y el resto suman la mora total", () => {
  const hoja = barriosDeLaHoja([...Array.from({ length: 20 }, (_, i) => barrio(`B${i}`, (i + 1) * 100)), barrio("Cero", 0)], 15);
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

test("la cartera dice qué parte son intereses y sale completa sin lote anterior", () => {
  const hoja = hojaCartera({
    debt: { total: 1000, capital: 400, intereses: 600, deudores: 4, criticos: 1 }, padron: { records: 10 },
    servicios: [{ label: "Agua potable", active: 3, inactive: 1, unknown: 0, debt: 900 }], barrios: [barrio("Centro", 1000)]
  });
  assert.equal(hoja.cifras[2][2], "60.0 %");
  assert.equal(hoja.secciones[0].columnas.length, 3);
  assert.ok(hoja.secciones[0].filas.every((fila) => fila.length === 3));
});

test("mora por barrio: todos los que deben, en el orden del panel, con su total", () => {
  const todos = debtRankingAll(barrios);
  assert.equal(todos.length, 10);
  assert.equal(debtRanking(barrios).length, 5);
  assert.deepEqual(todos.slice(0, 2).map((fila) => fila.name), ["COL. JULIO MIDENCE", "BO. CABAÑAS"]);
  assert.deepEqual(debtRanking(barrios).map((fila) => fila.name), todos.slice(0, 5).map((fila) => fila.name));
  assert.deepEqual(debtRankingAll([{ barrio_colonia: "ZZZ", deuda: { total: 50 } }, { barrio_colonia: "AAA", deuda: { total: 50 } }]).map((fila) => fila.name), ["AAA", "ZZZ"]);
  assert.deepEqual(sumDebtRows(todos), { capital: 268, intereses: 148, total: 416, deudores: 28, criticos: 16, records: 58 });
  assert.deepEqual(sumDebtRows([]), { capital: 0, intereses: 0, total: 0, deudores: 0, criticos: 0, records: 0 });
  assert.equal(debtMetricLabel("accounts"), "Abonados con mora");
  const { filas, pie, columnas } = hojaRanking({ rows: todos, selectedBarrios: ["BO. CABAÑAS"] }).secciones[0];
  assert.equal(filas.length, 10);
  assert.ok(filas.every((fila) => fila.length === columnas.length) && pie.length === columnas.length);
  assert.equal(filas[0].at(-1).texto, "72.1 %");
  assert.deepEqual(filas.filter((fila) => fila[1].detalle).map((fila) => fila[1].texto), ["BO. CABAÑAS"]);
  assert.equal(hojaRanking({ rows: [] }).secciones[0].pie.at(-1), "0 %");
});
