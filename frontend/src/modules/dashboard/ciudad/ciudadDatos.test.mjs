import test from "node:test";
import assert from "node:assert/strict";
import { areasDe, armarBarrios, armarVista, cambioDe, codigoBarrio, cortesDeCiudad, leerCiudad, lempiras, nombreBarrio, ritmoDeCobro } from "./ciudadDatos.js";

const fila = (codigo, nombre, total, cuentas = 100) => ({ codigo, nombre, total: total * 100, cuentas, mora: cuentas / 2 });
const corte = (fecha, ...barrios) => ({ codigo: fecha, fecha, datos: { global: { total: barrios.reduce((s, b) => s + b.total, 0) }, barrios } });
const soloTotal = (dia, millones) => ({ dia, total: millones * 1e6, barrios: [] });

test("los cortes quedan de viejo a nuevo, uno por día y sin los que no traen saldos", () => {
  const cortes = cortesDeCiudad([
    corte("2026-12-21T14:00:00Z", fila("24", "BO. LA LIBERTAD", 90)),
    corte("2026-12-14T20:00:00Z", fila("24", "BO. LA LIBERTAD", 100)),
    corte("2026-12-14T14:00:00Z", fila("24", "BO. LA LIBERTAD", 999)),
    corte("2026-12-01T14:00:00Z", fila("24", "BO. LA LIBERTAD", 0)),
    { codigo: "x", fecha: "2026-11-01T14:00:00Z", datos: null }
  ]);
  assert.deepEqual(cortes.map((c) => [c.dia, c.total]), [["2026-12-14", 100], ["2026-12-21", 90]]);
  assert.deepEqual(cortesDeCiudad(), []);
});

test("dos nombres con el mismo código son un barrio, y se conoce el que no está en el plano", () => {
  const cortes = cortesDeCiudad([corte("2026-12-21T14:00:00Z", fila("22", "BO. CABAÑAS", 50, 900), fila("22", "BO.CABAÑAS", 5, 3), fila("113", "RESIDENCIAL MONTELIMAR", 10))]);
  const barrios = armarBarrios({ cortes, areas: new Map([["22", 4]]) });
  assert.equal(barrios.length, 2);
  assert.deepEqual([barrios[0].nombre, barrios[0].padron, barrios[0].saldos[0], barrios[0].cuentas[0], barrios[0].ancho], ["Cabañas", "BO. CABAÑAS", 55, 903, 4]);
  assert.equal(barrios[1].ancho, 0);
});

test("el cambio no se calcula cuando el barrio se reclasificó", () => {
  const barrio = { saldos: [100, 80, 500, null], cuentas: [200, 205, 400, 0] };
  assert.equal(cambioDe(barrio, 1), -20);
  assert.equal(cambioDe(barrio, 2), null);
  assert.equal(cambioDe(barrio, 3), null);
  assert.equal(cambioDe(barrio, 0), null);
});

test("junta fichas, reclamos e inspecciones atrasadas por barrio, lo más viejo primero", () => {
  const barrios = armarBarrios({
    fichas: [{ codigo: "14", barrio: "Barrio El Centro", dias: 141 }, { codigo: "14", barrio: "Barrio El Centro", dias: 3 }],
    reclamos: [{ id: 5, estado: "SIN_RESPUESTA", barrio_codigo: "14", created_at: "2026-12-01T15:00:00Z" }, { id: 6, estado: "RESPONDIDO", barrio_codigo: "14", created_at: "2026-12-01T15:00:00Z" }, { id: 7, estado: "SIN_RESPUESTA", created_at: "2026-12-20T15:00:00Z" }],
    inspecciones: [{ id: 9, estado: "ASIGNADA", clave_catastral: "44-01-02", antiguedad_dias: 35 }, { id: 8, estado: "ASIGNADA", clave_catastral: "44-01-02", antiguedad_dias: 7 }],
    ahora: new Date("2026-12-23T15:00:00Z")
  });
  const centro = barrios.find((b) => b.k === "14");
  assert.deepEqual(centro.pendientes.map((p) => [p.texto, p.dias]), [["2 fichas vencidas", 141], ["Reclamo sin responder", 22]]);
  assert.equal(centro.pendientes[0].destino.barrio, "Barrio El Centro");
  assert.equal(barrios.find((b) => b.k === "44").pendientes.length, 1);
  assert.equal(barrios.find((b) => b.k === "n:Sin barrio").pendientes[0].dias, 3);
  assert.match(leerCiudad({ vista: "pendientes", t: 0, cortes: [], barrios }).titulo, /^2 fichas vencidas\. La más antigua, por 141 días hábiles\.$/);
});

test("sin respuesta no se dice que no hay nada atrasado", () => {
  const leer = (extra) => leerCiudad({ vista: "pendientes", t: 0, cortes: [], barrios: [], ...extra }).titulo;
  assert.equal(leer({ consultando: true }), "Buscando lo atrasado…");
  assert.equal(leer({ sinRespuesta: ["Fichas"] }), "No se pudo revisar todo lo atrasado.");
  assert.equal(leer({}), "Nada atrasado en los barrios.");
});

test("compara el mes con el anterior a los mismos días del salto de la facturación", () => {
  const cortes = [soloTotal("2026-11-04", 231), soloTotal("2026-11-13", 240), soloTotal("2026-11-20", 239), soloTotal("2026-12-01", 233.5), soloTotal("2026-12-04", 237.3), soloTotal("2026-12-14", 235.7), soloTotal("2026-12-21", 233.6)];
  const { ahora, antes, lectura } = ritmoDeCobro(cortes);
  assert.deepEqual([ahora.dias, antes.dias, lectura], [17, 18, "lento"]);
  const { titulo, detalle } = leerCiudad({ vista: "movimiento", t: 6, cortes, barrios: [] });
  assert.equal(titulo, "La mora bajó L 2.1 M, pero diciembre va más lento que noviembre.");
  assert.match(detalle, /^Desde el 4 de diciembre bajó L 3\.7 M en 17 días\. En noviembre fueron L 6\.5 M en 18 días\.$/);
  assert.equal(ritmoDeCobro(cortes.slice(0, 5)), null);
  assert.equal(ritmoDeCobro([]), null);
});

test("lo que falta por entregar va en rojo solo cuando ya es la excepción", () => {
  const reparto = (...estados) => armarBarrios({ avance: { barrios: estados.map((estado, i) => ({ codigo: String(i + 1), nombre: `B${i}`, responsable_id: 1, responsable_nombre: "Ana Díaz", estado, entregadas: 10, claves: 20 })) } });
  const color = (barrios) => armarVista({ vista: "entregas", t: 0, barrios }).forma(barrios.at(-1))[1];
  assert.notDeepEqual(color(reparto("pendiente", "pendiente", "pendiente")), color(reparto("entregado", "entregado", "pendiente")));
  const barrios = reparto("entregado", "entregado", "pendiente");
  const { titulo } = leerCiudad({ vista: "entregas", t: 0, cortes: [], barrios, avance: { barrios: [], desde: "2026-12-03" }, tecnico: 1 });
  assert.equal(titulo, "A Ana le falta B2.");
});

test("nombres, códigos, montos y áreas", () => {
  assert.deepEqual(["BO.  SAN  JUAN BOSCO", "BO.LAS COLINAS", "Barrio El Centro", "COL. LAS ACACIAS II", "BO. SANTA LUCIA", "BO. GRACIAS A DIOS"].map(nombreBarrio), ["San Juan Bosco", "Las Colinas", "El Centro", "Las Acacias II", "Santa Lucía", "Gracias a Dios"]);
  assert.deepEqual(["1", "01", "113", "0", "", null, "GPS"].map(codigoBarrio), ["01", "01", "113", "", "", "", ""]);
  assert.deepEqual([lempiras(-2080000), lempiras(96400), lempiras(999960), lempiras(120)], ["L 2.1 M", "L 96,000", "L 1.0 M", "L 120"]);
  assert.equal(areasDe([["01", [[0, 0], [100, 0], [100, 100], [0, 100]]], ["", [[0, 0], [1, 0], [1, 1]]]]).get("01"), 1);
});
