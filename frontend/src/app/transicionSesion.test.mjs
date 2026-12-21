import assert from "node:assert/strict";
import test from "node:test";
import { cambiarSesion } from "./transicionSesion.js";

const armar = ({ reducido = false, oculta = false, soporte = true, falla = false } = {}) => {
  const doc = { visibilityState: oculta ? "hidden" : "visible", documentElement: { dataset: {} }, llamadas: 0 };
  if (soporte) doc.startViewTransition = (cambio) => {
    doc.llamadas += 1;
    doc.durante = doc.documentElement.dataset.sesion;
    const listo = cambio();
    return { updateCallbackDone: listo, ready: falla ? Promise.reject(new Error("saltada")) : Promise.resolve(), finished: listo };
  };
  return { doc, view: { matchMedia: () => ({ matches: reducido }), setTimeout: (fn) => setTimeout(fn, 0) } };
};

test("sin soporte, con movimiento reducido u oculta, cambia directo", async () => {
  for (const caso of [{ soporte: false }, { reducido: true }, { oculta: true }]) {
    const entorno = armar(caso);
    let veces = 0;
    await cambiarSesion("entrar", () => { veces += 1; }, entorno);
    assert.equal(veces, 1);
    assert.equal(entorno.doc.llamadas, 0);
  }
});

test("aplica el cambio una vez y limpia la marca, aunque el navegador salte la animación", async () => {
  for (const falla of [false, true]) {
    const entorno = armar({ falla });
    let veces = 0;
    await cambiarSesion("entrar", () => { veces += 1; }, entorno);
    await new Promise((resolve) => setTimeout(resolve, 0));
    assert.equal(veces, 1);
    assert.equal(entorno.doc.durante, "entrar");
    assert.equal(entorno.doc.documentElement.dataset.sesion, undefined);
  }
});

test("un error al dibujar llega a quien llama", async () => {
  await assert.rejects(cambiarSesion("entrar", () => { throw new Error("roto"); }, armar()), /roto/);
});
