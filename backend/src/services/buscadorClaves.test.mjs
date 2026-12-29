import test from "node:test";
import assert from "node:assert/strict";
import { leerBusqueda } from "./buscadorRules.js";
import { buscarClaves, buscadorClaves } from "./buscadorClaves.js";
import { requireManagerAccess } from "../middleware/managerAccess.js";

const cuenta = (abonado, clave_catastral, nombre, mas = {}) => ({ abonado, clave_catastral, nombre, inquilino: nombre, barrio_colonia: "COL. FICTICIA", valor: 100, intereses: 20, total: 120, agua: "S", ...mas });
const predio = (clave_catastral, nombre, mas = {}) => ({ clave_catastral, nombre, identificador: "", naturaleza: "Urbana", habita_propietario: "S", direccion: "Bloque 1", codigo_caserio: "099", caserio: "Ficticia", monto: 50, intereses: 5, avaluo_terreno: 1000, avaluo_edificacion: 500, ultimo_periodo_pagado: "2025", ...mas });
const AGUAS = [
  cuenta("4096", "990-01-01-01", "MARTA EJEMPLO"),
  cuenta("2945", "990-01-02-01", "JULIO MUÑOZ"),
  cuenta("2946", "990-01-02-02", "JULIO MUÑOZ"),
  cuenta("990", "990-02-01-01", "SOTO PRUEBA", { inquilino: "INQUILINA MUESTRA" }),
  cuenta("77", "", "SIN CLAVE EJEMPLO")
];
const ALCALDIA = [
  predio("990-01-01", "MARTA EJEMPLO"),
  predio("990-01-02-01", "ROSA MUESTRA", { identificador: "0601-0000-00012" }),
  predio("990-01-02-03", "OTRA UNIDAD"),
  predio("990-01-03", "CARLOS PAZ"),
  predio("ID-14-26", "RURAL EJEMPLO")
];
const buscar = (q) => buscarClaves(q, AGUAS, ALCALDIA);

test("lee la clave como dirección, con o sin guiones, y lo que no es clave", () => {
  const caso = (q) => { const { tipo, ...r } = leerBusqueda(q); return [tipo, r.clave || r.numero || r.cifras || r.texto || [r.barrio, r.mz].filter(Boolean).join("-")].join(":"); };
  assert.deepEqual(["99", "113", "99-", "99-01", "99 1 2", "990102", "99010203", "1131207", "clave 99-01-02-1", "4096", "00123", "abonado 7", "ID-14-26", "0601-1980-00", "Muñoz", "9", "00", "ab", ""].map(caso),
    ["barrio:99", "barrio:113", "barrio:99", "manzana:99-01", "clave:99-01-02", "clave:99-01-02", "clave:99-01-02-03", "clave:113-12-07", "clave:99-01-02-01", "abonado:4096", "abonado:123", "abonado:7", "rural:ID-14-26", "identidad:0601198000", "nombre:MUÑOZ", "corta:", "corta:", "corta:", "corta:"]);
  assert.equal(leerBusqueda("113").numero, "113");
});

test("la manzana llega completa y separa lo que Aguas no tiene", () => {
  const { manzana } = buscar("990-1");
  assert.equal(manzana.mz, "01");
  assert.equal(manzana.nombre, "COL. FICTICIA");
  assert.deepEqual(manzana.filas.map((f) => [f.clave, f.aguas?.abonado || "", f.alcaldia[0]?.clave || "", f.soloLote]), [
    ["990-01-01-01", "4096", "990-01-01", true],
    ["990-01-02-01", "2945", "990-01-02-01", false],
    ["990-01-02-02", "2946", "", false],
    ["990-01-02-03", "", "990-01-02-03", false],
    ["990-01-03", "", "990-01-03", false]
  ]);
  assert.equal(manzana.filas[3].loteConCuenta, true);
  assert.equal(manzana.filas[4].loteConCuenta, undefined);
  const { identidad, terreno, edificacion, periodo, habita, codigoCaserio, naturaleza } = manzana.filas[1].alcaldia[0];
  assert.deepEqual([identidad, terreno, edificacion, periodo, habita, codigoCaserio, naturaleza], ["0601-0000-00012", 1000, 500, "2025", "S", "099", "Urbana"]);
  assert.equal(buscar("990-55").manzana, null);
});

test("el barrio se resume por manzana y también muestra el abonado del mismo número", () => {
  const { resumen, filas } = buscar("990");
  assert.deepEqual(resumen.manzanas, [["01", 3, 1], ["02", 1, 0]]);
  assert.deepEqual([resumen.lotes, resumen.sin], [4, 1]);
  assert.deepEqual(filas.map((f) => f.aguas.abonado), ["990"]);
});

test("busca por abonado, identidad y nombre en los dos padrones", () => {
  const uno = buscar("2945");
  assert.equal(uno.filas.length, 1);
  assert.equal(uno.manzana.filas.length, 5);
  assert.deepEqual(buscar("0601000000012").filas.map((f) => f.clave), ["990-01-02-01"]);
  assert.deepEqual(buscar("munoz julio").filas.map((f) => f.aguas.abonado), ["2945", "2946"]);
  assert.deepEqual(buscar("inquilina").filas.map((f) => [f.aguas.abonado, f.aguas.inquilino]), [["990", "INQUILINA MUESTRA"]]);
  assert.deepEqual(buscar("marta").filas.map((f) => f.clave), ["990-01-01-01"]);
  assert.deepEqual(buscar("abonado 77").filas.map((f) => [f.clave, f.base]), [["", ""]]);
  assert.deepEqual([buscar("ID-14-26").filas[0].clave, buscar("rural").filas[0].clave], ["ID-14-26", "ID-14-26"]);
  assert.deepEqual(buscar("nadie").filas, []);
});

test("la ruta rechaza a los perfiles de consulta y deja leer a Gerencia", () => {
  const pasa = (role, path) => requireManagerAccess({ method: "GET", baseUrl: "/api/claves", path, authUser: { role } }, { setHeader() {}, status: (c) => ({ json: () => c }) }, () => 200);
  for (const path of ["/buscador", "/buscador/plano"]) {
    assert.equal(pasa("gerente", path), 200);
    assert.equal(pasa("comercializacion", path), 403);
    assert.equal(pasa("reclamos", path), 403);
  }
  assert.equal(typeof buscadorClaves, "function");
});
