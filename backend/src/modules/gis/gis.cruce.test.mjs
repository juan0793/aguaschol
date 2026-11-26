import test from "node:test";
import assert from "node:assert/strict";
import { clasificarPunto, resumirLote } from "./gis.cruce.js";
import { claveDelLote, deriveLoteVinculo } from "./gis.lote.js";

test("clasifica cada punto de catastro por cercanía al lote", () => {
  assert.equal(clasificarPunto({ dentro: true }), "dentro");
  assert.equal(clasificarPunto({ distancia: 4 }), "cercano");
  assert.equal(clasificarPunto({ distancia: 4, segundo: 6 }), "cercano");
  assert.equal(clasificarPunto({ distancia: 4, segundo: 5.9 }), "dudoso");
  assert.equal(clasificarPunto({ distancia: 10 }), "cercano");
  assert.equal(clasificarPunto({ distancia: 10.1 }), null);
  assert.equal(clasificarPunto({}), null);
});

test("el lote toma la clave más repetida de su mejor fuente", () => {
  const lote = resumirLote([
    { clave_base: "30-38-12", fuente: "cercano", distancia_m: 4 },
    { clave_base: "30-38-12", fuente: "cercano", distancia_m: 6 },
    { clave_base: "30-38-13", fuente: "dudoso", distancia_m: 1 }
  ]);
  assert.deepEqual(lote, {
    clave_base: "30-38-12",
    fuente: "cercano",
    varias: false,
    claves: ["30-38-12", "30-38-13"],
    puntos: 3,
    distancia_m: 4
  });
});

test("un punto dentro manda sobre los cercanos y dos claves dentro marcan varias", () => {
  const dentro = resumirLote([
    { clave_base: "22-34-17", fuente: "cercano", distancia_m: 2 },
    { clave_base: "22-33-11", fuente: "dentro", distancia_m: 0 }
  ]);
  assert.equal(dentro.clave_base, "22-33-11");
  assert.equal(dentro.varias, false);

  const varias = resumirLote([
    { clave_base: "36-14-10", fuente: "dentro", distancia_m: 0 },
    { clave_base: "36-01-05", fuente: "dentro", distancia_m: 0 }
  ]);
  assert.equal(varias.varias, true);
  assert.equal(varias.clave_base, "36-01-05");
  assert.equal(resumirLote([]), null);
});

test("el vínculo del lote dice de dónde sale la clave", () => {
  const padron = { clave_catastral: "30-38-12-01" };
  assert.equal(deriveLoteVinculo({ cruce: { fuente: "dentro", varias: false, claves: ["30-38-12"] }, padron }).estado, "linked");
  assert.equal(deriveLoteVinculo({ cruce: { fuente: "cercano", varias: false, claves: ["30-38-12"], distancia_m: 4 }, padron }).estado, "probable");
  assert.match(deriveLoteVinculo({ cruce: { fuente: "cercano", varias: false, claves: ["30-38-12"], distancia_m: 4 }, padron }).motivo, /4 m/);
  assert.equal(deriveLoteVinculo({ cruce: { fuente: "dudoso", varias: false, claves: ["30-38-12"], distancia_m: 3 }, padron }).estado, "partial");
  assert.equal(deriveLoteVinculo({ cruce: { fuente: "dentro", varias: true, claves: ["a", "b"] }, padron }).estado, "ambiguous");
  assert.equal(deriveLoteVinculo({ cruce: null, padron: null }).estado, "unlinked");
  // Sin cruce calculado: regla de antes.
  assert.equal(deriveLoteVinculo({ catastro: [{ id: 1 }, { id: 2 }] }).estado, "ambiguous");
});

test("la clave para el padrón sale del punto que eligió el cruce", () => {
  const catastro = [
    { clave_catastral: "30-38-12-01", clave_base: "30-38-12", fuente: "cercano" },
    { clave_catastral: "30-38-13-01", clave_base: "30-38-13", fuente: "dudoso" }
  ];
  assert.equal(claveDelLote({ catastro, cruce: { clave_base: "30-38-12", fuente: "cercano", varias: false } }), "30-38-12-01");
  assert.equal(claveDelLote({ catastro, cruce: { clave_base: "30-38-12", fuente: "cercano", varias: true } }), "");
  assert.equal(claveDelLote({ catastro: [], cruce: null }), "");
  assert.equal(claveDelLote({ lote: { clave_catastral: "25-10-05" }, catastro: [] }), "25-10-05");
});
