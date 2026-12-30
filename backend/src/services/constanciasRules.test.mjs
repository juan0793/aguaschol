import test from "node:test";
import assert from "node:assert/strict";
import { abonadosDeClave, cuentasEnContra, desmentida, filtroConstancias, leerBusqueda, leerClave, nombresDeClave, normalizarConstancia } from "./constanciasRules.js";
import { buscarCuentas } from "./consultaCuentas.js";

const base = { clave: "99-101-19", tipo: "PERMISO", nombre: "  josé   ñuñez ", barrio: "Residencial Ficticia", fecha: "2026-11-30" };
const ahora = new Date("2026-12-01T05:30:00Z"); // en Honduras todavía es 30 de noviembre

test("una constancia queda en mayúsculas, con la clave en su forma única", () => {
  assert.deepEqual(normalizarConstancia({ ...base, clave: "099 101 19" }, ahora),
    { clave: "99-101-19", tipo: "PERMISO", nombre: "JOSÉ ÑUÑEZ", barrio: "RESIDENCIAL FICTICIA", fecha: "2026-11-30" });
  assert.equal(normalizarConstancia({ ...base, fecha: "" }, ahora).fecha, "2026-11-30");
});

test("rechaza lo que falta y las fechas imposibles o futuras", () => {
  for (const mal of [{ clave: "113" }, { clave: "00-00-00" }, { tipo: "OTRO" }, { nombre: " " }, { barrio: "" }, { fecha: "2026-02-31" }, { fecha: "2026-12-01" }, { nombre: "A".repeat(181) }])
    assert.throws(() => normalizarConstancia({ ...base, ...mal }, ahora), { status: 400 }, JSON.stringify(mal));
});

test("un número de abonado nunca se toma por clave", () => {
  assert.equal(leerClave("22351"), "");
  assert.equal(leerClave("051305"), "05-13-05");
  assert.equal(leerClave("id 99-26"), "ID-99-26"); // aldea: sin las letras sería otro predio
  assert.equal(leerClave("ID-99-26-0Z"), "ID-99-26-0Z");
  assert.equal(leerClave("99-101-19-01"), "99-101-19-01");
});

test("avisa si la clave o una unidad del lote tiene servicios o saldo", () => {
  const cuenta = { abonado: "1", clave_catastral: "99-10-19-01", nombre: "Prueba", valor: 0, intereses: 0, total: 0 };
  const revisar = (extra) => cuentasEnContra(buscarCuentas("99-10-19", [{ ...cuenta, ...extra }], [])).length;
  assert.equal(revisar({}), 0); // cuenta sin servicios ni saldo: la constancia es cierta
  assert.equal(revisar({ total: -5 }), 0);
  assert.equal(revisar({ total: 10 }), 1);
  assert.equal(revisar({ agua: "S" }), 1);
  // La lista trae a todos los abonados de la clave, también a los que no la impiden.
  const todos = abonadosDeClave(buscarCuentas("99-10-19", [cuenta, { ...cuenta, abonado: "2", clave_catastral: "99-10-19-02", total: 10 }], []));
  assert.deepEqual(todos.map(({ abonado, impide }) => [abonado, impide]), [["1", false], ["2", true]]);
});

test("la de sí posee agua pide una cuenta con agua activa en la misma clave", () => {
  const cuenta = { abonado: "1", clave_catastral: "99-10-19-01", nombre: "Prueba", valor: 0, intereses: 0, total: 0 };
  const filas = (extra) => buscarCuentas("99-10-19-01", [{ ...cuenta, ...extra }], []);
  assert.equal(normalizarConstancia({ ...base, tipo: "CON_AGUA" }, ahora).tipo, "CON_AGUA");
  assert.equal(desmentida("CON_AGUA", filas({ agua: "S", total: 900 })), false); // deber no quita el servicio
  assert.equal(desmentida("CON_AGUA", filas({ alcantarillado: "S" })), true);
  assert.equal(desmentida("CON_AGUA", []), true);
  assert.equal(desmentida("CON_AGUA", filas({ agua: "S" }), "99-10-19"), true); // el agua es de otra unidad
  assert.equal(desmentida("SIN_AGUA", filas({ agua: "S" })), true);
  assert.equal(desmentida("PERMISO", filas({})), false);
});

test("el nombre sale de la última constancia, luego de la Alcaldía y luego de Aguas", () => {
  const filas = buscarCuentas("99-10-19", [{ abonado: "1", clave_catastral: "99-10-19", nombre: "INQUILINO FICTICIO", valor: 0, intereses: 0, total: 0 }],
    [{ clave_catastral: "99-10-19", nombre: "Dueña Ficticia" }]);
  assert.deepEqual(nombresDeClave(filas), [{ nombre: "DUEÑA FICTICIA", origen: "alcaldia" }, { nombre: "INQUILINO FICTICIO", origen: "aguas" }]);
  assert.deepEqual(nombresDeClave(filas, { nombre: "DUEÑA FICTICIA" }).map(({ origen }) => origen), ["constancia", "aguas"]);
  assert.deepEqual(nombresDeClave([], null), []);
});

test("la búsqueda distingue fecha, abonado, clave y palabras", () => {
  for (const texto of ["25/12/2026", "25-12-2026", "25.12.2026", "25/12/26"]) assert.deepEqual(leerBusqueda(texto), { fecha: "2026-12-25" }, texto);
  assert.deepEqual(leerBusqueda("5/1/2027"), { fecha: "2027-01-05" });
  assert.deepEqual(leerBusqueda("12/2026"), { fecha: "2026-12" });
  assert.deepEqual(leerBusqueda("25-12-26"), { clave: "25-12-26" }); // con guiones y dos cifras es una clave
  assert.deepEqual(leerBusqueda(" 22351 "), { numero: "22351" });
  assert.deepEqual(leerBusqueda("josé  99-1"), { palabras: ["josé", "99-1"] });
});

test("el filtro nunca mete lo escrito en el SQL y une búsqueda y calendario", () => {
  assert.deepEqual(filtroConstancias({}), { donde: "", params: [] });
  assert.deepEqual(filtroConstancias({ q: "100%", fecha: "2026-12" }).params, ["2026-12%", "%100\\%%"]);
  assert.deepEqual(filtroConstancias({ fecha: "2026' OR 1" }), { donde: "", params: [] });
  assert.deepEqual(filtroConstancias({ q: "4096", claves: ["99-01-01"] }).params, ["%-4096-%", ["99-01-01"]]);
  assert.deepEqual(filtroConstancias({ q: "7" }).params, ["%-07-%"]);
});

test("una clave de aldea se busca como clave y no como nombre", () => {
  const municipal = [{ clave_catastral: "ID-99-26", nombre: "ALDEANO FICTICIO" }];
  assert.equal(buscarCuentas("id-99-26", [], municipal)[0].alcaldia[0].nombre, "ALDEANO FICTICIO");
  assert.equal(buscarCuentas("aldeano", [], municipal).length, 1);
});
