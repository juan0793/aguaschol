import assert from "node:assert/strict";
import test from "node:test";
import { avanzarOla, bordeEn, crearOla, olaQuieta, trazoOla } from "./olaBorde.js";

const correr = (ola, segundos) => {
  for (let t = 0; t < segundos; t += 1 / 60) avanzarOla(ola, 1 / 60);
  return ola;
};
const recorrer = (ola) => {
  const cuadros = [];
  while (!olaQuieta(ola) && cuadros.length < 240) cuadros.push([...avanzarOla(ola, 1 / 60).xs]);
  return cuadros;
};

test("al abrir, arriba va adelante y abajo lo sigue", () => {
  const { xs } = correr(crearOla({ alto: 800, desde: 72, hasta: 264 }), 0.1);
  assert.ok(xs[0] > xs[5] && xs[5] > xs[9]);
});

test("abre con un rebote corto y se asienta en menos de 0.8 s", () => {
  const ola = crearOla({ alto: 800, desde: 72, hasta: 264 });
  const cuadros = recorrer(ola);
  const maximo = Math.max(...cuadros.flat());
  assert.ok(maximo > 270 && maximo < 290, `máximo ${maximo}`);
  assert.ok(cuadros.length < 48, `${cuadros.length} cuadros`);
  assert.ok(ola.xs.every((x) => Math.abs(x - 264) < 0.4));
});

test("al contraer no muerde los íconos", () => {
  const minimo = Math.min(...recorrer(crearOla({ alto: 800, desde: 264, hasta: 72 })).flat());
  assert.ok(minimo > 64, `mínimo ${minimo}`);
});

test("si se toca a media animación sigue desde donde iba", () => {
  const abriendo = correr(crearOla({ alto: 800, desde: 72, hasta: 264 }), 0.12);
  const vuelta = crearOla({ alto: 800, desde: 264, hasta: 72, anterior: abriendo });
  assert.deepEqual(vuelta.xs, abriendo.xs);
  recorrer(vuelta);
  assert.ok(vuelta.xs.every((x) => Math.abs(x - 72) < 0.4));
});

test("el trazo es un contorno cerrado sin números rotos, también desde cero", () => {
  for (const desde of [0, 72]) {
    const ola = crearOla({ alto: 800, desde, hasta: 300 });
    const inicio = trazoOla(ola);
    correr(ola, 0.1);
    for (const d of [inicio, trazoOla(ola)]) {
      assert.match(d, /^M0 0H.*H0Z$/);
      assert.doesNotMatch(d, /NaN|undefined|Infinity/);
    }
  }
});

test("bordeEn devuelve el filo a esa altura", () => {
  assert.equal(bordeEn(crearOla({ alto: 800, desde: 72, hasta: 264 }), 34), 72);
});
