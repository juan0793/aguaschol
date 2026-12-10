import test from "node:test";
import assert from "node:assert/strict";
import { descripcionSolar, filaCiclo, tomadoComoBaldio, tomadoCorto, totalesElegidos, ubicacionPartes } from "./solaresFicha.js";

const solar = {
  clave: "56-05-02-99", abonado: "15041", nombre: "PENDIENTE", barrio: "COL. JULIO MIDENCE", certeza: "confirmado",
  cuentas: [{ abonado: "15041" }], saldo: { capital: 50751.2, mora: 86060.6, total: 136811.8 },
  entregas: [
    { detecta: "motivo", fecha: "2026-12-09", tecnico: "Oscar Ivan", observacion: "Solar baldio" },
    { detecta: "", fecha: "2026-11-20", tecnico: "Oscar Ivan", observacion: "" }
  ],
  campo: [], manual: null
};

test("dice cómo se tomó como baldío, completo y en una línea", () => {
  const renglones = tomadoComoBaldio(solar);
  assert.equal(renglones.length, 1);
  assert.match(renglones[0], /motivo «Solar baldío» 1 vez \(última 09\/12\/2026, Oscar Ivan\)/);
  assert.equal(tomadoCorto(solar), "Motivo «Solar baldío» (Oscar Ivan, 09/12/2026)");
  assert.equal(tomadoCorto({ entregas: [{ detecta: "texto" }], campo: [{ fecha: "2026-10-14" }] }), "Observación del técnico · Campo (14/10/2026)");
  assert.deepEqual(descripcionSolar(solar), { nombre: "PENDIENTE", cuenta: "Abonado 15041", observacion: "«Solar baldio»" });
});

test("la fila del ciclo pone la factura, el técnico y el motivo", () => {
  const sin = filaCiclo({ estado: "SOBRANTE", tecnico: "Oscar Ivan", fecha: "2026-12-09", documentos: [{ motivo: "SOLAR_BALDIO", observacion: "Solar baldio", detecta: "motivo" }] });
  assert.deepEqual([sin.factura, sin.tecnico, sin.detalle, sin.como_solar], ["Sin entregar", "Oscar Ivan", "Solar baldío · «Solar baldio»", true]);
  const entregada = filaCiclo({ estado: "ENTREGADA", tecnico: "Karen", documentos: [] });
  assert.equal(entregada.factura, "Entregada");
  assert.equal(filaCiclo({ estado: "SIN_LOTE", documentos: [] }).tecnico, "—");
});

test("ubicación y totales de los elegidos", () => {
  assert.deepEqual(ubicacionPartes({ lat: 13.3, lng: -87.19, fuente: "sig_lote", aproximada: true, predio: "56-05-02" }), { coordenadas: "13.300000, -87.190000", fuente: "Lote del SIG (aproximada, por el predio 56-05-02)" });
  assert.equal(ubicacionPartes(null).coordenadas, "Sin coordenadas");
  assert.deepEqual(totalesElegidos([solar, { certeza: "por_revisar", saldo: { capital: 1, mora: 1, total: 2 } }]), { n: 2, capital: 50752.2, mora: 86061.6, total: 136813.8, confirmados: 1 });
});

test("facturas no entregadas de los solares, la más reciente primero, con su resumen", async () => {
  const { facturasDeSolares, resumenFacturas } = await import("./solaresFicha.js");
  const lista = [
    { llave: "a", clave: "56-05-02-99", entregas: [{ id: 1, fecha: "2026-12-09", tecnico: "Oscar", detecta: "motivo" }, { id: 2, fecha: "2026-10-30", tecnico: "Oscar", detecta: "" }] },
    { llave: "b", clave: "56-05-07-99", entregas: [{ id: 3, fecha: "2026-11-20", tecnico: "Karen", detecta: "texto" }] }
  ];
  const filas = facturasDeSolares(lista);
  assert.deepEqual(filas.map((fila) => fila.id), [1, 3, 2]);
  assert.equal(filas[1].solar.clave, "56-05-07-99");
  const resumen = resumenFacturas(filas);
  assert.deepEqual([resumen.n, resumen.como_solar, resumen.solares, resumen.desde, resumen.hasta], [3, 2, 2, "2026-10-30", "2026-12-09"]);
  assert.deepEqual(resumen.por_tecnico.map((fila) => [fila.tecnico, fila.n]), [["Oscar", 2], ["Karen", 1]]);
});
