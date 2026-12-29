import assert from "node:assert/strict";
import test from "node:test";
import { errorClave, reglasClave } from "./nuevaClave.js";

const form = (actual, nueva, repetida) => ({ current_password: actual, new_password: nueva, confirm_password: repetida });
const cumplidas = (...datos) => reglasClave(form(...datos)).filter((regla) => regla.cumple).map((regla) => regla.id);

test("cada regla se cumple por separado y ninguna con el campo vacío", () => {
  assert.deepEqual(cumplidas("temporal1", "", ""), []);
  assert.deepEqual(cumplidas("temporal1", "corta", ""), ["distinta"]);
  assert.deepEqual(cumplidas("temporal1", "temporal1", "temporal1"), ["largo", "iguales"]);
  assert.deepEqual(cumplidas("temporal1", "rio-choluteca", "rio-choluteca"), ["largo", "distinta", "iguales"]);
});

test("los espacios de los extremos no cuentan, como en el servidor", () => {
  assert.deepEqual(cumplidas("temporal1", "corta   ", "corta"), ["distinta", "iguales"]);
});

test("el error dice lo primero que falta", () => {
  assert.match(errorClave(form("", "rio-choluteca", "rio-choluteca"), true), /temporal/);
  assert.match(errorClave(form("temporal1", "corta", "corta")), /8 caracteres/);
  assert.match(errorClave(form("temporal1", "temporal1", "temporal1"), true), /distinta de la temporal/);
  assert.match(errorClave(form("temporal1", "rio-choluteca", "rio")), /no son iguales/);
  assert.equal(errorClave(form("temporal1", "rio-choluteca", "rio-choluteca")), "");
});
