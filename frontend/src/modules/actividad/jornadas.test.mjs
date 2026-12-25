import test from "node:test";
import assert from "node:assert/strict";
import { columnasDe, iniciales, isoDia, mayorColumna, nombrePropio, repartir, sumarDias, sumarEnVivo } from "./jornadas.js";

test("un día se ve por horas, un mes por días y un trimestre por semanas", () => {
  const horas = columnasDe({ desde: "2026-12-24", hasta: "2026-12-24", celdas: [{ t: "5" }, { t: "21" }] });
  assert.deepEqual([horas[0].clave, horas.at(-1).clave, horas.length], ["5", "21", 17]);
  assert.equal(columnasDe({ desde: "2026-12-24", hasta: "2026-12-24" }).length, 13);
  const dias = columnasDe({ desde: "2026-12-18", hasta: "2026-12-24", hoy: "2026-12-24" });
  assert.deepEqual(dias.map((c) => c.abajo), ["18", "19", "20", "21", "22", "23", "24"]);
  assert.deepEqual(dias.map((c) => Boolean(c.descanso)), [false, true, true, false, false, false, false]);
  assert.equal(dias.at(-1).hoy, true);
  const semanas = columnasDe({ desde: "2026-10-01", hasta: "2026-12-24", hoy: "2026-12-24" });
  assert.deepEqual([semanas.length, semanas[0].clave, semanas.at(-1).clave, semanas.at(-1).hoy], [13, "2026-09-28", "2026-12-21", true]);
});

test("reparte por persona, columna y área; las semanas juntan sus días", () => {
  const celdas = [{ id: 5, t: "2026-12-23", area: "fichas", n: 3 }, { id: 5, t: "2026-12-23", area: "entregas", n: 2 }, { id: 5, t: "2026-12-22", area: "fichas", n: 1 }, { id: 8, t: "2026-12-22", area: "campo", n: 9 }];
  const de = { filaDe: (c) => c.id, parteDe: (c) => c.area, valorDe: (c) => c.n };
  const filas = repartir(celdas, columnasDe({ desde: "2026-12-18", hasta: "2026-12-24" }), de);
  assert.equal(filas.get(5).total, 6);
  assert.deepEqual([...filas.get(5).columnas.get("2026-12-23").partes], [["fichas", 3], ["entregas", 2]]);
  assert.equal(mayorColumna(filas.values()), 9);
  const porSemana = repartir(celdas, columnasDe({ desde: "2026-10-01", hasta: "2026-12-24" }), de);
  assert.equal(porSemana.get(5).columnas.get("2026-12-21").total, 6);
});

test("lo que llega en vivo suma en su celda o crea una nueva", () => {
  const ahora = new Date();
  const evento = { actor_id: 5, categoria: "fichas", created_at: ahora.toISOString(), final: true };
  const uno = sumarEnVivo({ por: "dia", celdas: [] }, evento);
  assert.deepEqual(uno.celdas, [{ id: 5, t: isoDia(ahora), area: "fichas", n: 1, cerrados: 1 }]);
  assert.equal(sumarEnVivo(uno, { ...evento, final: false }).celdas[0].n, 2);
  assert.equal(sumarEnVivo({ por: "hora", celdas: [] }, evento).celdas[0].t, String(ahora.getHours()));
});

test("fechas e iniciales", () => {
  assert.equal(sumarDias("2026-12-31", 1), "2027-01-01");
  assert.deepEqual([iniciales("oscar ivan alvarez"), iniciales("diego"), iniciales("")], ["OI", "D", "?"]);
  assert.deepEqual([nombrePropio("oscar ivan álvarez"), nombrePropio("Melisa maradiaga"), nombrePropio("QA")], ["Oscar Ivan Álvarez", "Melisa Maradiaga", "QA"]);
});
