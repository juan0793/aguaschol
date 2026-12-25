import test from "node:test";
import assert from "node:assert/strict";
import { dictamenParaImprimir, hojaBanco } from "./bancoHoja.js";

const filas = (hoja) => hoja.secciones[0].filas;

test("sin dictamen o con registrados se imprimen solo clandestinos", () => {
  assert.equal(dictamenParaImprimir(""), "clandestino");
  assert.equal(dictamenParaImprimir("registrado"), "clandestino");
  assert.equal(dictamenParaImprimir("sin_determinar"), "sin_determinar");
  assert.equal(dictamenParaImprimir("probable"), "clandestino");
});

test("agrupa por barrio y nunca lleva registrados en Aguas", () => {
  const hoja = hojaBanco([
    { id: 1, dictamen: "clandestino", clave_catastral: "22-17-16", barrio_colonia: "Barrio Cabañas", alcaldia_propietario: "OSCAR", comentario_campo: "3 locales", origen_ref: "1681", agua: true },
    { id: 2, dictamen: "registrado", clave_catastral: "22-36-39", barrio_colonia: "Barrio Cabañas", origen_ref: "2815" },
    { id: 3, dictamen: "clandestino", clave_catastral: "124-01-01", barrio_colonia: "Ciudad Valcanes", origen_ref: "2245" }
  ], { dictamen: "clandestino", asignadoNombre: "Juan Pérez" });
  assert.deepEqual(hoja.cifras[0], [2, "Candidatos"]);
  assert.deepEqual(filas(hoja).filter((f) => f.grupo).map((f) => [f.grupo, f.detalle]), [["Barrio Cabañas", "1 candidato"], ["Ciudad Valcanes", "1 candidato"]]);
  assert.doesNotMatch(JSON.stringify(hoja), /22-36-39/);
  assert.equal(hoja.detalle, "Juan Pérez");
  assert.equal(hoja.cifras.some(([, nombre]) => nombre === "Avance"), false);
});

test("lo de un técnico lleva su avance y marca lo ya trabajado", () => {
  const hoja = hojaBanco([
    { id: 1, dictamen: "clandestino", estado: "pendiente", clave_catastral: "14-08-02-07", origen_ref: "760" },
    { id: 2, dictamen: "clandestino", estado: "enviado", clave_catastral: "14-08-02-08", origen_ref: "761" },
    { id: 3, dictamen: "clandestino", estado: "descartado", motivo_descarte: "Punto duplicado", clave_catastral: "14-08-02-13", origen_ref: "767" }
  ], { asignadoNombre: "Sindy", avance: { total: 3, trabajados: 2, enviados: 1, descartados: 1, pendientes: 1, avance: 66 } });
  assert.deepEqual(hoja.cifras.find(([, nombre]) => nombre === "Avance"), ["66%", "Avance", "2 de 3 trabajados"]);
  const [, pendiente, ficha, descartado] = filas(hoja);
  assert.equal(pendiente[7].casilla, true);
  assert.equal(ficha[7], "Ficha");
  assert.deepEqual(descartado.slice(7), ["Descartado", "Punto duplicado"]);
});
