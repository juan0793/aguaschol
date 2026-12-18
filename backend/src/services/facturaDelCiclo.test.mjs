import test from "node:test";
import assert from "node:assert/strict";
import { barrioDeCuenta, facturaDeCuenta, indexarFoto } from "./facturaDelCicloRules.js";

const foto = indexarFoto({
  desde: "2026-12-01",
  hasta: "2026-12-18",
  lotes: [
    { id: 1, fecha: "2026-12-03", estado: "CERRADO", barrio_codigo: "05", tecnico: "Ana" },
    { id: 2, fecha: "2026-12-18", estado: "ABIERTO", barrio_codigo: "7", tecnico: "Luis" }
  ],
  documentos: [
    { id: 10, lote_id: 1, numero_abonado: "02020", clave_catastral: "05-13-05-01", estado: "PENDIENTE", motivo: "Casa cerrada", fecha: "2026-12-03", tecnico: "Ana" },
    { id: 11, lote_id: 1, numero_abonado: "", clave_catastral: "05-13-06-01", estado: "REENTREGADA", fecha_entrega_final: "2026-12-10", fecha: "2026-12-03", tecnico: "Ana" }
  ],
  exclusiones: [{ tipo: "CLAVE", llave: "05130901", nota: "Escuela" }]
});

test("el barrio sale del primer tramo de la clave, sin ceros a la izquierda", () => {
  assert.equal(barrioDeCuenta("05-13-05-01"), "5");
  assert.equal(barrioDeCuenta("00-01-01"), "");
});

test("la factura de la cuenta en el ciclo", () => {
  // Barrio con lote cerrado y la cuenta no quedó de sobrante: entregada.
  assert.deepEqual(
    facturaDeCuenta(foto, { abonado: "3000", clave: "05-13-07-01" }),
    { estado: "ENTREGADA", tecnico: "Ana", fecha: "2026-12-03", desde: "2026-12-01", hasta: "2026-12-18" }
  );
  // Anotada como no entregada (el abonado con ceros a la izquierda es el mismo).
  const sobrante = facturaDeCuenta(foto, { abonado: "2020", clave: "05-13-05-01" });
  assert.equal(sobrante.estado, "SOBRANTE");
  assert.equal(sobrante.motivo, "Casa cerrada");
  // Sin abonado anotado se reconoce por la clave.
  assert.equal(facturaDeCuenta(foto, { abonado: "4000", clave: "05-13-06-01" }).estado, "REENTREGADA");
  assert.equal(facturaDeCuenta(foto, { abonado: "5000", clave: "07-01-01-01" }).estado, "LOTE_ABIERTO");
  assert.equal(facturaDeCuenta(foto, { abonado: "6000", clave: "09-01-01-01" }).estado, "SIN_LOTE");
  assert.deepEqual(facturaDeCuenta(foto, { abonado: "7000", clave: "05-13-09-01" }), { estado: "OTRO_DEPARTAMENTO", nota: "Escuela", desde: "2026-12-01", hasta: "2026-12-18" });
  assert.equal(facturaDeCuenta(null, { abonado: "1" }), null);
});
