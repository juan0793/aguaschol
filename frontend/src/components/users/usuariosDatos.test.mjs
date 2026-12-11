import test from "node:test";
import assert from "node:assert/strict";
import { agruparChats, agruparUsuarios, iniciales, momentoCorto } from "./usuariosDatos.js";

const usuarios = [
  { id: 1, full_name: "Óscar Núñez", email: "oscar@prueba.test", username: "onunez", role: "operator", is_online: false },
  { id: 2, full_name: "Ana Prueba", email: "ana@prueba.test", username: "aprueba", role: "admin", is_online: true },
  { id: 3, full_name: "Berta Prueba", email: "b@prueba.test", username: "bprueba", role: "operator", is_online: true }
];

test("agrupa en línea y sin conexión, por nombre", () => {
  const grupos = agruparUsuarios(usuarios);
  assert.deepEqual(grupos.map((grupo) => [grupo.clave, grupo.filas.map((fila) => fila.id)]), [["linea", [2, 3]], ["fuera", [1]]]);
});

test("busca sin acentos y filtra por perfil; un grupo vacío no sale", () => {
  assert.deepEqual(agruparUsuarios(usuarios, { busqueda: "nunez" }).map((grupo) => grupo.clave), ["fuera"]);
  assert.deepEqual(agruparUsuarios(usuarios, { perfil: "admin" }).flatMap((grupo) => grupo.filas.map((fila) => fila.id)), [2]);
  assert.deepEqual(agruparUsuarios(usuarios, { busqueda: "nadie" }), []);
});

test("iniciales", () => {
  assert.equal(iniciales("Luisa Herrera"), "LH");
  assert.equal(iniciales("Juan de la Cruz"), "JC");
  assert.equal(iniciales("Jr"), "J");
  assert.equal(iniciales(""), "");
});

test("momento corto en la hora de Honduras", () => {
  const ahora = new Date("2026-12-11T18:00:00Z");
  assert.match(momentoCorto("2026-12-11T15:12:00Z", ahora), /^hoy 9:12/);
  assert.match(momentoCorto("2026-12-11T04:00:00Z", ahora), /^ayer 10:00/);
  assert.match(momentoCorto("2026-12-09T15:00:00Z", ahora), /^9 dic/);
  assert.match(momentoCorto("2025-12-09T15:00:00Z", ahora), /2025$/);
  assert.equal(momentoCorto(null, ahora), "");
});

test("los chats que esperan autorización van primero", () => {
  const grupos = agruparChats([{ id: 1, status: "allowed" }, { id: 2, status: "pending" }]);
  assert.deepEqual(grupos.map((grupo) => grupo.clave), ["pending", "allowed"]);
});
