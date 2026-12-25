import assert from "node:assert/strict";
import test from "node:test";
import { guardarAjustesImpresion, leerAjustesImpresion, normalizarAjustes } from "./impresionService.js";

const PNG = "data:image/png;base64,iVBORw0KGgo=";

test("solo guarda lo conocido y descarta valores que romperían la hoja", () => {
  assert.deepEqual(normalizarAjustes({
    logo: PNG, papel: "tabloide", confidencial: "si", otro: 1,
    areas: { reclamos: { acento: "#FF0000", dibujo: "olas", titulos: "comic", fuerza: 5, marca: false }, inventada: { acento: "#000000" }, campo: { acento: "red" } }
  }), { logo: PNG, areas: { reclamos: { acento: "#ff0000", dibujo: "olas", marca: false } } });
  assert.deepEqual(normalizarAjustes({}), {});
});

test("rechaza lo que no es imagen o pesa demasiado", () => {
  assert.throws(() => normalizarAjustes({ logo: "data:image/svg+xml;base64,AAAA" }), /PNG o JPG/);
  assert.throws(() => normalizarAjustes({ fondo: `data:image/png;base64,${"A".repeat(400_001)}` }), /pesa demasiado/);
});

test("la firma de las constancias va completa y no se pierde si otra pantalla no la manda", async () => {
  const firma = { nombre: "Lic. Persona Ficticia", cargo: "ENCARGADA DE FACTURACION" }, admin = { id: 1, role: "admin" };
  assert.deepEqual(normalizarAjustes({ firma: { nombre: "  Lic. Persona   Ficticia ", cargo: firma.cargo } }), { firma });
  assert.throws(() => normalizarAjustes({ firma: { nombre: "", cargo: firma.cargo } }), /nombre y el cargo/);
  assert.throws(() => normalizarAjustes({ firma: { nombre: "A".repeat(61), cargo: firma.cargo } }), /60 letras/);
  await guardarAjustesImpresion({ firma }, admin);
  assert.deepEqual(await guardarAjustesImpresion({ papel: "legal" }, admin), { papel: "legal", firma });
  assert.deepEqual(await guardarAjustesImpresion({ firma: null }, admin), {});
});

test("solo administración los cambia y nunca en vista previa", async () => {
  await assert.rejects(guardarAjustesImpresion({ papel: "oficio" }, { role: "gerente" }), { status: 403 });
  await assert.rejects(guardarAjustesImpresion({ papel: "oficio" }, { role: "admin", preview: true }), { status: 403 });
  await guardarAjustesImpresion({ papel: "oficio" }, { id: 1, role: "admin" });
  assert.deepEqual(await leerAjustesImpresion(), { papel: "oficio" });
});
