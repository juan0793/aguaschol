import assert from "node:assert/strict";
import test from "node:test";
import { crearHilo } from "./hiloPadron.js";

const archivo = (codigo) => new URL(`data:text/javascript,${encodeURIComponent(`import { parentPort } from "node:worker_threads"; parentPort.on("message", ({ id, tarea }) => { ${codigo} });`)}`);

test("cada respuesta vuelve a quien la pidió y una falla no afecta a las demás", async () => {
  const hilo = crearHilo({
    archivo: archivo(`if (tarea.malo) parentPort.postMessage({ id, error: "sin copia" });
      else setTimeout(() => parentPort.postMessage({ id, resultado: new Map([["n", tarea.n]]) }), tarea.n)`),
    ocioMs: 20
  });
  const [lento, malo, rapido] = await Promise.allSettled([hilo({ n: 40 }), hilo({ malo: true }), hilo({ n: 1 })]);
  assert.equal(lento.value.get("n"), 40);
  assert.equal(malo.reason.message, "sin copia");
  assert.equal(rapido.value.get("n"), 1);
  // Tras el rato sin trabajo se cierra y vuelve a abrir con la siguiente tarea.
  await new Promise((resolve) => setTimeout(resolve, 120));
  assert.equal((await hilo({ n: 2 })).get("n"), 2);
});

test("si el hilo se cae, avisa a quien esperaba y la siguiente tarea abre otro", async () => {
  const hilo = crearHilo({ archivo: archivo(`if (tarea.caer) process.exit(1); parentPort.postMessage({ id, resultado: tarea.n });`), ocioMs: 20 });
  await assert.rejects(hilo({ caer: true }));
  assert.equal(await hilo({ n: 7 }), 7);
});
