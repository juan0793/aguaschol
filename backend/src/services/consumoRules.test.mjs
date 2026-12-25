import test from "node:test";
import assert from "node:assert/strict";
import { consultaDe, crearContador, momentoHonduras, pantallaDe, rangoConsumo } from "./consumoRules.js";
import { getConsumo } from "./consumoService.js";

test("la pantalla sale de la app; sin ella, de la dirección", () => {
  assert.equal(pantallaDe("dashboard", "/api/entregas/avance-mes"), "dashboard");
  assert.equal(pantallaDe("inventada", "/api/entregas/avance-mes"), "entregas");
  assert.equal(pantallaDe(undefined, "/api/entregas/reclamos/version"), "reclamos");
  assert.equal(pantallaDe(undefined, "/api/map-tiles/16/1/2.png"), "mapas");
  assert.equal(pantallaDe(undefined, "/uploads/foto.jpg"), "fotos");
  assert.equal(pantallaDe(undefined, "/api/wp-login.php"), "otra");
});

test("la consulta se guarda sin claves ni números", () => {
  assert.equal(consultaDe({ metodo: "GET", url: "/api/claves/search/03-21-01-03?x=1", ruta: "/search/:clave" }), "GET /claves/search/:clave");
  assert.equal(consultaDe({ metodo: "GET", url: "/api/clandestinos/fichas/1830", ruta: "/fichas/:id" }), "GET /clandestinos/fichas/:id");
  assert.equal(consultaDe({ metodo: "GET", url: "/api/pozos", ruta: "/" }), "GET /pozos");
  assert.equal(consultaDe({ metodo: "GET", url: "/api/map-tiles/16/17000/30000.png", ruta: "/api/map-tiles/:z/:x/:y.png" }), "GET /map-tiles/:z/:x/:y.png");
  assert.equal(consultaDe({ metodo: "GET", url: "/planos-pdf/centro-03.pdf", ruta: undefined }), "GET /planos-pdf/:archivo");
  // Sin ruta (401, 404 o un robot probando direcciones) no se guarda nada de lo que pidió.
  assert.equal(consultaDe({ metodo: "GET", url: "/api/secreto/03-21-01-03", ruta: undefined }), "");
});

test("el contador junta lo igual, se vacía y recupera lo que no se pudo guardar", () => {
  const contador = crearContador();
  const base = { dia: "2026-12-25", hora: 9, usuario: 5, rol: "operator", pantalla: "map", consulta: "GET /map-points" };
  contador.anotar({ ...base, ms: 10, bytes: 1000 });
  contador.anotar({ ...base, ms: 30, bytes: 500 });
  contador.anotar({ ...base, usuario: 0, rol: "", pantalla: "mapas", consulta: "", ms: 1, bytes: 9 });
  assert.equal(contador.pendientes(), 3);
  const lote = contador.vaciar();
  assert.equal(contador.pendientes(), 0);
  assert.deepEqual(lote.uso[0], { dia: "2026-12-25", hora: 9, usuario: 5, rol: "operator", pantalla: "map", peticiones: 2, ms: 40, bytes: 1500 });
  assert.deepEqual(lote.consultas, [{ dia: "2026-12-25", consulta: "GET /map-points", peticiones: 2, ms: 40, bytes: 1500, max_ms: 30 }]);
  contador.anotar({ ...base, ms: 5, bytes: 1 });
  contador.devolver(lote);
  const otra = contador.vaciar();
  assert.equal(otra.uso.find((fila) => fila.usuario === 5).peticiones, 3);
  assert.equal(otra.consultas[0].max_ms, 30);
});

test("con la base caída el contador deja de crecer", () => {
  const contador = crearContador(3);
  for (let n = 0; n < 50; n += 1) contador.anotar({ dia: "2026-12-25", hora: 1, usuario: n, pantalla: "map", ms: 1, bytes: 1 });
  assert.equal(contador.pendientes(), 3);
});

test("el periodo se cuenta en hora de Honduras y se compara con el anterior hasta la misma hora", () => {
  const ahora = Date.parse("2026-12-25T02:30:00Z"); // 24 dic, 8:30 p. m.
  assert.deepEqual(momentoHonduras(ahora), { dia: "2026-12-24", hora: 20 });
  assert.deepEqual(rangoConsumo({ desde: "2026-12-18", hasta: "2026-12-24" }, ahora), {
    desde: "2026-12-18", hasta: "2026-12-24", por: "dia", previo: { desde: "2026-12-11", hasta: "2026-12-17", hasta_hora: 20 } });
  assert.equal(rangoConsumo({ desde: "2026-12-24", hasta: "2026-12-24" }, ahora).por, "hora");
  assert.equal(rangoConsumo({ desde: "2026-12-01", hasta: "2026-12-10" }, ahora).previo.hasta_hora, 23);
  // Fechas futuras, al revés o de hace años no se salen de lo guardado.
  assert.deepEqual([rangoConsumo({ desde: "2027-01-05", hasta: "2027-02-01" }, ahora).desde, rangoConsumo({ desde: "2020-01-01" }, ahora).desde], ["2026-12-24", "2026-09-25"]);
});

test("solo administración ve el consumo; probando otro perfil tampoco", async () => {
  for (const user of [{ id: 2, role: "operator" }, { id: 3, role: "gerente" }, { id: 1, role: "admin", preview: {} }]) {
    await assert.rejects(() => getConsumo({}, user), (error) => error.status === 403);
  }
  assert.deepEqual((await getConsumo({}, { id: 1, role: "admin" })).celdas, []);
});
