import assert from "node:assert/strict";
import test from "node:test";
import { armarCiclosSolar, cicloSolar, franjaSolar, resumenCiclos, versionHasta } from "./solaresFichaRules.js";

test("cicloSolar usa el corte, el ciclo en curso o el mes", () => {
  const cortes = ["2026-10-25", "2026-11-25"];
  assert.equal(cicloSolar("2026-11-10", cortes, "2026-12-10").clave, "2026-11-25");
  assert.equal(cicloSolar("2026-11-10", cortes, "2026-12-10").inicio, "2026-10-26");
  const actual = cicloSolar("2026-12-05", cortes, "2026-12-10");
  assert.equal(actual.cerrado, false);
  assert.equal(actual.inicio, "2026-11-26");
  const mes = cicloSolar("2026-06-14", cortes, "2026-12-10");
  assert.deepEqual([mes.clave, mes.fin, mes.cerrado, mes.etiqueta], ["2026-06", "2026-06-30", true, "jun 2026"]);
  assert.equal(cicloSolar("2026-12-03", [], "2026-12-10").etiqueta, "dic 2026 (en curso)");
});

test("versionHasta elige la copia más reciente hasta el cierre", () => {
  const versiones = [{ codigo_lote: "A", fecha: "2026-09-02" }, { codigo_lote: "B", fecha: "2026-10-01" }, { codigo_lote: "C", fecha: "2026-11-03" }];
  assert.equal(versionHasta(versiones, "2026-10-31").codigo_lote, "B");
  assert.equal(versionHasta(versiones, "2026-08-31"), null);
});

test("armarCiclosSolar junta facturas sin entregar, lotes del barrio y la deuda de cada ciclo", () => {
  const solar = {
    barrio_codigo: "56",
    cuentas: [{ abonado: "15041" }],
    saldo: { capital: 600, mora: 400, total: 1000 },
    entregas: [
      { id: 1, fecha: "2026-12-09", tecnico: "Oscar", motivo: "SOLAR_BALDIO", observacion: "Solar baldio", estado: "PENDIENTE", detecta: "motivo", lote_id: 9 },
      { id: 2, fecha: "2026-10-30", tecnico: "Oscar", motivo: "NO_LOCALIZADO", observacion: "", estado: "PENDIENTE", detecta: "", lote_id: 7 }
    ]
  };
  const lotes = [
    { id: 7, fecha: "2026-10-30", estado: "CERRADO", tecnico: "Oscar" },
    { id: 8, fecha: "2026-11-20", estado: "CERRADO", tecnico: "Karen" },
    { id: 9, fecha: "2026-12-09", estado: "CERRADO", tecnico: "Oscar" }
  ];
  const versiones = [{ codigo_lote: "OCT", fecha: "2026-10-02" }, { codigo_lote: "NOV", fecha: "2026-11-04" }];
  const saldos = { OCT: new Map([["15041", { capital: 500, mora: 300, total: 800 }]]), NOV: new Map([["15041", { capital: 550, mora: 350, total: 900 }]]) };
  const ciclos = armarCiclosSolar({ solar, lotes, versiones, abonados: ["15041"], saldosDe: (version) => saldos[version.codigo_lote], hoy: "2026-12-10" });
  assert.deepEqual(ciclos.map((ciclo) => ciclo.clave), ["2026-10", "2026-11", "2026-12"]);
  assert.deepEqual(ciclos.map((ciclo) => ciclo.estado), ["SOBRANTE", "ENTREGADA", "SOBRANTE"]);
  assert.deepEqual(ciclos.map((ciclo) => ciclo.tecnico), ["Oscar", "Karen", "Oscar"]);
  assert.deepEqual(ciclos.map((ciclo) => ciclo.deuda?.total), [800, 900, 1000]);
  assert.deepEqual(ciclos.map((ciclo) => ciclo.aumento), [null, 100, 100]);
  assert.equal(ciclos[2].padron, "vigente");
  const resumen = resumenCiclos(ciclos);
  assert.equal(resumen.sin_entregar, 2);
  assert.equal(resumen.como_solar, 1);
  assert.equal(resumen.crecimiento, 200);
});

test("armarCiclosSolar deja sin monto el ciclo sin copia del padrón y se queda con los últimos", () => {
  const solar = { barrio_codigo: "", cuentas: [{ abonado: "1" }], saldo: { capital: 1, mora: 0, total: 1 }, entregas: [] };
  const lotes = Array.from({ length: 15 }, (_, indice) => ({ id: indice, fecha: `2025-${String((indice % 12) + 1).padStart(2, "0")}-10`, estado: "CERRADO" }));
  const ciclos = armarCiclosSolar({ solar, lotes, hoy: "2026-12-10", maximo: 4 });
  assert.equal(ciclos.length, 4);
  assert.equal(ciclos[0].deuda, null);
  assert.equal(ciclos.at(-1).en_curso, true);
});

test("la franja de la lista tiene un ciclo por mes aunque el barrio no tenga lote", () => {
  const solar = { barrio_codigo: "56", entregas: [{ id: 1, fecha: "2026-10-27", detecta: true, estado: "PENDIENTE", tecnico: "Técnica" }], cuentas: [] };
  const lotes = [{ id: 9, fecha: "2026-09-12", estado: "CERRADO", tecnico: "Técnico" }, { id: 10, fecha: "2026-12-03", estado: "ABIERTO" }];
  const franja = franjaSolar({ solar, lotes, cortes: [], hoy: "2026-12-10" });
  assert.deepEqual(franja.map((ciclo) => ciclo.mes), ["jul", "ago", "sep", "oct", "nov", "dic"]);
  assert.deepEqual(franja.map((ciclo) => ciclo.estado), ["sin_lote", "sin_lote", "entregada", "sin_entregar", "sin_lote", "en_reparto"]);
  assert.equal(franja[3].como_solar, true);
  assert.equal(franja[5].en_curso, true);
});
