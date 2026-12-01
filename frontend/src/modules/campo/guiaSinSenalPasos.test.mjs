import test from "node:test";
import assert from "node:assert/strict";
import { GUIA_SIN_SENAL_KEY, guiaSinSenalVista, marcarGuiaSinSenalVista, PASOS_GUIA_SIN_SENAL } from "./guiaSinSenalPasos.js";

const memoria = () => {
  const datos = new Map();
  return { getItem: (key) => (datos.has(key) ? datos.get(key) : null), setItem: (key, value) => datos.set(key, String(value)) };
};

test("la guía sale hasta que se marca como vista", () => {
  const storage = memoria();
  assert.equal(guiaSinSenalVista(storage), false);
  assert.equal(marcarGuiaSinSenalVista(storage, new Date("2026-12-01T15:00:00Z")), true);
  assert.equal(guiaSinSenalVista(storage), true);
  assert.equal(storage.getItem(GUIA_SIN_SENAL_KEY), "2026-12-01T15:00:00.000Z");
});

test("sin almacenamiento no insiste en cada apertura", () => {
  const roto = { getItem: () => { throw new Error("bloqueado"); }, setItem: () => { throw new Error("bloqueado"); } };
  assert.equal(guiaSinSenalVista(roto), true);
  assert.equal(marcarGuiaSinSenalVista(roto), false);
  assert.equal(guiaSinSenalVista(null), true);
});

test("cada paso tiene título y texto", () => {
  assert.equal(PASOS_GUIA_SIN_SENAL.length, 4);
  PASOS_GUIA_SIN_SENAL.forEach((paso) => {
    assert.ok(paso.id && paso.titulo && paso.texto.length > 40);
  });
});
