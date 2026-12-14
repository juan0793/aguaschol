import test from "node:test";
import assert from "node:assert/strict";
import { cambiarVista } from "./historialVistas.js";

const inicio = { sesion: "a", vista: "dashboard", anteriores: [] };
test("volver recorre los módulos sin repetir el destino ni crear un ciclo", () => {
  const mapa = cambiarVista(inicio, "map", "a");
  assert.equal(cambiarVista(mapa, "map", "a"), mapa);
  const consulta = cambiarVista(mapa, "lookup", "a");
  assert.deepEqual(cambiarVista(consulta, "map", "a", true), mapa);
  assert.deepEqual(cambiarVista(mapa, "dashboard", "a"), inicio);
});
test("el acceso directo vuelve al inicio y el historial no cruza sesiones", () => {
  assert.deepEqual(cambiarVista({ ...inicio, vista: "map" }, "dashboard", "a", true), inicio);
  assert.deepEqual(cambiarVista(cambiarVista(inicio, "map", "a"), "midia", "b").anteriores, []);
});
