import test from "node:test";
import assert from "node:assert/strict";
import { armarClandestinos, armarEntregas, armarInspecciones, armarReclamos, diaHn, diasEntre, inicioDelDiaHn } from "./miDiaRules.js";
import { elegirObservado } from "./tecnicoObservado.js";

const HOY = "2026-12-11";

test("los días se cuentan en hora de Honduras", () => {
  assert.equal(diaHn("2026-12-11T05:30:00Z"), "2026-12-10");
  assert.equal(diasEntre("2026-12-11T05:30:00Z", HOY), 1);
  assert.equal(diasEntre("2026-12-11", HOY), 0);
  assert.equal(diasEntre(null, HOY), 0);
  assert.equal(inicioDelDiaHn(HOY).toISOString(), "2026-12-11T06:00:00.000Z");
});

test("reclamos: cuenta lo mío, lo del equipo y lo que más espera", () => {
  const dia = armarReclamos({
    filas: [{ id: 4, abonado_nombre: "Prueba", created_at: "2026-12-03T15:00:00Z" }, { id: 9, created_at: "2026-12-10T15:00:00Z" }],
    mios: { pendientes: "2", respondidos: "6" }, equipo: 7
  }, HOY);
  assert.equal(dia.pendientes, 2);
  assert.equal(dia.respondidos_ciclo, 6);
  assert.equal(dia.equipo, 7);
  assert.equal(dia.mas_antiguo_dias, 8);
  assert.deepEqual(armarReclamos({}, HOY), { pendientes: 0, respondidos_ciclo: 0, equipo: 0, mas_antiguo_dias: null, items: [] });
});

test("inspecciones: las finalizadas no cuentan y el seguimiento cumplido va primero", () => {
  const dia = armarInspecciones([
    { id: 1, estado: "ASIGNADA", fecha_asignacion: "2026-11-20T15:00:00Z" },
    { id: 2, estado: "SEGUIMIENTO", fecha_asignacion: "2026-12-08T15:00:00Z", seguimiento_fecha_sugerida: "2026-12-10" },
    { id: 3, estado: "SEGUIMIENTO", fecha_asignacion: "2026-12-01T15:00:00Z", seguimiento_fecha_sugerida: "2026-12-20" },
    { id: 4, estado: "FINALIZADA", fecha_asignacion: "2026-10-01T15:00:00Z" }
  ], HOY);
  assert.equal(dia.pendientes, 3);
  assert.equal(dia.seguimiento, 2);
  assert.deepEqual(dia.items.map((item) => item.id), [2, 1, 3]);
});

test("entregas: lote atrasado primero, y el plan de hoy sin los barrios que ya tienen lote", () => {
  const dia = armarEntregas({
    lotes: [
      { id: 10, estado: "ABIERTO", fecha: HOY, barrio_codigo: "14", barrio_nombre: "Centro", total_asignadas: 96 },
      { id: 8, estado: "ABIERTO", fecha: "2026-12-09", barrio_codigo: "7", barrio_nombre: "Norte", total_asignadas: 40 },
      { id: 9, estado: "CERRADO", fecha: HOY, barrio_codigo: "20", total_asignadas: 10 }
    ],
    plan: [{ fecha: HOY, barrio_codigo: "14" }, { fecha: HOY, barrio_codigo: "20" }, { fecha: HOY, barrio_codigo: "31" }, { fecha: "2026-12-12", barrio_codigo: "99" }],
    barrios: [{ codigo: "31", nombre: "Sur", responsable_id: 5 }, { codigo: "14", nombre: "Centro", responsable_id: 6 }],
    responsableId: 5
  }, { hoy: HOY, manana: "2026-12-12" });
  assert.deepEqual(dia.items.map((item) => [item.id, item.dias]), [[8, 2], [10, 0]]);
  assert.equal(dia.documentos, 136);
  assert.deepEqual(dia.plan_hoy, [{ codigo: "31", nombre: "Sur" }]);
  assert.deepEqual(dia.plan_manana, { fecha: "2026-12-12", barrios: [{ codigo: "99", nombre: "Barrio 99" }] });
  assert.equal(dia.barrios_reparto, 1);
});

test("clandestinos: lo pendiente por barrio, del que más tiene al que menos", () => {
  const dia = armarClandestinos([
    { estado: "pendiente", barrio_colonia: "A", total: 3 }, { estado: "pendiente", barrio_colonia: "B", total: 9 },
    { estado: "enviado", barrio_colonia: "A", total: 5 }, { estado: "pendiente", barrio_colonia: "", total: 1 }
  ]);
  assert.equal(dia.pendientes, 13);
  assert.equal(dia.total, 18);
  assert.deepEqual(dia.items[0], { barrio: "B", total: 9 });
  assert.equal(dia.barrios_pendientes, 3);
});

test("vista previa: el técnico pedido o, si no, el del perfil con más reclamos esperando", () => {
  const lista = [{ id: 1, role: "operator", esperan: 0 }, { id: 2, role: "operator", esperan: 4 }, { id: 3, role: "validadora_campo", esperan: 9 }];
  assert.equal(elegirObservado(lista, 1, "operator").id, 1);
  assert.equal(elegirObservado(lista, 0, "operator").id, 2);
  assert.equal(elegirObservado(lista, "77", "validadora_campo").id, 3);
  assert.equal(elegirObservado([], 0, "operator"), null);
});
