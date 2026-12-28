import test from "node:test";
import assert from "node:assert/strict";
import XLSX from "xlsx";
import { compararLista, fechaDeLista, leerListaTerceraEdad } from "./terceraEdadRules.js";
import { getTerceraEdad, marcarTerceraEdad, subirTerceraEdad } from "./terceraEdadService.js";
import { consultaCuentas } from "./consultaCuentas.js";
import { getMasterRecords } from "./claveLookupService.js";
import { requireManagerAccess } from "../middleware/managerAccess.js";

const excel = (filas, hoja = "Tercera edad") => {
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet(filas), hoja);
  return XLSX.write(libro, { type: "buffer", bookType: "xlsx" });
};
const TITULOS = [["Abonados con tercera edad"], ["Aguas · 3 abonados · según el maestro del SIACH al 4 de diciembre de 2026"], ["Incluye al abonado 8284"], ["N.°", "Abonado", "Catastral", "Nombre", "Identidad"]];

test("toma solo los abonados, sin repetir, y no confunde el conteo del total con un abonado", () => {
  const lista = leerListaTerceraEdad(excel([...TITULOS, [1, 8382, null, "Prueba", null], [2, "0017865", "99-01-01-01", "Prueba", "0000-0000-00000"], [3, 8382, null, "Prueba", null], [4, "s/n", null, "Prueba", null], [], [null, 2760, null, "Total de lo que se ve en la lista"]]));
  assert.deepEqual(lista, { abonados: ["8382", "17865"], corte: "2026-12-04", sin_numero: 1 });
});

test("rechaza el padrón completo, una lista vacía y un archivo que no es Excel", () => {
  assert.throws(() => leerListaTerceraEdad(excel([["catastral", "abonado"], ["99-01-01", 1]], "maestro"), "padron.xlsx"), { status: 400 });
  assert.throws(() => leerListaTerceraEdad(excel(TITULOS)), /ningún número/);
  assert.equal(leerListaTerceraEdad(excel([["Abonado"], [5]], "Hoja1"), "Lista_tercera_edad.xlsx").corte, null);
});

test("lee la fecha de la lista y dice qué cambia", () => {
  assert.equal(fechaDeLista("al 15 de Setiembre del 2026"), "2026-09-15");
  assert.equal(fechaDeLista("sin fecha"), null);
  assert.deepEqual(compararLista(["1", "2", "3"], new Set(["2", "9"]), new Set(["1", "2"])), { total: 3, entran: 2, salen: 1, sin_padron: 1, ejemplos_sin_padron: ["3"] });
});

test("la marca llega a Comercialización y no al perfil Reclamos", async () => {
  const cuenta = getMasterRecords().find((fila) => /^\d+$/.test(String(fila.abonado)));
  const pedir = async (manejador, req) => {
    let cuerpo;
    await manejador({ headers: {}, query: {}, body: {}, ...req }, { set() {}, status() { return this; }, end() {}, json(dato) { cuerpo = dato; } }, (error) => { throw error; });
    return cuerpo;
  };
  const admin = { id: 1, role: "admin", username: "qa" };
  const file = { originalname: "tercera edad.xlsx", buffer: excel([...TITULOS, [1, cuenta.abonado]]) };
  const revision = await pedir(subirTerceraEdad, { authUser: admin, file });
  assert.deepEqual([revision.cambios.entran, revision.cambios.sin_padron, revision.lista], [1, 0, undefined]);
  assert.equal((await pedir(getTerceraEdad, {})).total, 0);
  assert.equal((await pedir(subirTerceraEdad, { authUser: admin, file, body: { aplicar: "1" } })).lista.total, 1);
  await assert.rejects(pedir(subirTerceraEdad, { authUser: { ...admin, role: "gerente" }, file }), { status: 403 });

  const buscar = (role) => pedir(consultaCuentas, { authUser: { role }, query: { q: String(cuenta.abonado) } });
  const comercial = await buscar("comercializacion"), reclamos = await buscar("reclamos");
  assert.equal(comercial.resultados[0].aguas.terceraEdad, true);
  assert.equal(comercial.corteTerceraEdad, "2026-12-04");
  assert.ok(!JSON.stringify(reclamos).includes("erceraEdad"));
});

test("un abonado con ceros a la izquierda también se reconoce", () => {
  const filas = [{ aguas: { abonado: "00123" } }, { aguas: { abonado: "124" } }, { aguas: null }];
  marcarTerceraEdad(filas, { abonados: new Set(["123"]), corte: null });
  assert.deepEqual(filas.map((fila) => fila.aguas?.terceraEdad), [true, undefined, undefined]);
});

test("solo administración ve o cambia la lista", () => {
  for (const role of ["gerente", "comercializacion", "reclamos"]) for (const method of ["GET", "POST"])
    assert.equal(requireManagerAccess({ method, baseUrl: "/api/claves", path: "/tercera-edad", authUser: { role } }, { setHeader() {}, status: (code) => ({ json: () => code }) }, () => 200), 403);
});
