import assert from "node:assert/strict";
import test from "node:test";
import { buscarPorNombre, consultaDe, llaveAbierta, normalizarCambio, normalizarServicio } from "./serviciosReclamosRules.js";

test("un reclamo necesita el problema y un abonado o un barrio", () => {
  assert.throws(() => normalizarServicio({ barrio_codigo: "05" }), /problema/);
  assert.throws(() => normalizarServicio({ tipo: "AGUA" }), /barrio/);
  assert.throws(() => normalizarServicio({ tipo: "OTRO", barrio_codigo: "05", detalle: "x" }), /cuenta qué pasa/);
  assert.equal(normalizarServicio({ tipo: "agua", numero_abonado: " 10234 " }).numero_abonado, "10234");
});

test("el mismo abonado con el mismo problema tiene una sola llave; otro problema, otra", () => {
  assert.equal(llaveAbierta({ tipo: "AGUA", numero_abonado: "0010234" }), llaveAbierta({ tipo: "AGUA", numero_abonado: "10234", clave_catastral: "99-01" }));
  assert.notEqual(llaveAbierta({ tipo: "AGUA", numero_abonado: "1" }), llaveAbierta({ tipo: "BASURA", numero_abonado: "1" }));
  assert.equal(llaveAbierta({ tipo: "AGUA", clave_catastral: "99-01-02-03" }), "AGUA|C99-01-02-03");
  assert.equal(llaveAbierta({ tipo: "AGUA" }), null);
});

test("un cambio va a un reclamo o a todo un barrio, y el grupo no se reabre", () => {
  assert.equal(normalizarCambio({ id: "4", estado: "resuelto" }).id, 4);
  const grupo = { tipo: "AGUA", barrio_codigo: "05", hasta_id: 9 };
  assert.deepEqual(normalizarCambio({ grupo, estado: "RESUELTO", nota: " listo " }), { estado: "RESUELTO", nota: "listo", grupo, id: null });
  assert.throws(() => normalizarCambio({ grupo, estado: "PENDIENTE" }));
  assert.throws(() => normalizarCambio({ grupo: { tipo: "AGUA", barrio_codigo: "05" }, estado: "RESUELTO" }));
  assert.throws(() => normalizarCambio({ id: 1, estado: "OTRA" }));
});

test("la búsqueda por nombre no mira acentos ni orden y dice cuántos hay", () => {
  const registros = [{ inquilino: "MARÍA PRUEBA LÓPEZ" }, { nombre: "LOPEZ MARIA" }, { inquilino: "OTRO" }];
  const { total, hallados } = buscarPorNombre(registros, "lopez maría", 1);
  assert.equal(total, 2);
  assert.equal(hallados.length, 1);
  assert.throws(() => buscarPorNombre(registros, "ma"));
});

test("los filtros llegan en el encabezado o en la dirección", () => {
  assert.deepEqual(consultaDe({ headers: { "x-consulta": "estado=RESUELTO&q=mu%C3%B1oz+lopez" }, query: { q: "otra" } }), { estado: "RESUELTO", q: "muñoz lopez" });
  assert.deepEqual(consultaDe({ headers: {}, query: { q: "a" } }), { q: "a" });
});
