import assert from "node:assert/strict";
import test from "node:test";
import { conValorGuardado, datosPorVerificar, ETAPA_NOMBRES, ETAPA_TONOS, nombreEtapa, pasoDeFicha } from "./etapas.js";

// Las mismas transiciones que manda el servidor en /clandestinos/config.
const T = { draft: ["pending"], pending: ["visit", "discarded"], visit: ["pending", "confirmed", "discarded"], confirmed: ["regularization"], regularization: ["confirmed", "regularized"], regularized: [], discarded: ["pending"] };

test("cada etapa tiene nombre en español y tono", () => {
  for (const estado of Object.keys(T)) {
    assert.ok(ETAPA_NOMBRES[estado]);
    assert.ok(ETAPA_TONOS[estado]);
  }
  assert.equal(nombreEtapa("visit"), "En visita");
  assert.equal(nombreEtapa(""), "Por visitar");
  assert.equal(nombreEtapa("algo_nuevo"), "algo_nuevo");
});

test("la acción nombra lo que de verdad pasa", () => {
  const accion = (estado) => pasoDeFicha(estado, T[estado], true).accion;
  assert.equal(accion("draft"), "Pasar a Por visitar");
  assert.equal(accion("pending"), "Iniciar visita");
  assert.equal(accion("visit"), "Confirmar hallazgo");
  assert.equal(accion("confirmed"), "Pasar a seguimiento");
  assert.equal(accion("regularization"), "Cerrar ficha");
  assert.equal(accion("regularized"), "");
});

test("una descartada no ofrece iniciar la visita ni tiene paso", () => {
  const paso = pasoDeFicha("discarded", T.discarded, false);
  assert.equal(paso.siguiente, "pending");
  assert.equal(paso.accion, "Devolver a Por visitar");
  assert.equal(paso.numero, 0);
  assert.equal(paso.anterior, null);
});

test("el operador ve apagado lo que el servidor le rechaza", () => {
  assert.equal(pasoDeFicha("visit", T.visit, false).soloAdmin, false);
  assert.equal(pasoDeFicha("visit", T.visit, false).anterior, "pending");
  assert.equal(pasoDeFicha("visit", T.visit, false).anteriorSoloAdmin, false);
  assert.equal(pasoDeFicha("confirmed", T.confirmed, false).soloAdmin, true);
  const seguimiento = pasoDeFicha("regularization", T.regularization, false);
  assert.equal(seguimiento.soloAdmin, true);
  assert.equal(seguimiento.anteriorSoloAdmin, true);
  assert.equal(pasoDeFicha("regularization", T.regularization, true).anteriorSoloAdmin, false);
});

test("dice qué falta verificar", () => {
  assert.equal(datosPorVerificar({}).length, 5);
  assert.deepEqual(datosPorVerificar({ situacion_inmueble: "Habitado", uso_suelo: "", conexion_agua: "Si", conexion_alcantarillado: "Por verificar", recoleccion_desechos: "No" }), ["uso del suelo", "alcantarillado"]);
});

test("un valor guardado fuera de la lista se conserva a la vista", () => {
  const usos = ["Residencial", "Comercial"];
  assert.deepEqual(conValorGuardado(usos, "Lote baldío"), ["Residencial", "Comercial", "Lote baldío"]);
  assert.equal(conValorGuardado(usos, "Comercial"), usos);
  assert.equal(conValorGuardado(usos, ""), usos);
  assert.equal(conValorGuardado(usos, "Por verificar"), usos);
});
