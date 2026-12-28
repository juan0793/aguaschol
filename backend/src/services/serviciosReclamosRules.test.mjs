import assert from "node:assert/strict";
import test from "node:test";
import { buscarPorNombre, consultaDe, llaveAbierta, normalizarCambio, normalizarServicio, porDia, limiteAtrasados, textoAlerta, tocaAlerta } from "./serviciosReclamosRules.js";

test("un reclamo necesita el problema y un abonado o un barrio", () => {
  assert.throws(() => normalizarServicio({ barrio_codigo: "05" }), /problema/);
  assert.throws(() => normalizarServicio({ tipo: "AGUA" }), /barrio/);
  assert.throws(() => normalizarServicio({ tipo: "OTRO", barrio_codigo: "05", detalle: "x" }), /cuenta qué pasa/);
  assert.equal(normalizarServicio({ tipo: "agua", numero_abonado: " 10234 " }).numero_abonado, "10234");
});

test("una llamada puede traer varios problemas, sin repetirlos", () => {
  assert.deepEqual(normalizarServicio({ tipos: ["agua", "BASURA", "AGUA"], barrio_codigo: "05" }).tipos, ["AGUA", "BASURA"]);
  assert.deepEqual(normalizarServicio({ tipo: "AGUA", barrio_codigo: "05" }).tipos, ["AGUA"]);
  assert.throws(() => normalizarServicio({ tipos: [], barrio_codigo: "05" }), /problema/);
  assert.throws(() => normalizarServicio({ tipos: ["AGUA", "LUZ"], barrio_codigo: "05" }), /problema/);
  assert.throws(() => normalizarServicio({ tipos: ["AGUA", "OTRO"], barrio_codigo: "05" }), /cuenta qué pasa/);
});

test("los días del calendario salen como fecha", () => {
  assert.deepEqual(porDia([{ dia: Date.UTC(2026, 11, 22) / 86400000, total: "3" }]), { "2026-12-22": 3 });
});

test("el mismo abonado con el mismo problema tiene una sola llave; otro problema, otra", () => {
  assert.equal(llaveAbierta({ tipo: "AGUA", numero_abonado: "0010234" }), llaveAbierta({ tipo: "AGUA", numero_abonado: "10234", clave_catastral: "99-01" }));
  assert.notEqual(llaveAbierta({ tipo: "AGUA", numero_abonado: "1" }), llaveAbierta({ tipo: "BASURA", numero_abonado: "1" }));
  assert.equal(llaveAbierta({ tipo: "AGUA", clave_catastral: "99-01-02-03" }), "AGUA|C99-01-02-03");
  assert.equal(llaveAbierta({ tipo: "AGUA" }), null);
});

test("un cambio va a un reclamo o a todo un barrio, y el grupo no se reabre", () => {
  assert.equal(normalizarCambio({ id: "4", estado: "resuelto" }).ids[0], 4);
  const grupo = { tipo: "AGUA", barrio_codigo: "05", hasta_id: 9 };
  assert.deepEqual(normalizarCambio({ grupo, estado: "RESUELTO", nota: " listo " }), { estado: "RESUELTO", nota: "listo", grupo, ids: [], deshacer: false });
  assert.throws(() => normalizarCambio({ grupo, estado: "PENDIENTE" }));
  assert.throws(() => normalizarCambio({ grupo: { tipo: "AGUA", barrio_codigo: "05" }, estado: "RESUELTO" }));
  assert.throws(() => normalizarCambio({ id: 1, estado: "OTRA" }));
  assert.deepEqual(normalizarCambio({ ids: [3, "3", 5], estado: "PENDIENTE", deshacer: true }), { estado: "PENDIENTE", nota: "", grupo: null, ids: [3, 5], deshacer: true });
  assert.throws(() => normalizarCambio({ ids: [], estado: "RESUELTO" }));
  assert.throws(() => normalizarCambio({ ids: [1, "x"], estado: "RESUELTO" }));
});

test("la solución queda escrita al inicio de la nota y «No procedía» pide el motivo", () => {
  const cerrar = (solucion, nota) => normalizarCambio({ id: 1, estado: "RESUELTO", solucion, nota }).nota;
  assert.equal(cerrar("VOLVIO"), "Volvió el servicio.");
  assert.equal(cerrar("REPARADO", " Cambiaron la válvula "), "Se reparó. Cambiaron la válvula");
  assert.throws(() => cerrar("NO_PROCEDIA", "no"), /por qué/);
  assert.throws(() => cerrar("OTRA"), /cómo se solucionó/);
  assert.equal(normalizarCambio({ id: 1, estado: "RESUELTO", nota: "libre" }).nota, "libre"); // pestaña con la versión anterior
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

test("un reclamo está atrasado desde el octavo día de Honduras", () => {
  const ahora = new Date("2026-12-22T15:00:00Z");
  assert.equal(limiteAtrasados(ahora).toISOString(), "2026-12-15T06:00:00.000Z");
  assert.equal(limiteAtrasados(new Date("2026-12-23T05:59:00Z")).toISOString(), "2026-12-15T06:00:00.000Z"); // aún es 22 en Honduras
});

test("la alerta sale en horas de oficina y nunca en domingo", () => {
  assert.equal(tocaAlerta({ fecha: "2026-12-22", hora: "08:00" }), true);
  assert.equal(tocaAlerta({ fecha: "2026-12-22", hora: "07:59" }), false);
  assert.equal(tocaAlerta({ fecha: "2026-12-22", hora: "17:00" }), false);
  assert.equal(tocaAlerta({ fecha: "2026-12-20", hora: "09:00" }), false);
});

test("el texto de la alerta dice cuántos son y cuál es el más antiguo", () => {
  const ahora = new Date("2026-12-22T15:00:00Z");
  const antiguo = { tipo: "AGUA", barrio_nombre: "Col. Ficticia", created_at: "2026-12-01T15:00:00Z" };
  assert.equal(textoAlerta({ total: 12, barrios: 4, antiguo }, ahora), "12 reclamos llevan más de 7 días sin resolver en 4 barrios. El más antiguo: No llega el agua, Col. Ficticia, 21 días.");
  assert.equal(textoAlerta({ total: 1, barrios: 1, antiguo }, ahora), "1 reclamo lleva más de 7 días sin resolver. Es: No llega el agua, Col. Ficticia, 21 días.");
});
