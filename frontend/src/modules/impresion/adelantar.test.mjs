import assert from "node:assert/strict";
import test from "node:test";
import { adelantarImpresion, esBotonDeHoja } from "./adelantar.js";

const boton = (texto) => ({ target: { closest: () => ({ getAttribute: () => "", title: "", textContent: texto }) } });
const pagina = () => {
  const oyentes = new Map();
  return { addEventListener: (t, f) => oyentes.set(t, f), removeEventListener: (t) => oyentes.delete(t), tocar: (texto) => oyentes.get("pointerover")?.(boton(texto)), oyentes };
};

test("reconoce los botones que sacan una hoja", () => {
  ["Imprimir", "Guardar PDF", "Imprimir 3 fichas", "Descargar"].forEach((texto) => assert.ok(esBotonDeHoja(texto), texto));
  ["Guardar", "Marcar impresas", "Buscar"].forEach((texto) => assert.ok(!esBotonDeHoja(texto), texto));
});

test("prepara una sola vez y no con cualquier botón", () => {
  let veces = 0; const p = pagina();
  adelantarImpresion(p, () => { veces += 1; });
  p.tocar("Buscar"); assert.equal(veces, 0);
  p.tocar("Imprimir"); p.tocar("Imprimir"); assert.equal(veces, 1);
});

test("si no se pudo bajar, el siguiente botón lo intenta otra vez", async () => {
  let veces = 0; const p = pagina();
  adelantarImpresion(p, () => { veces += 1; return veces === 1 ? Promise.reject(new Error("sin red")) : null; });
  p.tocar("Imprimir"); await new Promise((r) => setTimeout(r)); p.tocar("Guardar PDF");
  assert.equal(veces, 2);
});
