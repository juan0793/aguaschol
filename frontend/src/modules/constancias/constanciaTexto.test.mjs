import test from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import { TIPOS, claveCompleta, desmentida, esAbonado, fechaEnLetras, ordenarAbonados, parrafosDe } from "./constanciaTexto.js";
import { crearConstanciaPdf } from "./constanciaPdf.js";

const datos = { clave: "99-101-19", nombre: "Juan Ficticio", barrio: "Residencial Ficticia", tipo: "PERMISO", fecha: "2026-11-30" };
const plano = (extra) => parrafosDe({ ...datos, ...extra }).map((parrafo) => parrafo.map(({ t }) => t).join(" "));

test("la hoja dice lo mismo que la de Word", () => {
  assert.deepEqual(plano(), [
    "POR ESTE MEDIO SE HACE CONSTAR QUE LA CLAVE CATASTRAL 99-101-19 A NOMBRE DE JUAN FICTICIO DE RESIDENCIAL FICTICIA ACTUALMENTE NO TIENE SALDO PENDIENTE YA QUE NO CUENTA CON LOS SERVICIOS QUE PRESTA LA EMPRESA AGUAS DE CHOLUTECA.",
    "NOTA: ESTA CONSTANCIA ES SOLAMENTE PARA TRÁMITES DE PERMISO DE CONSTRUCCIÓN, EN ALCALDÍA MUNICIPAL, TIENE VIGENCIA DE 6 MESES.",
    "PARA LOS FINES QUE AL INTERESADO LE CONVENGA SE LE EXTIENDE LA PRESENTE A LOS 30 DÍAS DEL MES DE NOVIEMBRE 2026."
  ]);
});

test("cambian el trámite, el barrio y el primer día del mes", () => {
  assert.match(plano({ tipo: "DOMINIO_PLENO" })[1], /TRÁMITES DE DOMINIO PLENO,/);
  assert.match(plano({ tipo: "SIN_AGUA" })[0], /ACTUALMENTE NO POSEE EL SERVICIO DE AGUA POTABLE/);
  assert.match(plano({ tipo: "CON_AGUA" })[0], /ACTUALMENTE SÍ POSEE EL SERVICIO DE AGUA POTABLE QUE PRESTA/);
  assert.equal(plano({ tipo: "CON_AGUA" })[1], "NOTA: ESTA CONSTANCIA TIENE VIGENCIA DE 6 MESES.");
  assert.match(plano({ barrio: "Barrio Ficticio" })[0], /JUAN FICTICIO DEL BARRIO FICTICIO/);
  assert.equal(fechaEnLetras("2027-01-01"), "AL PRIMER DÍA DEL MES DE ENERO 2027");
});

test("reconoce una clave entera y no un abonado", () => {
  for (const si of ["113-101-19", "113 101 19", "14-08-02-07", "051305", "ID-99-26", "jc 41-01-0Z"]) assert.ok(claveCompleta(si), si);
  for (const no of ["", "113-101", "22351", "113-101-", "juan 99", "ID-99"]) assert.ok(!claveCompleta(no), no);
});

test("un número de hasta cinco cifras es un abonado, nunca una clave", () => {
  for (const si of ["7", "880", "22351", " 4096 "]) { assert.ok(esAbonado(si), si); assert.ok(!claveCompleta(si), si); }
  for (const no of ["", "051305", "113-101", "22351-", "juan"]) assert.ok(!esAbonado(no), no);
});

test("los abonados salen con el buscado primero y luego el que más debe", () => {
  const abonados = [["1", false, 0], ["2", true, 10], ["3", true, 900], ["4", true, null]].map(([abonado, impide, total]) => ({ abonado, impide, total }));
  assert.deepEqual(ordenarAbonados(abonados).map((item) => item.abonado), ["3", "2", "4", "1"]);
  assert.equal(ordenarAbonados(abonados, "1")[0].abonado, "1");
});

test("sí posee agua se comprueba al revés que las demás", () => {
  const con = { abonado: "1", servicios: ["agua"], impide: true, total: 0 }, sin = { abonado: "2", servicios: ["barrido"], impide: true, total: 900 };
  assert.equal(desmentida("CON_AGUA", { abonados: [sin, con], cuentas: [sin, con] }), false);
  assert.equal(desmentida("CON_AGUA", { abonados: [con], cuentas: [con], lote: "99-10-19" }), true);
  assert.equal(desmentida("CON_AGUA", { abonados: [sin], cuentas: [sin] }), true);
  assert.equal(desmentida("PERMISO", { abonados: [con], cuentas: [con] }), true);
  assert.equal(desmentida("PERMISO", { abonados: [], cuentas: [] }), false);
  assert.deepEqual(ordenarAbonados([sin, con], "", true).map((item) => item.abonado), ["1", "2"]);
});

test("cada tipo cabe en una sola hoja aunque el nombre sea largo", () => {
  for (const { codigo } of TIPOS) {
    const pdf = new jsPDF({ unit: "mm", format: "letter" });
    crearConstanciaPdf(pdf, { datos: { ...datos, tipo: codigo, nombre: "Ñandú Pérez ".repeat(14), barrio: "Residencial Ficticia ".repeat(8) } });
    assert.equal(pdf.getNumberOfPages(), 1);
  }
});
