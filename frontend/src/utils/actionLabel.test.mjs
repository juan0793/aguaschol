import assert from "node:assert/strict";
import test from "node:test";
import { actionLabel } from "./actionLabels.js";

test("los movimientos salen con nombre, nunca con el código interno", () => {
  assert.equal(actionLabel("auth.login"), "Inicio de sesión");
  assert.equal(actionLabel("auth.preview_started"), "Prueba de otro perfil");
  assert.equal(actionLabel("auth.preview_ended"), "Fin de la prueba de perfil");
  assert.equal(actionLabel("inspeccion.finalized"), "Inspección finalizada");
  // Un código que todavía no tiene nombre dice de qué módulo es.
  assert.equal(actionLabel("inmueble.algo_nuevo"), "Movimiento en Fichas");
  assert.equal(actionLabel("desconocido.x"), "Movimiento registrado");
  assert.equal(actionLabel(""), "Movimiento registrado");
});
