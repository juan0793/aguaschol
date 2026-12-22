import assert from "node:assert/strict";
import test from "node:test";
import { anotarReclamo, buscarPersonas, cambiarReclamos, huboCambios, listaGuardada, personasGuardadas, prepararServicios, traerLista, usarMemoriaDe } from "./serviciosApi.js";

const pedidos = [];
const servidor = (cuerpo) => async (ruta, opciones = {}) => {
  pedidos.push([ruta, opciones]);
  return opciones.headers?.["X-Consulta"] === "preparar" ? new Response(null, { status: 204 }) : new Response(JSON.stringify(cuerpo), { headers: { "Content-Type": "application/json" } });
};

test("guardar y cambiar dicen que mandan JSON: sin eso el servidor los recibe vacíos", async () => {
  await anotarReclamo(servidor({ id: 1 }), { tipo: "AGUA" });
  await cambiarReclamos(servidor({ cambiados: 1 }), { id: 1, estado: "RESUELTO" });
  for (const [, opciones] of pedidos.slice(-2)) {
    assert.equal(opciones.method, "POST");
    assert.equal(opciones.headers["Content-Type"], "application/json");
  }
});

test("lo ya visto queda en memoria, los pedidos iguales se comparten y un cambio lo descarta", async () => {
  usarMemoriaDe({ id: 1, role: "reclamos" });
  await prepararServicios(servidor({}), 1);
  const antes = pedidos.length;
  const filtros = { estado: "RESUELTO", fecha: "2026-12", q: "" };
  await Promise.all([traerLista(servidor({ total: 3 }), filtros), traerLista(servidor({ total: 3 }), filtros)]);
  assert.equal(pedidos.length, antes + 1);
  assert.deepEqual([pedidos.at(-1)[0], pedidos.at(-1)[1].headers["X-Consulta"]], ["/reclamos-servicio", "estado=RESUELTO&fecha=2026-12"]);
  assert.equal(listaGuardada(filtros).total, 3);
  const vieja = traerLista(servidor({ total: 9 }), { estado: "ABIERTOS" });
  await anotarReclamo(servidor({ id: 2 }), { tipo: "AGUA" });
  await vieja;
  assert.equal(listaGuardada(filtros), null);
  await traerLista(servidor({ total: 3 }), filtros);
  usarMemoriaDe({ id: 2, role: "reclamos" });
  assert.equal(listaGuardada(filtros), null, "otro usuario no ve lo del anterior");
});

test("las primeras páginas salen de lo ya leído y una versión nueva descarta lo viejo", async () => {
  usarMemoriaDe({ id: 3, role: "reclamos" });
  const items = Array.from({ length: 30 }, (_, id) => ({ id }));
  const base = { estado: "RESUELTO", fecha: "", q: "" };
  const personas = (pagina) => ({ ...base, tipo: "", barrio: "", pagina, filas: 8, solo: "lista" });
  await traerLista(servidor({ items, total: 40, version: "a-1" }), base);
  assert.deepEqual(listaGuardada(personas(2)).items.map((item) => item.id), [8, 9, 10, 11, 12, 13, 14, 15]);
  assert.equal(listaGuardada(personas(4)), null, "la página 4 no vino completa");
  await traerLista(servidor({ items: [], total: 0, version: "a-2" }), { ...base, estado: "ABIERTOS" });
  assert.equal(listaGuardada(base), null);
  assert.equal(await huboCambios(servidor({ version: "a-2" }), "a-2"), false);
  assert.equal(await huboCambios(servidor({ version: "a-3" }), "a-2"), true);
  assert.equal(await huboCambios(async () => { throw new TypeError("Failed to fetch"); }, "a-2"), false, "sin señal no recarga");
});

test("seguir escribiendo un nombre ya listado no pregunta otra vez", async () => {
  const coincidencias = [{ abonado_nombre: "MARÍA PRUEBA" }, { abonado_nombre: "MARIA OTRA" }];
  await buscarPersonas(servidor({ total: 2, coincidencias }), "maria");
  assert.equal(personasGuardadas("maria pru").total, 1);
  assert.equal(personasGuardadas("jose"), null);
  await buscarPersonas(servidor({ total: 40, coincidencias }), "mar");
  assert.equal(personasGuardadas("mari"), null, "la lista venía incompleta");
});
