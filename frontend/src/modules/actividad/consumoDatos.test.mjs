import test from "node:test";
import assert from "node:assert/strict";
import { avisoConsulta, cambio, pantallasConsumo, porciento, resumenConsumo, textoBytes, textoTiempo } from "./consumoDatos.js";

const fila = (id, rol, bytes, extra = {}) => ({ id, rol, t: "2026-12-24", peticiones: 1, ms: 10, bytes, ...extra });

test("suma por departamento y ordena a las personas", () => {
  const { total, departamentos, orden } = resumenConsumo({
    personas: [{ id: 5, nombre: "Sindy" }, { id: 8, nombre: "Elmer" }],
    celdas: [fila(5, "operator", 100), fila(8, "validadora_campo", 300), fila(1, "admin", 900), fila(0, "", 50), fila(5, "operator", 20)]
  });
  assert.equal(total.bytes, 1370);
  assert.deepEqual(departamentos.map(({ clave, bytes }) => [clave, bytes]), [["campo", 420], ["administracion", 900], ["nadie", 50]]);
  assert.deepEqual(departamentos[0].personas.map(({ nombre, bytes }) => [nombre, bytes]), [["Elmer", 300], ["Sindy", 120]]);
  assert.equal(departamentos[1].personas[0].nombre, "Usuario eliminado");
  assert.equal(orden[0].clave, "administracion");
});

test("las pantallas dicen qué departamento las usa y siguen el filtro", () => {
  const filas = [fila(5, "operator", 100, { pantalla: "map" }), fila(1, "admin", 400, { pantalla: "map" }), fila(1, "admin", 90, { pantalla: "dashboard" })];
  const todas = pantallasConsumo(filas);
  assert.deepEqual(todas.map(({ nombre, bytes }) => [nombre, bytes]), [["Puntos GPS", 500], ["Tablero", 90]]);
  assert.deepEqual([...todas[0].partes], [["campo", 100], ["administracion", 400]]);
  assert.deepEqual(pantallasConsumo(filas, "bytes", { depto: "campo" }).map(({ bytes }) => bytes), [100]);
  assert.deepEqual(pantallasConsumo(filas, "peticiones", { persona: "administracion|1" }).length, 2);
});

test("señala dónde se puede ahorrar", () => {
  assert.equal(avisoConsulta({ peticiones: 10, bytes: 5_000_000, ms: 100 }, 1000), "Pesa 500 KB cada vez");
  assert.equal(avisoConsulta({ peticiones: 2, bytes: 100, ms: 3000 }, 1000), "Tarda 1.5 s cada vez");
  assert.equal(avisoConsulta({ peticiones: 900, bytes: 100, ms: 900 }, 3000), "Se repite mucho");
  assert.equal(avisoConsulta({ peticiones: 90, bytes: 100, ms: 90 }, 100), "");
});

test("cifras legibles", () => {
  assert.deepEqual([textoBytes(340), textoBytes(470_000), textoBytes(12_400_000), textoBytes(1_250_000_000)], ["340 B", "470 KB", "12 MB", "1.3 GB"]);
  assert.deepEqual([textoTiempo(320), textoTiempo(4200), textoTiempo(192_000), textoTiempo(4_800_000)], ["320 ms", "4.2 s", "3 min 12 s", "1 h 20 min"]);
  assert.deepEqual([porciento(1, 1000), porciento(62, 100), porciento(0, 10)], ["< 1 %", "62 %", "0 %"]);
  assert.deepEqual([cambio(112, 100).texto, cambio(50, 100).texto, cambio(100, 100).texto, cambio(5, 0)], ["12 % más que", "50 % menos que", "igual que", null]);
});
