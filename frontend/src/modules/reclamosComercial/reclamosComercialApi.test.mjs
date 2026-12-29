import test from "node:test";
import assert from "node:assert/strict";
import { buscarCuentas, cuentasGuardadas, listaGuardada, olvidar, registrar, traerLista, usarMemoriaDe } from "./reclamosComercialApi.js";

const servidor = (ok = true) => {
  const pedidos = [];
  const apiFetch = async (ruta, opciones = {}) => {
    pedidos.push(`${opciones.method || "GET"} ${ruta} ${opciones.headers?.["X-Consulta"] ?? ""}`.trim());
    return { ok, json: async () => (ok ? { total: pedidos.length, reclamos: [{ id: 7 }] } : { message: "No se pudo." }) };
  };
  return { pedidos, apiFetch };
};

test("la lista usa una dirección fija y no repite lo que ya viene en camino", async () => {
  olvidar();
  const { pedidos, apiFetch } = servidor();
  await Promise.all([traerLista(apiFetch, {}), traerLista(apiFetch, { estado: "ABIERTOS", pagina: 1 })]);
  assert.deepEqual(pedidos, ["GET /reclamos-comercial estado=ABIERTOS&pagina=1"]);
  assert.ok(listaGuardada({}));
});

test("registrar descarta lo guardado, aunque falle: pudo haberse guardado", async () => {
  olvidar();
  const { apiFetch } = servidor();
  await traerLista(apiFetch, {});
  await buscarCuentas(apiFetch, " 4096 ");
  assert.ok(cuentasGuardadas("4096"));
  assert.deepEqual(await registrar(apiFetch, { clase: "entrega" }), [{ id: 7 }]);
  assert.equal(listaGuardada({}), null);
  assert.equal(cuentasGuardadas("4096"), null);
  await traerLista(apiFetch, {});
  await assert.rejects(registrar(servidor(false).apiFetch, {}), /No se pudo/);
  assert.equal(listaGuardada({}), null);
});

test("otra persona no hereda la memoria", async () => {
  usarMemoriaDe("1");
  await traerLista(servidor().apiFetch, {});
  usarMemoriaDe("1");
  assert.ok(listaGuardada({}));
  usarMemoriaDe("2");
  assert.equal(listaGuardada({}), null);
});
