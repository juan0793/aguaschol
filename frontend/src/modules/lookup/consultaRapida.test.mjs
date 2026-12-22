import test from "node:test";
import assert from "node:assert/strict";
import { consultar, prepararConsulta } from "./consultaRapida.js";

test("pregunta con ?q= hasta que el servidor confirma el encabezado; luego la dirección es fija", async () => {
  const pedidos = [];
  let status = 400;
  const apiFetch = async (ruta, opciones) => { pedidos.push([ruta, opciones]); return { status }; };

  await prepararConsulta(apiFetch, 1); // servidor anterior: no conoce el encabezado
  await consultar(apiFetch, "Muñoz");
  assert.equal(pedidos.at(-1)[0], "/claves/consulta?q=Mu%C3%B1oz");

  status = 204;
  await prepararConsulta(apiFetch, 2); // recién hecha: no se repite
  assert.equal(pedidos.length, 2);
  await prepararConsulta(apiFetch, 300_000);
  await consultar(apiFetch, "Muñoz");
  const [ruta, opciones] = pedidos.at(-1);
  assert.equal(ruta, "/claves/consulta");
  assert.equal(opciones.headers["X-Consulta"], "q=Mu%C3%B1oz");
  assert.equal(opciones.cache, "default"); // con "no-store" Chrome repite el permiso
});
