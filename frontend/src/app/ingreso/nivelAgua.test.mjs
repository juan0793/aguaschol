import assert from "node:assert/strict";
import test from "node:test";
import { avanzarAgua, crearAgua, empujar, nivelDe, superficieEn } from "./nivelAgua.js";

const correr = (agua, segundos) => { for (let t = 0; t < segundos; t += 1 / 60) avanzarAgua(agua, 1 / 60); return agua; };

test("el nivel sube con cada dato y cubre la pantalla al abrir", () => {
  const vacio = nivelDe({}), uno = nivelDe({ usuario: "a" }), dos = nivelDe({ usuario: "a", clave: "b" });
  assert.ok(vacio < uno && uno < dos && dos < nivelDe({ usuario: "a", clave: "b", cargando: true }));
  assert.ok(nivelDe({ abriendo: true }) > 1);
});

test("al abrir, el agua cubre todo antes de que aparezca la app (0.55 s)", () => {
  const agua = crearAgua(nivelDe({ usuario: "a", clave: "b", cargando: true }));
  agua.meta = nivelDe({ abriendo: true });
  correr(agua, 0.55);
  assert.ok(agua.nivel > 1, String(agua.nivel));
});

test("una onda se reparte, no se dispara y se asienta", () => {
  const agua = crearAgua(0.3);
  agua.meta = 0.3;
  empujar(agua, 0.5, 5000);
  correr(agua, 0.5);
  assert.ok(Math.abs(agua.ys[10]) > 0.01);
  assert.ok(agua.ys.every((y) => Math.abs(y) <= 70));
  correr(agua, 12);
  assert.ok(agua.ys.every((y) => Math.abs(y) < 0.5));
  assert.ok(Math.abs(superficieEn(agua, 0.5, 1000, 1000) - 700) < 12);
});
