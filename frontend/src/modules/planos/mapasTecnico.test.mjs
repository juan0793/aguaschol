import test from "node:test";
import assert from "node:assert/strict";
import { codigoNormal, mapasDelTecnico, tecnicosDelReparto, textoPdf, versionVigentePorBarrio } from "./mapasTecnico.js";

const reparto = [
  { codigo: "24", nombre: "Barrio La Libertad", claves: 900, responsable_id: 5, orden_ruta: 2 },
  { codigo: "1", nombre: "Suyapa", claves: 400, responsable_id: 5, orden_ruta: 1 },
  { codigo: "87", nombre: "Col. Marcelino Champagnat", claves: 300, responsable_id: 5, orden_ruta: null },
  { codigo: "30", nombre: "Bo. Otro", claves: 100, responsable_id: 6, orden_ruta: 1 }
];
const planos = [
  { id: 11, codigo_barrio: "01", nombre_barrio: "SUYAPA", archivo_pdf: "/uploads/planos/01.pdf" },
  { id: 12, codigo_barrio: "24", nombre_barrio: "LA LIBERTAD", archivo_pdf: "/uploads/planos/24.pdf" },
  { id: 13, codigo_barrio: "30", nombre_barrio: "OTRO", archivo_pdf: "" }
];
const versiones = [
  { id: 1, barrio_id: 12, numero_version: 1, estado: "aprobado" },
  { id: 2, barrio_id: 12, numero_version: 2, estado: "publicado" },
  { id: 3, barrio_id: 12, numero_version: 3, estado: "borrador" },
  { id: 4, barrio_id: 11, numero_version: 1, estado: "devuelto" }
];

test("el código del reparto y el de Planos se emparejan sin ceros a la izquierda", () => {
  assert.equal(codigoNormal("01"), "1");
  assert.equal(codigoNormal(" 24 "), "24");
  assert.equal(codigoNormal("a1"), "A1");
});

test("de cada barrio vale la última versión aprobada o publicada", () => {
  const vigentes = versionVigentePorBarrio(versiones);
  assert.equal(vigentes.get(12).id, 2);
  assert.equal(vigentes.has(11), false);
});

test("los mapas del técnico van en su orden de ruta con el mejor mapa de cada barrio", () => {
  const mapas = mapasDelTecnico({ reparto, planos, versiones, responsableId: 5 });
  assert.deepEqual(mapas.map((mapa) => [mapa.codigo, mapa.fuente]), [["1", "base"], ["24", "actualizado"], ["87", "sin_plano"]]);
  assert.equal(mapas[1].version.numero_version, 2);
});

test("la lista de técnicos dice cuántos mapas hay para imprimir", () => {
  const tecnicos = tecnicosDelReparto({ reparto, planos, versiones, personal: [{ id: 5, nombre_completo: "Técnica Uno" }, { id: 6, nombre_completo: "Técnico Dos" }] });
  assert.deepEqual(tecnicos.map((item) => [item.nombre, item.barrios, item.con_mapa, item.claves]), [["Técnica Uno", 3, 2, 1600], ["Técnico Dos", 1, 0, 100]]);
});

test("el texto del PDF queda en caracteres que la fuente puede escribir", () => {
  assert.equal(textoPdf("Ruta 1 → 2 · Peña"), "Ruta 1 - 2 · Peña");
  assert.equal(textoPdf("Mapa ✓"), "Mapa ");
});
