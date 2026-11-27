import assert from "node:assert/strict";
import test from "node:test";
import { ayudaGpsInspeccion, coordenadasDeTexto } from "./inspeccionGps.js";

const SAFARI = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.2 Mobile/15E148 Safari/604.1";
const CHROME_IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 26_2_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/158.0 Mobile/15E148 Safari/604.1";
const ANDROID = "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0 Mobile Safari/537.36";

test("lee coordenadas escritas o pegadas de un mapa", () => {
  assert.deepEqual(coordenadasDeTexto("13.3012, -87.1934"), { latitude: 13.3012, longitude: -87.1934 });
  assert.deepEqual(coordenadasDeTexto(" 13.3012 -87.1934 "), { latitude: 13.3012, longitude: -87.1934 });
  assert.deepEqual(coordenadasDeTexto("13.3012,-87.1934"), { latitude: 13.3012, longitude: -87.1934 });
  assert.deepEqual(coordenadasDeTexto("13,3012; -87,1934"), { latitude: 13.3012, longitude: -87.1934 });
});

test("rechaza coordenadas incompletas o fuera de rango", () => {
  assert.equal(coordenadasDeTexto(""), null);
  assert.equal(coordenadasDeTexto("13.3012"), null);
  assert.equal(coordenadasDeTexto("abc, def"), null);
  assert.equal(coordenadasDeTexto("95, -87"), null);
  assert.equal(coordenadasDeTexto("13, -190"), null);
});

test("el permiso bloqueado explica la ruta de Ajustes según el navegador del iPhone", () => {
  assert.match(ayudaGpsInspeccion({ code: 1 }, { userAgent: SAFARI }), /Sitios web de Safari/);
  assert.match(ayudaGpsInspeccion({ code: 1 }, { userAgent: CHROME_IOS }), /Ajustes > Chrome > Ubicación/);
  assert.doesNotMatch(ayudaGpsInspeccion({ code: 1 }, { userAgent: ANDROID }), /iPhone/);
  assert.match(ayudaGpsInspeccion({ code: 3 }, { userAgent: SAFARI }), /tardó demasiado/);
  assert.match(ayudaGpsInspeccion({ code: 2 }, { userAgent: SAFARI }), /no pudo calcular/);
  assert.match(ayudaGpsInspeccion(null, { disponible: false, userAgent: SAFARI }), /https/);
});
