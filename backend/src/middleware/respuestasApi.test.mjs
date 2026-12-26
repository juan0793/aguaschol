import assert from "node:assert/strict";
import test from "node:test";
import app from "../app.js";

const conServidor = async (prueba) => {
  const servidor = app.listen(0);
  await new Promise((listo) => servidor.once("listening", listo));
  try { await prueba(`http://127.0.0.1:${servidor.address().port}/api`); } finally { servidor.closeAllConnections(); servidor.close(); }
};

test("la API nunca deja guardar sus respuestas, tampoco un 401 ni un 404", () => conServidor(async (api) => {
  for (const [ruta, estado] of [["/health", 200], ["/users", 401], ["/no-existe", 404]]) {
    const respuesta = await fetch(api + ruta);
    assert.equal(respuesta.status, estado, ruta);
    assert.match(respuesta.headers.get("cache-control"), /no-store/, ruta);
    await respuesta.text();
  }
}));

test("X-Sello vale como If-None-Match: 304 si nada cambió, completo si el sello es otro", () => conServidor(async (api) => {
  const primera = await fetch(`${api}/health`);
  const sello = primera.headers.get("etag");
  await primera.text();
  const igual = await fetch(`${api}/health`, { headers: { "X-Sello": sello } });
  assert.equal(igual.status, 304);
  assert.equal(await igual.text(), "");
  const otro = await fetch(`${api}/health`, { headers: { "X-Sello": "nuevo" } });
  assert.equal(otro.status, 200);
  assert.equal((await otro.json()).ok, true);
}));
