import test from "node:test";
import assert from "node:assert/strict";
import { armarCompletados, armarPrimeros, armarTiempos, armarTiemposEquipo, marcarParciales, textoCompletado } from "./entregasCompletadoRules.js";
import { corregirCargas, normalizarTotal } from "./entregasTotalesRules.js";

const barrio = (codigo, responsable_id, estado = "entregado") => ({ codigo, responsable_id, responsable_nombre: `Técnico ${responsable_id}`, estado, entregadas: 90 });
const cierre = (barrio_codigo, facturas, closed_at) => ({ barrio_codigo, facturas, closed_at });
const carga = (documentos, ultimo = documentos) => ({ documentos, ultimo });
const armar = (datos) => armarCompletados({ ...datos, barrios: marcarParciales(datos.barrios, datos) });

test("ordena por hora del último barrio y deja fuera a quien le falta algo", () => {
  const lista = armar({
    barrios: [barrio("1", 1), barrio("2", 1), barrio("3", 2), barrio("4", 3), barrio("5", 3, "en_curso"), barrio("6", 4), barrio("7", 4, "pendiente")],
    cierres: [cierre("1", 100, "2026-12-10T20:00:00Z"), cierre("2", 100, "2026-12-16T20:00:00Z"), cierre("3", 100, "2026-12-15T20:00:00Z"), cierre("4", 100, "2026-12-01T20:00:00Z"), cierre("6", 100, "2026-12-01T20:00:00Z")]
  });
  assert.deepEqual(lista.map((fila) => [fila.responsable_id, fila.lugar]), [[2, 1], [1, 2]]);
  assert.equal(lista[1].entregadas, 180);
});

test("un barrio de varias jornadas no se completa con el primer lote", () => {
  const cargaFacturas = new Map([["1", carga(300)]]);
  const primera = [cierre("1", 150, "2026-12-10T20:00:00Z")];
  assert.deepEqual(marcarParciales([barrio("1", 1)], { cierres: primera, cargaFacturas })[0].parcial, { facturas: 150, esperadas: 300 });
  assert.equal(armar({ barrios: [barrio("1", 1)], cierres: primera, cargaFacturas }).length, 0);
  // Llegan en otro orden y un lote extra posterior no mueve la hora en que terminó.
  const cierres = [cierre("1", 10, "2026-12-18T20:00:00Z"), cierre("1", 145, "2026-12-11T20:00:00Z"), ...primera];
  assert.equal(armar({ barrios: [barrio("1", 1)], cierres, cargaFacturas })[0].completado_en, "2026-12-11T20:00:00.000Z");
});

test("una nota de cobro sola no completa un barrio que lleva facturas", () => {
  assert.equal(armar({ barrios: [barrio("1", 1)], cierres: [cierre("1", 0, "2026-12-10T20:00:00Z")], cargaFacturas: new Map([["1", carga(100)]]) }).length, 0);
});

test("respeta la hora ya registrada aunque se corrija un lote", () => {
  const lista = armar({
    barrios: [barrio("1", 1), barrio("2", 2)],
    cierres: [cierre("1", 100, "2026-12-18T20:00:00Z"), cierre("2", 100, "2026-12-16T20:00:00Z")],
    registrados: [{ responsable_id: 1, completado_en: new Date("2026-12-15T20:00:00Z") }]
  });
  assert.deepEqual(lista.map((fila) => fila.responsable_id), [1, 2]);
});

test("Mi día recibe tres y el lugar propio, sin identificadores", () => {
  const completados = [1, 2, 3, 4].map((id) => ({ responsable_id: id, nombre: `T${id}`, barrios: 2, entregadas: 1, lugar: id, completado_en: "2026-12-16T20:00:00Z" }));
  const { primeros, propio } = armarPrimeros({ completados }, 4);
  assert.equal(primeros.length, 3);
  assert.equal(propio.lugar, 4);
  assert.equal("responsable_id" in primeros[0], false);
  assert.deepEqual(armarPrimeros({}, null), { primeros: [], propio: null });
});

test("si terminaron menos de tres, siguen los más adelantados", () => {
  const completados = [{ responsable_id: 1, nombre: "Técnico 1", barrios: 1, entregadas: 90, lugar: 1, completado_en: "2026-12-16T20:00:00Z" }];
  const barrios = [
    barrio("1", 1), barrio("2", 2), barrio("3", 2, "pendiente"), barrio("4", 3), barrio("5", 3), barrio("6", 3, "pendiente"),
    barrio("7", 4), barrio("8", 4, "pendiente"), barrio("9", 4, "pendiente"), barrio("10", 5, "pendiente"), barrio("11", null),
    { ...barrio("12", 6), parcial: { facturas: 10, esperadas: 90 } }
  ];
  const { primeros, propio } = armarPrimeros({ completados, barrios }, 3);
  assert.deepEqual(primeros.map((fila) => [fila.nombre, fila.lugar, fila.terminados, fila.barrios, Boolean(fila.completado_en)]), [["Técnico 1", 1, 1, 1, true], ["Técnico 3", 2, 2, 3, false], ["Técnico 2", 3, 1, 2, false]]);
  assert.equal(primeros[1].propio, true);
  assert.equal(propio, null);
});

test("texto del aviso", () => {
  assert.equal(textoCompletado({ nombre: "Ana", barrios: 7, entregadas: 1450, lugar: 1 }), "Completado: Ana terminó sus 7 barrios de este ciclo, con 1,450 documentos entregados. Quedó en el primer lugar del equipo.");
});

test("tiempos por barrio: partes del tiempo y de los documentos, sin sumar dos veces lo simultáneo", () => {
  const lote = (barrio_codigo, abre, cierra, asignadas, entregadas = asignadas, responsable_id = 1) => ({ barrio_codigo, responsable_id, fecha: abre.slice(0, 10), created_at: `${abre}:00Z`, closed_at: `${cierra}:00Z`, asignadas, entregadas });
  const barrios = ["1", "2", "3", "4"].map((codigo) => ({ ...barrio(codigo, 1), nombre: `Barrio ${codigo}` }));
  const cierres = [lote("1", "2026-12-10T14:00", "2026-12-10T17:00", 300, 280), lote("2", "2026-12-10T16:00", "2026-12-10T17:00", 100), lote("4", "2026-12-10T16:00", "2026-12-10T17:00", 50, 50, 2)];
  const tiempos = armarTiempos({ barrios, cierres }, 1);
  assert.equal(tiempos.minutos, 180);
  assert.equal(tiempos.efectividad, 95);
  assert.deepEqual(tiempos.barrios.map((fila) => [fila.nombre, fila.minutos, fila.parte_tiempo, fila.parte_documentos]), [["Barrio 1", 180, 75, 74], ["Barrio 2", 60, 25, 26]]);
  // Cerrado al día siguiente o demasiado rápido: no hay tiempo que mostrar.
  const dudosos = armarTiempos({ barrios, cierres: [...cierres, lote("3", "2026-12-11T20:00", "2026-12-12T15:00", 90), lote("3", "2026-12-12T15:00", "2026-12-12T15:03", 90)] }, 1);
  assert.equal(dudosos.minutos, null);
  assert.deepEqual([dudosos.barrios[2].minutos, dudosos.barrios[2].parte_tiempo, dudosos.barrios[2].jornadas], [null, null, 2]);
  assert.equal(armarTiempos({ barrios, cierres }, 9), null);
  const equipo = armarTiemposEquipo({ barrios: [...barrios, barrio("7", 3, "pendiente")], cierres });
  assert.deepEqual(equipo.map((fila) => [fila.responsable_id, fila.barrios, fila.lugar, fila.tiempos.minutos]), [[1, 4, null, 180]]);
});

test("el total corregido de un barrio quita el faltante que inventaban las facturas repetidas", () => {
  // El ciclo pasado se anotaron 300 con repetidas y 20 notas de cobro; el barrio lleva 150.
  const { carga: conNotas, cargaFacturas } = corregirCargas({
    carga: new Map([["1", { documentos: 320, ultimo: 320, ciclos: 2, jornadas: 2, fuente: "historial" }], ["2", carga(90)]]),
    cargaFacturas: new Map([["1", carga(300)], ["2", carga(90)]]),
    totales: new Map([["1", { facturas: 150 }], ["3", { facturas: 40 }]])
  });
  assert.equal(conNotas.get("1").documentos, 170);
  assert.equal(conNotas.get("1").fuente, "corregido");
  assert.equal(conNotas.get("3").documentos, 40);
  assert.equal(conNotas.get("2").documentos, 90);
  const cierres = [cierre("1", 150, "2026-12-10T20:00:00Z")];
  assert.equal(marcarParciales([barrio("1", 1)], { cierres, cargaFacturas })[0].parcial, null);
  assert.equal(armar({ barrios: [barrio("1", 1)], cierres, cargaFacturas }).length, 1);
});

test("el total se escribe en número entero, con o sin separador de miles", () => {
  assert.deepEqual(normalizarTotal({ facturas: "1,250", nota: "  venían   repetidas " }), { facturas: 1250, nota: "venían repetidas" });
  for (const facturas of ["", "0", "-4", "12.5", "abc", null, "99999"]) assert.throws(() => normalizarTotal({ facturas }));
});
