import test from "node:test";
import assert from "node:assert/strict";
import { ACCIONES_EXCLUIDAS, categoriaDe, crearTablero, esFinal, listTeamActivity, mapActividad } from "./teamActivityService.js";

test("cerrar un trabajo es final; el resto solo llega a la campana", () => {
  assert.equal(esFinal("banco_clandestinos.sent_to_ficha"), true);
  assert.equal(esFinal("banco_clandestinos.discarded"), true);
  assert.equal(esFinal("inspeccion.finalized"), true);
  assert.equal(esFinal("DOCUMENTO_REENTREGADO"), true);
  assert.equal(esFinal("inmueble.state_changed", { next: "regularized" }), true);
  assert.equal(esFinal("inmueble.state_changed", { next: "visit" }), false);
  assert.equal(esFinal("inmueble.updated"), false);
});

test("cada acción cae en su área del sistema", () => {
  assert.equal(categoriaDe("banco_clandestinos.sent_to_ficha", "inmueble"), "fichas");
  assert.equal(categoriaDe("inspeccion.gps_registered", "inspeccion"), "inspecciones");
  assert.equal(categoriaDe("DOCUMENTO_REENTREGADO", "entrega"), "entregas");
  assert.equal(categoriaDe("map_point.created", "map_point"), "campo");
  assert.equal(categoriaDe("padron.updated", "padron"), "padron");
  assert.equal(categoriaDe("report.generated", "report"), "otros");
});

test("sesiones y chat no cuentan como actividad", () => {
  for (const action of ["auth.login", "auth.logout", "profile.message_sent"]) assert.ok(ACCIONES_EXCLUIDAS.includes(action));
});

test("el evento lleva a la ficha o al lote de entregas", () => {
  const ficha = mapActividad({ id: 9, actor_user_id: 5, actor_name: "Sindy", action: "banco_clandestinos.sent_to_ficha", entity_type: "inmueble", entity_id: "1823", summary: "Banco → ficha 14-08-02-07", details_json: '{"candidato_id":7}', created_at: "2026-09-30T15:00:00Z" });
  assert.deepEqual([ficha.final, ficha.categoria, ficha.enlace], [true, "fichas", { view: "records", fichaId: 1823 }]);
  const lote = mapActividad({ id: 10, actor_user_id: 5, action: "LOTE_CERRADO", entity_type: "entrega", entity_id: "12", summary: "Lote #12 cerrado", created_at: "2026-09-30T15:00:00Z" });
  assert.deepEqual(lote.enlace, { view: "entregas", loteId: 12 });
});

test("cada trabajo del equipo abre su pantalla", () => {
  const enlace = (action, entity_type, entity_id = "7") => mapActividad({ id: 1, action, entity_type, entity_id, created_at: "2026-12-20T15:00:00Z" }).enlace;
  assert.deepEqual(enlace("inspeccion.finalized", "inspeccion"), { view: "inspecciones", inspeccionId: 7 });
  assert.deepEqual(enlace("entrega_reclamo_respondido", "entrega"), { view: "reclamos", reclamoId: 7 });
  assert.deepEqual(enlace("PLAN_BARRIOS", "entrega"), { view: "entregas", seccion: "resumen" });
  assert.deepEqual(enlace("EXCLUSIONES_AGREGADAS", "entrega"), { view: "entregas", seccion: "exclusiones" });
  assert.deepEqual(enlace("entrega_reparto_barrio", "entrega"), { view: "entregas", seccion: "reparto" });
  assert.deepEqual(enlace("LOTE_ELIMINADO", "entrega"), { view: "entregas", seccion: "historial" });
  assert.deepEqual(enlace("map_point.created", "map_point"), { view: "map", puntoId: 7, jornada: "2026-12-20" });
  assert.deepEqual(enlace("map_point.deleted", "map_point"), { view: "map" });
  const documento = mapActividad({ id: 1, action: "DOCUMENTO_REENTREGADO", entity_type: "entrega", entity_id: "7", details_json: { no_entregada_id: 7, lote_id: 3 } }).enlace;
  assert.deepEqual(documento, { view: "entregas", documentoId: 7 });
  assert.deepEqual(enlace("technical_report.created", "technical_report"), { view: "records" });
  assert.equal(enlace("report.generated", "report"), null);
});

test("solo administración consulta la actividad", async () => {
  await assert.rejects(() => listTeamActivity({}, { id: 2, role: "operator" }), (error) => error.status === 403);
  const vacio = await listTeamActivity({}, { id: 1, role: "admin" });
  assert.deepEqual(vacio.items, []);
});

test("el tablero suma por persona, día y área en la hora de quien mira", () => {
  const filas = [
    { actor_user_id: 5, action: "inspeccion.finalized", entity_type: "inspeccion", created_at: "2026-12-24T03:30:00Z" },
    { actor_user_id: 5, action: "inspeccion.created", entity_type: "inspeccion", created_at: "2026-12-23T15:00:00Z" },
    { actor_user_id: 5, action: "inmueble.state_changed", entity_type: "inmueble", details_json: '{"next":"regularized"}', created_at: "2026-12-24T15:00:00Z" },
    { actor_user_id: 8, action: "map_point.created", entity_type: "map_point", created_at: "2026-12-24T16:00:00Z" }
  ];
  const porDia = crearTablero({ por: "dia", tz: 360 });
  filas.forEach(porDia.sumar);
  // Las 3:30 UTC del 24 son las 9:30 p. m. del 23 en Honduras.
  assert.deepEqual(porDia.salida(), { por: "dia", celdas: [
    { id: 5, t: "2026-12-23", area: "inspecciones", n: 2, cerrados: 1 },
    { id: 5, t: "2026-12-24", area: "fichas", n: 1, cerrados: 1 },
    { id: 8, t: "2026-12-24", area: "campo", n: 1, cerrados: 0 }
  ] });
  const porHora = crearTablero({ por: "hora", tz: 360 });
  porHora.sumar(filas[2]);
  assert.equal(porHora.salida().celdas[0].t, "9");
});
