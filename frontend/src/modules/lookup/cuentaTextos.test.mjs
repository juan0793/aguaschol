import test from "node:test";
import assert from "node:assert/strict";
import { estadoSaldo, llaveBusqueda, montoTexto, partesMonto, reparto, sePuedeBuscar, textoFactura } from "./cuentaTextos.js";

test("el monto se parte en entero y centavos", () => {
  assert.deepEqual(partesMonto(1353), { negativo: false, entero: "1,353", centavos: "00" });
  assert.deepEqual(partesMonto(-0.4), { negativo: true, entero: "0", centavos: "40" });
  assert.equal(partesMonto(null), null);
  assert.equal(montoTexto(19.8), "L 19.80");
  assert.equal(montoTexto(-12), "− L 12.00");
});

test("el saldo dice si hay deuda y cuánto es capital", () => {
  assert.equal(estadoSaldo(0), "al-dia");
  assert.equal(estadoSaldo(-5), "a-favor");
  assert.equal(estadoSaldo(null), "sin-dato");
  assert.deepEqual(reparto({ monto: 1333.2, intereses: 19.8, total: 1353 }), { capital: 98.5, intereses: 1.5 });
  assert.equal(reparto({ monto: 10, intereses: -1, total: 9 }), null);
});

test("la factura del ciclo en palabras", () => {
  const entregada = textoFactura({ estado: "ENTREGADA", fecha: "2026-12-03", tecnico: "Ana", desde: "2026-12-01" });
  assert.equal(entregada.tono, "verde");
  assert.match(entregada.detalle, /3 de diciembre · Ana/);
  assert.equal(entregada.ciclo, "Ciclo desde el 1 de diciembre");
  const sobrante = textoFactura({ estado: "SOBRANTE", fecha: "2026-12-03", motivo: "Casa cerrada", tecnico: "Ana" });
  assert.equal(sobrante.detalle, "Quedó sin entregar el 3 de diciembre · Casa cerrada · Ana.");
  assert.equal(textoFactura({ estado: "OTRO_DEPARTAMENTO", nota: "Escuela" }).detalle, "Está en Exclusiones: Escuela.");
  assert.equal(textoFactura(null), null);
});

test("qué texto se busca mientras se escribe", () => {
  assert.equal(llaveBusqueda("  05-13 05 "), "05-13 05");
  assert.ok(sePuedeBuscar("2020"));
  assert.ok(sePuedeBuscar("05-13-05"));
  assert.ok(sePuedeBuscar("Lin"));
  assert.ok(!sePuedeBuscar("Li"));
});
