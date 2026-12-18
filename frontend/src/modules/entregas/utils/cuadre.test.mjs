import test from "node:test";
import assert from "node:assert/strict";
import { cuantosEn, CON_DIFERENCIA, filtrarTecnicos, origenFacturas, rangoCiclo, signoDiferencia, textoDiferencia } from "./cuadre.js";

test("la diferencia del barrio se explica en palabras", () => {
  assert.equal(textoDiferencia({ estado: "DE_MAS", diferencia: 4 }), "Registraron 4 facturas de más");
  assert.equal(textoDiferencia({ estado: "FALTAN", diferencia: -1 }), "Faltan 1 factura por registrar");
  assert.equal(textoDiferencia({ estado: "CUADRA", diferencia: 0 }), "");
  assert.equal(signoDiferencia(-40), "−40");
  assert.equal(signoDiferencia(3), "+3");
  assert.equal(signoDiferencia(null), "—");
});

test("de dónde salen las facturas del barrio", () => {
  assert.equal(origenFacturas({ padron: 200, excluidas: 0 }), "200 cuentas en el padrón");
  assert.equal(origenFacturas({ padron: 1, excluidas: 1 }), "1 cuenta en el padrón − 1 en Exclusiones (las entrega otro departamento)");
});

test("el filtro deja solo los barrios con ese estado y quita técnicos vacíos", () => {
  const tecnicos = [
    { tecnico: "Ana", barrios: [{ estado: "CUADRA" }, { estado: "FALTAN" }] },
    { tecnico: "Luis", barrios: [{ estado: "PENDIENTE" }] }
  ];
  const conDiferencia = filtrarTecnicos(tecnicos, "diferencia");
  assert.deepEqual(conDiferencia.map((tecnico) => [tecnico.tecnico, tecnico.barrios.length]), [["Ana", 1]]);
  assert.equal(filtrarTecnicos(tecnicos, "todo"), tecnicos);
  assert.deepEqual(filtrarTecnicos(tecnicos, "trabajados").map((tecnico) => tecnico.tecnico), ["Ana"]);
  assert.equal(cuantosEn({ DE_MAS: 1, FALTAN: 2, CUADRA: 5 }, CON_DIFERENCIA), 3);
});

test("el ciclo se lee corto", () => {
  assert.equal(rangoCiclo("2026-12-01", "2026-12-18"), "1 dic al 18 dic");
});
