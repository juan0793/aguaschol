import assert from "node:assert/strict";
import test from "node:test";
import { cuando, cuandoCorto, destinoDe, iniciales, nombreCorto, partirAviso, pendientesDe, personasDe, resumenAviso, sinQuitadas } from "./campanaDatos.js";

const ahora = new Date("2026-12-30T16:00:00Z"); // 10:00 a. m. en Honduras

test("el nombre de quien escribe no se repite", () => {
  assert.deepEqual(partirAviso({ sender_name: "Ana Paz", body: "Ana Paz respondió el reclamo #4" }), { quien: "Ana Paz", texto: "respondió el reclamo #4", seguido: true });
  assert.deepEqual(partirAviso({ sender_name: "Ana", body: "Anabel llamó" }), { quien: "Ana", texto: "Anabel llamó", seguido: false });
  assert.equal(partirAviso({ body: "Hola" }).quien, "Sistema");
});

test("cada aviso dice a dónde lleva", () => {
  assert.equal(destinoDe({ entrega_reclamo_id: 43, sender_user_id: 2 }).accion, "Ver reclamo #43");
  assert.equal(destinoDe({ entrega_lote_id: 9 }).tipo, "lote");
  assert.deepEqual([destinoDe({ inspeccion_id: 8, sender_user_id: 2 }).tipo, destinoDe({ inspeccion_id: 8 }).id], ["inspeccion", 8]);
  // Sin pantalla propia no promete ninguna.
  assert.deepEqual(destinoDe({ sender_user_id: 2 }), { tipo: "mensaje", accion: "" });
  assert.equal(destinoDe({ difusion: true, sender_user_id: 2 }).tipo, "difusion");
  assert.equal(destinoDe({}).tipo, "sistema");
});

test("el día se cuenta con la hora de Honduras", () => {
  assert.equal(cuandoCorto("2026-12-30T15:35:00Z", ahora), "25 min");
  assert.match(cuandoCorto("2026-12-30T06:30:00Z", ahora), /^12:30/);
  assert.equal(cuandoCorto("2026-12-30T05:30:00Z", ahora), "Ayer");
  assert.equal(cuandoCorto("2026-12-28T18:00:00Z", ahora), "28 dic");
  // Recién pasada la medianoche, lo de hace diez minutos sigue siendo "10 min".
  assert.equal(cuandoCorto("2026-12-30T05:55:00Z", new Date("2026-12-30T06:05:00Z")), "10 min");
  assert.equal(cuandoCorto(null, ahora).length > 0, true);
  assert.equal(cuandoCorto("nada", ahora), "");
});

test("la fila dice qué pasó y dónde", () => {
  assert.deepEqual(resumenAviso({ titulo: "Lote cerrado", detalle: "Col. Uno · Ana", body: "largo" }), { titulo: "Lote cerrado", detalle: "Col. Uno · Ana" });
  const chat = { sender_user_id: 3, sender_name: "Ana Paz", body: "Nuevo mensaje en #Administración de Ana Paz: ya voy: 5 min" };
  assert.deepEqual(resumenAviso(chat), { titulo: "Ana Paz en #Administración", detalle: "ya voy: 5 min" });
  assert.deepEqual([destinoDe(chat).tipo, destinoDe(chat).id], ["chat", "administracion"]);
  assert.deepEqual(resumenAviso({ sender_name: "Ana", body: "Llego a las 8" }), { titulo: "Ana", detalle: "Llego a las 8" });
});

test("lo quitado del equipo no vuelve", () => {
  const lista = [{ id: 9 }, { id: 8 }, { id: 7 }, { id: 6 }];
  assert.deepEqual(sinQuitadas(lista, { hasta: 7, ids: [9] }), [{ id: 8 }]);
  assert.equal(sinQuitadas(lista).length, 4);
});

test("lo reciente en minutos y lo demás con su hora", () => {
  assert.equal(cuando("2026-12-30T15:59:40Z", ahora), "Ahora");
  assert.equal(cuando("2026-12-30T15:35:00Z", ahora), "Hace 25 min");
  assert.match(cuando("2026-12-30T03:05:00Z", ahora), /^9:05/);
});

test("personas, nombres e iniciales", () => {
  const personas = personasDe([{ actor_id: 1, actor_name: "Ana" }, { actor_id: 2, actor_name: "Beto" }, { actor_id: 2, actor_name: "Beto" }]);
  assert.deepEqual(personas.map(({ nombre, total }) => [nombre, total]), [["Beto", 2], ["Ana", 1]]);
  assert.equal(iniciales("ana paz ruiz"), "AP");
  assert.equal(nombreCorto("Ana Paz Ruiz"), "Ana P.");
});

test("por revisar solo trae lo que tiene algo", () => {
  assert.deepEqual(pendientesDe({}), []);
  const filas = pendientesDe({ cobranza: { comparado: true, nuevos: 7, revisar: 90, inconsistencias: 3, visto: true }, revision: { total: 5, visto: false } });
  assert.deepEqual(filas.map(({ id, total, nuevo }) => [id, total, nuevo]), [["padron", 5, true], ["nuevos", 7, false], ["inconsistencias", 3, false]]);
});
