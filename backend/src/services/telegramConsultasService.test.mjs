import assert from "node:assert/strict";
import test from "node:test";
import { armarConsultas, consultasTelegram, diaHonduras, personaDelMensaje, registrarConsultaTelegram, ultimosDias } from "./telegramConsultasService.js";

test("el día cambia a medianoche de Honduras, no de UTC", () => {
  assert.equal(diaHonduras(new Date("2026-12-12T05:59:00Z")), "2026-12-11");
  assert.equal(diaHonduras(new Date("2026-12-12T06:00:00Z")), "2026-12-12");
  assert.deepEqual(ultimosDias("2026-12-02", 3), ["2026-11-30", "2026-12-01", "2026-12-02"]);
});

test("en un grupo cuenta quien escribe", () => {
  assert.deepEqual(personaDelMensaje({ chat: { id: -100, title: "Campo" }, from: { id: 7, first_name: "Ana", last_name: "Paz" } }), { id: "7", nombre: "Ana Paz" });
  assert.deepEqual(personaDelMensaje({ chat: { id: -100, title: "Campo" } }), { id: "-100", nombre: "Campo" });
});

test("arma la tabla por persona y día, con los autorizados en cero", () => {
  const datos = armarConsultas({
    hoy: "2026-12-11",
    dias: 7,
    chats: [
      { chat_id: "1", display_name: "Pablo", status: "allowed", chat_type: "private" },
      { chat_id: "2", display_name: "Jose", status: "allowed", chat_type: "private" },
      { chat_id: "3", display_name: "Revocado", status: "revoked", chat_type: "private" },
      { chat_id: "-5", display_name: "Grupo", status: "allowed", chat_type: "group" }
    ],
    filas: [
      { dia: "2026-12-10", persona_id: "1", nombre: "Pablo T.", total: 4, ultima_at: "2026-12-10T15:00:00Z" },
      { dia: "2026-12-11", persona_id: "1", nombre: "Pablo T.", total: 3, ultima_at: "2026-12-11T15:00:00Z" },
      { dia: "2026-12-11", persona_id: "9", nombre: "Ya eliminado", total: 1, ultima_at: "2026-12-11T14:00:00Z" },
      { dia: "2026-11-01", persona_id: "1", nombre: "Pablo T.", total: 50, ultima_at: "2026-11-01T15:00:00Z" }
    ]
  });
  assert.deepEqual(datos.personas.map((item) => [item.nombre, item.total, item.hoy]), [["Pablo", 7, 3], ["Ya eliminado", 1, 1], ["Jose", 0, 0]]);
  assert.equal(datos.personas[0].ultima_at, "2026-12-11T15:00:00Z");
  assert.deepEqual(datos.por_dia, [0, 0, 0, 0, 0, 4, 4]);
  assert.equal(datos.total, 8);
});

test("registra y suma las consultas del mismo día", async () => {
  const ahora = new Date("2026-12-11T16:00:00Z");
  const mensaje = { chat: { id: 555 }, from: { id: 555, first_name: "Luis" } };
  await registrarConsultaTelegram(mensaje, ahora);
  await registrarConsultaTelegram(mensaje, ahora);
  const datos = await consultasTelegram({ dias: "14" }, ahora);
  assert.equal(datos.dias.length, 14);
  assert.equal(datos.inicio, "2026-12-11");
  assert.equal(datos.personas.find((item) => item.persona_id === "555").hoy, 2);
});
