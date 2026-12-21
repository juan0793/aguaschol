import assert from "node:assert/strict";
import test from "node:test";
import { precargarEtapasFichas } from "./prefetchFichas.js";

const counts = { draft: 1, pending: 12, visit: 1, confirmed: 1, regularization: 2, regularized: 1, discarded: 1 };
const run = (connection, cached = new Set()) => {
  const calls = [];
  const total = precargarEtapasFichas({
    counts,
    state: "",
    query: "",
    barrio: "",
    page: 1,
    hasCached: ({ state }) => cached.has(state),
    request: ({ state }) => { calls.push(state); return Promise.resolve(); },
    connection
  });
  return { total, calls };
};

test("la red normal conserva las siete precargas elegibles", () => {
  const result = run({ saveData: false, effectiveType: "4g" });
  assert.equal(result.total, 7);
  assert.deepEqual(result.calls, ["draft", "pending", "visit", "confirmed", "regularization", "regularized", "discarded"]);
});

test("ahorro de datos evita todas las solicitudes especulativas", () => {
  const baseline = run({ saveData: false, effectiveType: "4g" });
  const after = run({ saveData: true, effectiveType: "4g" });
  assert.deepEqual({ before: baseline.calls.length, after: after.calls.length, reduced: baseline.calls.length - after.calls.length }, { before: 7, after: 0, reduced: 7 });
});

test("2G lento evita precargas y una caché existente sigue evitando duplicados", () => {
  assert.equal(run({ saveData: false, effectiveType: "2g" }).total, 0);
  assert.equal(run({ saveData: false, effectiveType: "slow-2g" }).total, 0);
  assert.equal(run({ saveData: false, effectiveType: "4g" }, new Set(["visit", "draft"])).total, 5);
});

test("sin Network Information API se mantiene el comportamiento actual", () => {
  assert.equal(run(undefined).total, 7);
});
