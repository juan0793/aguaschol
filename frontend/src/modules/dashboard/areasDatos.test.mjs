import assert from "node:assert/strict";
import test from "node:test";
import { armarAreas, juntarPendientes, saludo, serieConSaldo } from "./areasDatos.js";

const ahora = new Date("2026-12-21T16:00:00Z");
const una = (areas, key) => areas.find((area) => area.key === key);

test("sin datos, cada área queda por llenar y sin nivel", () => {
  for (const area of armarAreas({ ahora })) assert.deepEqual([area.listo, area.cifra, area.nivel], [false, null, null]);
});

test("la cifra es lo que falta y el nivel, lo terminado", () => {
  const areas = armarAreas({
    ahora,
    avance: { total: 76, entregados: 41, facturas: 15604, hoy: { abiertos: 4 } },
    reclamos: { resumen: { sin_respuesta: 3, respondido: 5, cerrado_ciclo: 4, mas_antiguo_sin_respuesta: "2026-12-16T15:00:00Z" } },
    fuentes: {
      fichas: { counts: { pending: 10, visit: 3, confirmed: 5, regularized: 6, discarded: 9 }, vencidasPorEtapa: { pending: 2, confirmed: 1 } },
      banco: { counts: { clandestino: 300, sin_determinar: 72, registrado: 4 } },
      inspecciones: { asignadas: 3, en_proceso: 1, seguimiento: 2, finalizadas_mes: 6, bandeja: [{ antiguedad_dias: 18 }, { antiguedad_dias: 7 }] }
    },
    cartera: { deudores: 19106, criticos: 12925, cuentas: 25158 }
  });
  const entregas = una(areas, "entregas");
  assert.deepEqual([entregas.cifra, entregas.avance, entregas.nota], [35, "53 % entregado", "4 lotes en la calle ahora"]);
  const reclamos = una(areas, "reclamos");
  assert.deepEqual([reclamos.cifra, reclamos.nivel, reclamos.alerta], [3, 0.75, "Uno lleva 5 días esperando"]);
  const clandestinos = una(areas, "clandestinos");
  assert.deepEqual([clandestinos.cifra, clandestinos.nivel, clandestinos.alerta, clandestinos.nota], [18, 0.25, "3 con plazo vencido", "372 candidatos en el banco"]);
  const inspecciones = una(areas, "inspecciones");
  assert.deepEqual([inspecciones.cifra, inspecciones.nivel, inspecciones.alerta], [6, 0.5, "1 con más de 7 días"]);
  assert.equal(una(areas, "cobranza").avance, "24 % al día");
});

test("lo terminado se dice completo y no se redondea a 100 %", () => {
  const con = (entregados) => una(armarAreas({ avance: { total: 300, entregados, facturas: 0, hoy: {} } }), "entregas").avance;
  assert.equal(con(299), "99 % entregado");
  assert.equal(con(300), "Ciclo completo");
});

test("los pendientes van por gravedad y no repiten las fichas vencidas", () => {
  const lista = juntarPendientes({
    cuellos: [{ key: "banco", grado: 2, texto: "b", accion: "Repartir", destino: {} }, { key: "fichas", grado: 3, texto: "f", accion: "Ver fichas", destino: {} }],
    avisos: [{ key: "a", title: "Fichas con plazo crítico", filter: "alerts", severidad: 1 }, { key: "c", title: "Fichas sin foto", severidad: 2, count: 36 }, { key: "j", title: "Jornada activa", severidad: 3 }]
  });
  assert.deepEqual(lista.map((item) => item.key), ["op-fichas", "op-banco", "av-c"]);
});

test("el saludo usa la hora de Honduras y el primer nombre", () => {
  assert.equal(saludo("juan pérez", new Date("2026-12-21T17:59:00Z")), "Buenos días, Juan");
  assert.equal(saludo("Ana", new Date("2026-12-21T18:00:00Z")), "Buenas tardes, Ana");
  assert.equal(saludo("", new Date("2026-12-22T03:00:00Z")), "Buenas noches");
});

test("un corte sin saldos no aplasta la gráfica", () => {
  const punto = (codigo, total) => ({ corte: { codigo, datos: { global: { total } } }, valor: total });
  assert.deepEqual(serieConSaldo([punto("a", 0), punto("b", 90), punto("c", 0), punto("d", 95)]).map((p) => [p.corte.codigo, p.valor]), [["b", 90], ["c", null], ["d", 95]]);
});
