import test from "node:test";
import assert from "node:assert/strict";
import { periodoCalendario, agruparPorDia, efectividadDe, lunesDe, rangoEnPalabras, seleccionEnPalabras, serieDeDias, topeDeEscala } from "./anteriores.js";

test("serieDeDias rellena los días sin lotes del rango", () => {
  const serie = serieDeDias([
    { fecha: "2026-12-08", lotes: 2, asignadas: 200, entregadas: 190, sobrantes: 10, en_ruta: 0 },
    { fecha: "2026-12-10", lotes: 1, asignadas: 100, entregadas: 0, sobrantes: 0, en_ruta: 100, abiertos: 1 }
  ], { desde: "2026-12-07", hasta: "2026-12-10" });
  assert.equal(serie.modo, "dia");
  assert.deepEqual(serie.columnas.map((c) => c.clave), ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10"]);
  assert.equal(serie.columnas[0].lotes, 0);
  assert.equal(serie.columnas[1].efectividad, 95);
  assert.equal(serie.columnas[3].efectividad, null, "todo en ruta no tiene efectividad");
  assert.equal(serie.columnas[0].inicial, "lun");
  assert.equal(serie.columnas[0].mes, "dic");
});

test("serieDeDias sin desde arranca en el primer día con datos", () => {
  const serie = serieDeDias([{ fecha: "2026-12-09", lotes: 1 }], { hasta: "2026-12-10" });
  assert.deepEqual(serie.columnas.map((c) => c.clave), ["2026-12-09", "2026-12-10"]);
});

test("serieDeDias pasa a semanas con un rango largo", () => {
  const serie = serieDeDias([
    { fecha: "2026-10-01", lotes: 1, entregadas: 10, sobrantes: 0 },
    { fecha: "2026-10-02", lotes: 1, entregadas: 20, sobrantes: 5 }
  ], { desde: "2026-10-01", hasta: "2026-12-10" });
  assert.equal(serie.modo, "semana");
  assert.equal(serie.columnas[0].desde, "2026-10-01");
  assert.equal(serie.columnas[0].hasta, "2026-10-04", "la primera semana termina el domingo");
  assert.equal(serie.columnas[0].entregadas, 30);
  assert.equal(serie.columnas[1].desde, "2026-10-05");
  assert.equal(serie.columnas.at(-1).hasta, "2026-12-10");
});

test("lunesDe y topeDeEscala", () => {
  assert.equal(lunesDe("2026-12-10"), "2026-12-07");
  assert.equal(lunesDe("2026-12-13"), "2026-12-07", "el domingo cierra la semana");
  assert.equal(topeDeEscala(430), 500);
  assert.equal(topeDeEscala(1200), 2000);
  assert.equal(topeDeEscala(0), 10);
});

test("agruparPorDia suma por fecha y respeta el orden", () => {
  const grupos = agruparPorDia([
    { id: 3, fecha: "2026-12-10", estado: "CERRADO", total_asignadas: 100, total_sobrantes: 4 },
    { id: 2, fecha: "2026-12-10", estado: "ABIERTO", total_asignadas: 50, total_sobrantes: 0 },
    { id: 1, fecha: "2026-12-09T00:00:00.000Z", estado: "CERRADO", total_asignadas: 80, total_sobrantes: 0 }
  ]);
  assert.deepEqual(grupos.map((g) => g.fecha), ["2026-12-10", "2026-12-09"]);
  assert.equal(grupos[0].items.length, 2);
  assert.equal(grupos[0].lotes, 2);
  assert.equal(grupos[0].entregadas, 96);
  assert.equal(grupos[0].en_ruta, 50);
  assert.equal(grupos[0].efectividad, 96);
  assert.equal(efectividadDe({ entregadas: 0, sobrantes: 0 }), null);
});

test("textos de rango y selección", () => {
  assert.equal(rangoEnPalabras("2026-11-11", "2026-12-10"), "11 nov – 10 dic");
  assert.equal(rangoEnPalabras("", "2026-12-10"), "hasta el 10 dic");
  assert.equal(seleccionEnPalabras("2026-12-10", "2026-12-10", 2026), "jueves 10 de diciembre");
  assert.equal(seleccionEnPalabras("2026-12-07", "2026-12-13", 2026), "semana del 7 al 13 dic");
  assert.equal(seleccionEnPalabras("2025-12-31", "", 2026), "miércoles 31 de diciembre de 2025");
});

test("el calendario cruza el año de lunes a domingo", () => {
  const semana = periodoCalendario("2027-01-01", false);
  assert.equal(semana.inicio, "2026-12-28");
  assert.equal(semana.fin, "2027-01-03");
  assert.equal(semana.dias.length, 7);
  assert.equal(semana.siguiente, "2027-01-04");
  assert.equal(semana.anterior, "2026-12-27");
});

test("el calendario respeta años bisiestos y meses de seis filas", () => {
  const mes = periodoCalendario("2024-02-19", true);
  assert.equal(mes.fin, "2024-02-29");
  assert.equal(mes.anterior, "2024-01-31");
  assert.equal(mes.siguiente, "2024-03-01");
  assert.equal(mes.dias[0], "2024-01-29");
  assert.equal(mes.dias.at(-1), "2024-03-03");
  assert.equal(periodoCalendario("2026-03-31", true).dias.length, 42);
});
