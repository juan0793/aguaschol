import assert from "node:assert/strict";
import test from "node:test";
import { LARGO_DIFUSION, ROLES_DIFUSION, armarRecientes, normalizarDifusion, puedeDifundir, textoCicloNuevo } from "./difusionRules.js";
import { avisoPushDe } from "./pushRules.js";
import { textoCompletado } from "./entregasCompletadoRules.js";
import { normalizeMessage } from "./profileService.js";
import { ROLES_USUARIO } from "../utils/userRoles.js";

test("lo importante llega a todos los perfiles que existen", () => {
  assert.deepEqual([...ROLES_DIFUSION].sort(), [...ROLES_USUARIO].sort());
});

test("solo administración difunde, y no mientras prueba otro perfil", () => {
  assert.equal(puedeDifundir({ role: "admin" }), true);
  for (const user of [{ role: "admin", preview: true }, { role: "operator" }, { role: "gerente" }, null]) assert.equal(puedeDifundir(user), false);
});

test("el mensaje conserva sus renglones y tiene límite", () => {
  assert.equal(normalizarDifusion("  Hola\r\n\r\n\r\n\r\nequipo "), "Hola\n\nequipo");
  assert.throws(() => normalizarDifusion("  "), { status: 400 });
  assert.throws(() => normalizarDifusion("a".repeat(LARGO_DIFUSION + 1)), { status: 400 });
});

test("cuenta quién leyó y quién falta en cada mensaje", () => {
  const [fila, sistema] = armarRecientes([{ id: 2, body: "Hola", autor: "Admin" }, { id: 1, body: "Completado", autor: null }], [
    { difusion_id: 2, nombre: "Ana", read_at: "2026-12-21" }, { difusion_id: 2, nombre: "Luis", read_at: null }
  ]);
  assert.deepEqual([fila.destinatarios, fila.leidos, fila.faltan], [2, 1, ["Luis"]]);
  assert.equal(sistema.autor, "Sistema");
});

test("en el teléfono abre la campana, donde se lee completo", () => {
  const aviso = avisoPushDe({ id: 9, sender_user_id: 1, sender_name: "Admin", recipient_user_id: 4, body: "Reunión a las 7", difusion: true });
  assert.equal(aviso.payload.url, "/#avisos");
  assert.equal(aviso.payload.title, "Admin · Todo el equipo");
  assert.equal(avisoPushDe({ id: 9, sender_name: "Control de entregas", recipient_user_id: 4, body: "Completado", difusion: true }).payload.title, "Control de entregas");
  assert.equal(normalizeMessage({ id: 9, difusion: 1 }).difusion, true);
  assert.equal(normalizeMessage({ id: 9 }).difusion, false);
});

test("el aviso de nuevo ciclo dice qué día empieza", () => {
  assert.match(textoCicloNuevo("2026-12-22", "2026-12-21"), /empieza el martes 22 de diciembre\./);
  assert.match(textoCicloNuevo("2026-12-21", "2026-12-21"), /empezó el lunes 21 de diciembre\./);
});

test("a quien completó se le felicita; a los demás se les cuenta", () => {
  const fila = { nombre: "Ana", barrios: 2, entregadas: 1200, lugar: 1 };
  assert.match(textoCompletado(fila), /^Completado: Ana terminó sus 2 barrios/);
  assert.match(textoCompletado(fila, true), /^¡Felicidades, Ana! Completaste tus 2 barrios de este ciclo.*Quedaste en el primer lugar/);
});
