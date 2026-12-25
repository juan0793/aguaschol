import assert from "node:assert/strict";
import test from "node:test";
import { mapEnOrden, tituloLote } from "./loteImpresion.js";

test("mapEnOrden respeta el orden y el límite de trabajos a la vez", async () => {
  let activos = 0;
  let maximo = 0;
  const avances = [];
  const result = await mapEnOrden([30, 5, 20, 1, 10], 2, async (ms, index) => {
    activos += 1;
    maximo = Math.max(maximo, activos);
    await new Promise((resolve) => setTimeout(resolve, ms));
    activos -= 1;
    return `r${index}`;
  }, ({ done, total }) => avances.push(`${done}/${total}`));
  assert.deepEqual(result, ["r0", "r1", "r2", "r3", "r4"]);
  assert.equal(maximo, 2);
  assert.deepEqual(avances.at(-1), "5/5");
  assert.deepEqual(await mapEnOrden([], 4, async () => 1), []);
});

test("título del lote", () => {
  assert.equal(tituloLote({ total: 3, avisos: true, fichas: true }), "Avisos y fichas técnicas · 3 inmuebles");
  assert.equal(tituloLote({ total: 1, avisos: true, fichas: false }), "Avisos · 1 inmueble");
});
