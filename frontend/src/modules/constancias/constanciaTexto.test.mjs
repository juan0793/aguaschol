import test from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import { TIPOS, claveCompleta, fechaEnLetras, parrafosDe } from "./constanciaTexto.js";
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
  assert.match(plano({ barrio: "Barrio Ficticio" })[0], /JUAN FICTICIO DEL BARRIO FICTICIO/);
  assert.equal(fechaEnLetras("2027-01-01"), "AL PRIMER DÍA DEL MES DE ENERO 2027");
});

test("reconoce una clave entera y no un abonado", () => {
  for (const si of ["113-101-19", "113 101 19", "14-08-02-07", "051305", "ID-99-26", "jc 41-01-0Z"]) assert.ok(claveCompleta(si), si);
  for (const no of ["", "113-101", "22351", "113-101-", "juan 99", "ID-99"]) assert.ok(!claveCompleta(no), no);
});

test("cada tipo cabe en una sola hoja aunque el nombre sea largo", () => {
  for (const { codigo } of TIPOS) {
    const pdf = new jsPDF({ unit: "mm", format: "letter" });
    crearConstanciaPdf(pdf, { datos: { ...datos, tipo: codigo, nombre: "Ñandú Pérez ".repeat(14), barrio: "Residencial Ficticia ".repeat(8) } });
    assert.equal(pdf.getNumberOfPages(), 1);
  }
});
