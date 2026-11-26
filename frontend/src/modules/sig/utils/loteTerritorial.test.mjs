import test from "node:test";
import assert from "node:assert/strict";
import { activeServices, cifrasCruce, claveProbableTexto, fuentePuntoTexto, money, vinculoLabel } from "./loteTerritorial.js";

test("la clave probable dice de dónde sale", () => {
  assert.deepEqual(claveProbableTexto({ clave: "30-38-12-01", fuente: "cercano", distancia_m: 4.2, varias: false, claves: ["30-38-12"] }), { valor: "30-38-12-01", nota: "probable · punto a 4.2 m" });
  assert.equal(claveProbableTexto({ clave: "30-38-12", fuente: "dentro", varias: false, claves: [] }).nota, "punto de catastro dentro del lote");
  assert.match(claveProbableTexto({ clave: "30-38-12", fuente: "dudoso", distancia_m: 3, varias: false, claves: [] }).nota, /^dudosa/);
  assert.equal(claveProbableTexto({ fuente: "dentro", varias: true, claves: ["36-01-05", "36-14-10"] }).valor, "36-01-05 · 36-14-10");
  assert.equal(claveProbableTexto(null), null);
  assert.equal(fuentePuntoTexto({ fuente: "dudoso", distancia_m: 2 }), "a 2 m · dudoso");
  assert.equal(vinculoLabel("probable"), "Vínculo probable");
});

test("cifras del cruce solo con el cruce calculado", () => {
  assert.deepEqual(cifrasCruce({ calculado: false }), []);
  const cifras = cifrasCruce({ calculado: true, lotes: 15303, lotes_con_cuenta: 8013, lotes_dentro: 3254, lotes_cercano: 3000, lotes_dudoso: 1759, lotes_varias: 600, puntos: 15674, puntos_asignados: 12000, tolerancia_m: 10 });
  assert.equal(cifras[0].detalle, "52 % de 15,303 lotes");
  assert.equal(cifras.at(-1).valor, "3,674");
});

test("formatea mora cero como valor real", () => {
  assert.equal(money(0), "L 0.00");
});

test("servicios activos omiten claves inactivas", () => {
  assert.deepEqual(activeServices({ agua: "S", barrido: "N", desechos_peligrosos: "S" }), ["agua", "desechos peligrosos"]);
});

test("etiqueta vinculo ambiguo sin confirmarlo", () => {
  assert.equal(vinculoLabel("ambiguous"), "Vínculo ambiguo");
});
