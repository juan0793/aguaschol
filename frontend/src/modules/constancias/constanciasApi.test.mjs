import test from "node:test";
import assert from "node:assert/strict";
import { eliminar, listaGuardada, olvidar, traerLista, usarMemoriaDe } from "./constanciasApi.js";

const servidor = () => {
  const pedidos = [];
  const apiFetch = async (ruta, opciones = {}) => {
    pedidos.push(`${opciones.method || "GET"} ${ruta} ${opciones.headers?.["X-Consulta"] ?? ""}`.trim());
    return { ok: true, json: async () => ({ total: pedidos.length }) };
  };
  return { pedidos, apiFetch };
};

test("la dirección es fija, lo repetido no se pide dos veces a la vez y queda en memoria", async () => {
  olvidar();
  const { pedidos, apiFetch } = servidor();
  await Promise.all([traerLista(apiFetch, { q: " ana ", fecha: "2026-12" }), traerLista(apiFetch, { q: "ana", fecha: "2026-12", pagina: 1 })]);
  assert.deepEqual(pedidos, ["GET /constancias q=ana&fecha=2026-12"]);
  assert.equal(listaGuardada({ q: "ana", fecha: "2026-12" }).total, 1);
});

test("eliminar o cambiar de usuario descarta la memoria, también lo que venía en camino", async () => {
  const { apiFetch } = servidor();
  usarMemoriaDe("1");
  const enCamino = traerLista(apiFetch, {});
  await eliminar(apiFetch, 4);
  await enCamino;
  assert.equal(listaGuardada({}), null);
  await traerLista(apiFetch, {});
  usarMemoriaDe("1");
  assert.ok(listaGuardada({}));
  usarMemoriaDe("2");
  assert.equal(listaGuardada({}), null);
});
