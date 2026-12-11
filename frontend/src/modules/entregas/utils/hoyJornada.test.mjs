import test from "node:test";
import assert from "node:assert/strict";
import { bitacoraDelDia, haceCuanto, horaDeBitacora, lotesEnRuta, tramosDelArco } from "./hoyJornada.js";

const lote = (id, estado, created_at, closed_at = null) => ({ id, estado, created_at, closed_at, total_asignadas: 10, total_sobrantes: 1 });

test("la bitácora pone cada apertura y cada cierre, lo más reciente arriba", () => {
  const eventos = bitacoraDelDia([
    lote(1, "CERRADO", "2026-12-11T13:00:00Z", "2026-12-11T21:20:00Z"),
    lote(2, "ABIERTO", "2026-12-11T14:00:00Z"),
    lote(3, "CERRADO", "2026-12-11T13:05:00Z", "2026-12-11T21:24:00Z")
  ]);
  assert.deepEqual(eventos.map((e) => e.clave), ["c-3", "c-1", "a-2", "a-3", "a-1"]);
});

test("un lote sin hora no se pierde: va al final", () => {
  const eventos = bitacoraDelDia([lote(7, "CERRADO", null, null), lote(8, "ABIERTO", "2026-12-11T14:00:00Z")]);
  assert.deepEqual(eventos.map((e) => e.clave), ["a-8", "c-7", "a-7"]);
  assert.equal(eventos[1].en, null);
});

test("un lote reabierto no muestra cierre", () => {
  const eventos = bitacoraDelDia([lote(4, "ABIERTO", "2026-12-11T14:00:00Z", null)]);
  assert.deepEqual(eventos.map((e) => e.tipo), ["abrio"]);
});

test("en ruta: solo abiertos, el más viejo primero", () => {
  const ruta = lotesEnRuta([lote(1, "ABIERTO", "2026-12-11T15:00:00Z"), lote(2, "CERRADO", "2026-12-11T13:00:00Z"), lote(3, "ABIERTO", "2026-12-11T13:00:00Z")]);
  assert.deepEqual(ruta.map((l) => l.id), [3, 1]);
});

test("hora de la bitácora dice ayer cuando corresponde", () => {
  const hoy = new Date();
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const ayer = new Date(hoy); ayer.setDate(hoy.getDate() - 1);
  assert.match(horaDeBitacora(ayer.toISOString(), iso(hoy)), /^ayer /);
  assert.doesNotMatch(horaDeBitacora(hoy.toISOString(), iso(hoy)), /ayer/);
  assert.equal(horaDeBitacora(null, iso(hoy)), "");
});

test("hace cuánto", () => {
  const ahora = Date.parse("2026-12-11T20:00:00Z");
  assert.equal(haceCuanto("2026-12-11T19:35:00Z", ahora), "hace 25 min");
  assert.equal(haceCuanto("2026-12-11T17:00:00Z", ahora), "hace 3 h");
  assert.equal(haceCuanto(null, ahora), "");
});

test("tramos del arco seguidos y sin tramos vacíos", () => {
  assert.deepEqual(tramosDelArco({ confirmadas: 90, no_entregadas: 4, en_ruta: 6 }).map((t) => [t.desde, t.largo]), [[0, 90], [90, 4], [94, 6]]);
  assert.equal(tramosDelArco({ confirmadas: 100 }).length, 1);
});
