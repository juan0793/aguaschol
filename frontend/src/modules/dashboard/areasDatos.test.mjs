import assert from "node:assert/strict";
import test from "node:test";
import { juntarPendientes, serieConSaldo } from "./areasDatos.js";

test("los pendientes van por gravedad y no repiten las fichas vencidas", () => {
  const lista = juntarPendientes({
    cuellos: [{ key: "banco", grado: 2, texto: "b", accion: "Repartir", destino: {} }, { key: "fichas", grado: 3, texto: "f", accion: "Ver fichas", destino: {} }],
    avisos: [{ key: "a", title: "Fichas con plazo crítico", filter: "alerts", severidad: 1 }, { key: "c", title: "Fichas sin foto", severidad: 2, count: 36 }, { key: "j", title: "Jornada activa", severidad: 3 }]
  });
  assert.deepEqual(lista.map((item) => item.key), ["op-fichas", "op-banco", "av-c"]);
});

test("un corte sin saldos no aplasta la gráfica", () => {
  const punto = (codigo, total) => ({ corte: { codigo, datos: { global: { total } } }, valor: total });
  assert.deepEqual(serieConSaldo([punto("a", 0), punto("b", 90), punto("c", 0), punto("d", 95)]).map((p) => [p.corte.codigo, p.valor]), [["b", 90], ["c", null], ["d", 95]]);
});
