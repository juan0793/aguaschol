import assert from "node:assert/strict";
import test from "node:test";
import { armarTabla, diasEntre, filtrosEnPalabras, juntarPersonas, actualizarElegidas, llaveDe, numerosDe, ordenarElegidas, pasosDe, promedio, restarResueltos, sumarReclamo, tardo } from "./serviciosDatos.js";

const celda = (barrio_codigo, tipo, total, mas_antiguo = null) => ({ barrio_codigo, barrio_nombre: `Barrio ${barrio_codigo}`, tipo, total, mas_antiguo });

test("la tabla pone primero el barrio con más reclamos y suma por problema", () => {
  const tabla = armarTabla([celda("01", "AGUA", 2, "2026-12-10T12:00:00Z"), celda("02", "AGUA", 1, "2026-12-01T12:00:00Z"), celda("02", "BASURA", 4, "2026-12-05T12:00:00Z")]);
  assert.deepEqual(tabla.filas.map((fila) => [fila.codigo, fila.total]), [["02", 5], ["01", 2]]);
  assert.deepEqual(tabla.totales, { AGUA: 3, BASURA: 4 });
  assert.deepEqual([tabla.total, tabla.maximo, tabla.mas_antiguo], [7, 4, "2026-12-01T12:00:00Z"]);
});

test("con un problema elegido solo salen los barrios que lo tienen, ordenados por él", () => {
  const tabla = armarTabla([celda("01", "AGUA", 2), celda("02", "AGUA", 1), celda("02", "BASURA", 9), celda("03", "BASURA", 1)], "AGUA");
  assert.deepEqual(tabla.filas.map((fila) => fila.codigo), ["01", "02"]);
});

test("los días se cuentan por calendario de Honduras", () => {
  // 5:30 a. m. UTC del 11 todavía es el 10 en Honduras.
  assert.equal(diasEntre("2026-12-11T05:30:00Z", "2026-12-11T07:00:00Z"), 1);
  assert.equal(tardo({ created_at: "2026-12-10T15:00:00Z", resuelto_en: "2026-12-10T22:00:00Z" }), "El mismo día");
  assert.equal(tardo({ created_at: "2026-12-10T15:00:00Z", resuelto_en: "2026-12-14T15:00:00Z" }), "Tardó 4 días");
  assert.equal(promedio(0.4), "menos de 1 día");
  assert.equal(promedio(2.25), "2.3 días");
});

test("una persona con varios problemas sale en una sola ficha", () => {
  const de = (id, numero_abonado, created_at, estado = "PENDIENTE") => ({ id, numero_abonado, created_at, estado, detalle: "" });
  const ver = (items) => juntarPersonas(items).map((suyos) => suyos.map((item) => item.id));
  assert.deepEqual(ver([de(1, "7", "a"), de(2, "8", "a"), de(3, "7", "a"), de(4, "7", "b")]), [[1, 3, 4], [2]]);
  assert.deepEqual(ver([de(1, "7", "a", "RESUELTO"), de(2, "7", "a", "RESUELTO")]), [[1], [2]]);
});

test("con muchos problemas los números de la ficha se resumen", () => {
  assert.equal(numerosDe([{ id: 70 }, { id: 71 }]), "N.º 70, 71");
  assert.equal(numerosDe([1, 2, 3, 4, 5].map((id) => ({ id }))), "N.º 1 y 4 más");
});

test("lo elegido sigue al día y sale por barrio", () => {
  const uno = { id: 1, estado: "PENDIENTE", numero_abonado: "5", barrio_nombre: "Col. B", created_at: "2" };
  const dos = { ...uno, id: 2 };
  const tres = { id: 3, estado: "PENDIENTE", numero_abonado: "9", barrio_nombre: "Col. A", created_at: "1" };
  const elegidas = new Map([[llaveDe(uno), [uno, dos]], [llaveDe(tres), [tres]]]);
  assert.equal(actualizarElegidas(elegidas, (item) => item), elegidas);
  const sin = actualizarElegidas(elegidas, (item) => (item.id === 1 || item.id === 3 ? null : item));
  assert.deepEqual([...sin.values()], [[dos]]);
  assert.deepEqual(ordenarElegidas(elegidas).map(([item]) => item.id), [3, 1]);
});

test("el recorrido termina en Resuelto o queda sin resolver", () => {
  const ver = (item) => pasosDe({ created_at: "a", atendido_en: null, resuelto_en: null, ...item }).map(({ rotulo, cuando }) => [rotulo, cuando]);
  assert.deepEqual(ver({ estado: "PENDIENTE" }), [["Anotado", "a"], ["Sin resolver", null]]);
  assert.deepEqual(ver({ estado: "RESUELTO", atendido_en: "b", resuelto_en: "c" }), [["Anotado", "a"], ["En atención", "b"], ["Resuelto", "c"]]);
});

test("los filtros se leen en palabras", () => {
  assert.equal(filtrosEnPalabras({ estado: "TODOS", fecha: "2026-10", tipo: "AGUA" }, [{ codigo: "AGUA", etiqueta: "No llega el agua" }]), "Todos, resueltos y sin resolver · octubre de 2026 · No llega el agua");
  assert.equal(filtrosEnPalabras({}), "Sin resolver · Todas las fechas");
});

test("las cifras cambian al anotar o resolver, sin esperar al servidor", () => {
  const data = { por_barrio: [{ ...celda("01", "AGUA", 2), abiertos: 2, en_atencion: 1 }], conteos: { PENDIENTE: 1, EN_ATENCION: 1 } };
  const mas = sumarReclamo(sumarReclamo(data, { barrio_codigo: "01", tipo: "AGUA" }), { barrio_codigo: "02", barrio_nombre: "Barrio 02", tipo: "FUGA" });
  assert.deepEqual(mas.por_barrio.map((fila) => fila.total), [3, 1]);
  assert.equal(mas.conteos.PENDIENTE, 3);
  assert.deepEqual(restarResueltos(data, { barrio_codigo: "01", tipo: "AGUA", estado: "EN_ATENCION" }).conteos, { PENDIENTE: 1, EN_ATENCION: 0, RESUELTO: 1 });
  const nada = restarResueltos(data, { barrio_codigo: "01", tipo: "AGUA", hasta_id: 9 });
  assert.deepEqual([nada.por_barrio.length, nada.conteos], [0, { PENDIENTE: 0, EN_ATENCION: 0, RESUELTO: 2 }]);
});
