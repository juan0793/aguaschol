import test from "node:test";
import assert from "node:assert/strict";
import { buildPadronIndex } from "./bancoClandestinosService.js";
import { fichaRapida, leerLista, leerRenglon, resolverLista, resumirLista } from "./fichaRapidaService.js";
import { createInmueble, getByClave } from "./inmuebleService.js";

const index = buildPadronIndex(
  [
    { clave_catastral: "14-08-02-01", abonado: "5001", inquilino: "LOCAL 1", barrio_colonia: "Barrio El Centro", agua: "S", alcantarillado: "N" },
    { clave_catastral: "22-35-01-01", abonado: "07317", inquilino: "LUCILA" }
  ],
  [{ clave_catastral: "89-13-15", clave_aguas_formato: "89-13-15", nombre: "HILDA TORRES", caserio: "Villas Del Cortijo" }]
);
const abonados = new Map([["5001", { clave_catastral: "14-08-02-01", abonado: "5001", inquilino: "LOCAL 1" }], ["7317", { clave_catastral: "22-35-01-01", abonado: "07317", inquilino: "LUCILA" }]]);

test("lee clave, abonado y nota de un renglón escrito a mano", () => {
  assert.deepEqual(leerRenglon("89-13-15  casa verde"), { texto: "89-13-15 casa verde", clave: "89-13-15", abonado: "", nota: "casa verde" });
  assert.deepEqual(leerRenglon(" 25.11.8.3 ab. 0431 "), { texto: "25.11.8.3 ab. 0431", clave: "25-11-08-03", abonado: "431", nota: "" });
  assert.equal(leerRenglon("25 11 08 03").clave, "25-11-08-03");
  assert.equal(leerRenglon("4314").abonado, "4314");
  assert.equal(leerRenglon("4314").clave, "");
  assert.equal(leerRenglon("Juan, sin clave").clave, "");
});

test("la lista ignora renglones vacíos y conserva el número de renglón", () => {
  const lista = leerLista("89-13-15\n\n5001\n");
  assert.deepEqual(lista.map((item) => item.linea), [1, 3]);
  assert.throws(() => leerLista("   \n"), /al menos una/);
});

test("clasifica cada renglón: nueva, en Aguas desmarcada, por abonado, repetida y sin clave", () => {
  const filas = resolverLista(leerLista("89-13-15\n22-35-01-01\n5001\n89-13-15\n99999\nnada"), {
    index,
    abonados,
    fichaDe: () => null
  });
  assert.deepEqual(filas.map((fila) => fila.estado), ["nueva", "nueva", "nueva", "repetida", "sin_clave", "sin_clave"]);
  assert.equal(filas[0].dictamen, "clandestino");
  assert.equal(filas[0].nombre, "HILDA TORRES");
  assert.equal(filas[0].incluir, true);
  assert.equal(filas[1].dictamen, "registrado");
  assert.equal(filas[1].incluir, false);
  assert.equal(filas[2].clave, "14-08-02-01");
  assert.equal(filas[2].origen, "abonado");
  assert.equal(filas[2].incluir, true);
  assert.match(filas[3].motivo, /renglón 1/);
  assert.match(filas[4].motivo, /no aparece en el padrón/);
  const resumen = resumirLista(filas);
  assert.equal(resumen.nueva, 3);
  assert.equal(resumen.sin_clave, 2);
});

test("una clave con ficha activa se marca como existente para el lote de avisos", () => {
  const filas = resolverLista(leerLista("89-13-15"), { index, abonados, fichaDe: () => ({ id: 9, estado_operativo: "visit" }) });
  assert.equal(filas[0].estado, "existente");
  assert.equal(filas[0].ficha_id, 9);
  assert.equal(filas[0].ficha.aviso_impreso, null);
});

test("la ficha existente dice si su ficha y su aviso ya se imprimieron, con fecha", () => {
  const ficha = { id: 12, estado_operativo: "confirmed", created_at: new Date("2026-11-02T15:00:00Z"), printed_at: "2026-11-05T16:30:00Z", aviso_impreso_at: new Date("2026-11-20T14:00:00Z"), fecha_limite_aviso: "2026-11-27", barrio_colonia: "Bo. de Prueba" };
  const [fila] = resolverLista(leerLista("89-13-15"), { index, abonados, fichaDe: () => ficha });
  assert.equal(fila.ficha.ficha_impresa, "2026-11-05T16:30:00.000Z");
  assert.equal(fila.ficha.aviso_impreso, "2026-11-20T14:00:00.000Z");
  assert.equal(fila.ficha.fecha_limite_aviso, "2026-11-27");
  assert.match(fila.motivo, /aviso ya se imprimió/);
});

test("solo administración usa la ficha rápida; crea las marcadas y devuelve las existentes", async () => {
  await assert.rejects(() => fichaRapida({ texto: "89-13-15" }, { id: 2, role: "operator" }), (error) => error.status === 403);
  const admin = { id: 1, role: "admin", full_name: "Administración" };
  const previa = await createInmueble({ clave_catastral: "77-01-02" }, { actorUserId: 1 });
  const revision = await fichaRapida({ texto: "88-01-02 casa azul\n77-01-02" }, admin);
  assert.deepEqual(revision.filas.map((fila) => fila.estado), ["nueva", "existente"]);
  assert.equal(await getByClave("88-01-02"), null);
  const hecho = await fichaRapida({ texto: "88-01-02 casa azul\n77-01-02", crear: true, claves: ["88-01-02", "77-01-02"], etapa: "confirmed", nota: "Lista de catastro" }, admin);
  assert.equal(hecho.creadas.length, 1);
  assert.equal(hecho.creadas[0].estado_operativo, "confirmed");
  assert.match(hecho.creadas[0].comentarios, /casa azul/);
  assert.match(hecho.creadas[0].comentarios, /Lista de catastro/);
  assert.deepEqual(hecho.existentes.map((ficha) => ficha.id), [previa.id]);
  const otra = await fichaRapida({ texto: "88-01-02", crear: true, claves: ["88-01-02"] }, admin);
  assert.equal(otra.creadas.length, 0);
  assert.equal(otra.filas[0].estado, "existente");
});
