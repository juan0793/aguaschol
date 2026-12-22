import assert from "node:assert/strict";
import test from "node:test";
import { createInspectionAutosave } from "./inspectionAutosave.js";

test("combina cambios y serializa los que llegan mientras guarda", async () => {
  const saved = [];
  let releaseFirst;
  const first = new Promise((resolve) => { releaseFirst = resolve; });
  const autosave = createInspectionAutosave(async (patch) => {
    saved.push(patch);
    if (saved.length === 1) await first;
  });

  autosave.enqueue({ seguimiento_detalle: "Visitar de nuevo" });
  const flushing = autosave.flush();
  autosave.enqueue({ seguimiento_fecha_sugerida: "2026-08-20" });
  assert.deepEqual(autosave.getPending(), {
    seguimiento_detalle: "Visitar de nuevo",
    seguimiento_fecha_sugerida: "2026-08-20"
  });
  assert.equal(autosave.flush(), flushing);
  releaseFirst();
  await flushing;

  assert.deepEqual(saved, [
    { seguimiento_detalle: "Visitar de nuevo" },
    { seguimiento_fecha_sugerida: "2026-08-20" }
  ]);
});

test("conserva el cambio pendiente cuando falla el guardado", async () => {
  let attempts = 0;
  const autosave = createInspectionAutosave(async () => {
    attempts += 1;
    if (attempts === 1) throw new Error("sin conexión");
  });

  autosave.enqueue({ seguimiento_detalle: "No borrar" });
  await assert.rejects(autosave.flush(), /sin conexión/);
  await autosave.flush();
  assert.equal(attempts, 2);
});

test("clear descarta lo pendiente para que cerrar no reintente un guardado ya enviado", async () => {
  const saved = [];
  const autosave = createInspectionAutosave(async (patch) => { saved.push(patch); });
  autosave.enqueue({ observaciones: "Medidor dañado" });
  autosave.clear();
  assert.deepEqual(autosave.getPending(), {});
  await autosave.flush();
  assert.deepEqual(saved, []);
});

test("mientras se escribe guarda una vez por pausa y al cerrar guarda el resto", async () => {
  const saved = [];
  let soltar;
  const autosave = createInspectionAutosave((patch) => {
    saved.push(patch.informacion_encontrada);
    return new Promise((resolve) => { soltar = resolve; });
  });
  autosave.enqueue({ informacion_encontrada: "Me" });
  const primera = autosave.guardar();
  autosave.enqueue({ informacion_encontrada: "Med" });
  autosave.enqueue({ informacion_encontrada: "Medidor" });
  soltar();
  await primera;
  assert.deepEqual(saved, ["Me"]);
  assert.deepEqual(autosave.getPending(), { informacion_encontrada: "Medidor" });

  const segunda = autosave.guardar();
  autosave.enqueue({ informacion_encontrada: "Medidor dañado" });
  const cierre = autosave.flush();
  soltar();
  await new Promise((resolve) => setTimeout(resolve));
  soltar();
  await Promise.all([segunda, cierre]);
  assert.deepEqual(saved, ["Me", "Medidor", "Medidor dañado"]);
});
