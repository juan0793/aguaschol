import test from "node:test";
import assert from "node:assert/strict";
import { MAX_CANTIDAD as MAX_SERVIDOR, MOTIVOS_RECLAMO } from "../../../../backend/src/services/entregasReclamosRules.js";
import { TIPOS_SERVICIO } from "../../../../backend/src/services/serviciosReclamosRules.js";
import { aQuien, cuerpoDe, enQueVa, facturaPendiente, MAX_CANTIDAD, MOTIVOS, PROBLEMAS, queFalta, queReclama, VACIO, yaReclamo } from "./reclamoTextos.js";

test("las opciones son las mismas que acepta el servidor", () => {
  assert.deepEqual(MOTIVOS, MOTIVOS_RECLAMO);
  assert.deepEqual(PROBLEMAS, TIPOS_SERVICIO.map(({ codigo, etiqueta }) => ({ codigo, etiqueta })));
  assert.equal(MAX_CANTIDAD, MAX_SERVIDOR);
});

test("dice qué falta antes de guardar y manda solo lo de su clase", () => {
  const cuenta = { clave_catastral: "99-01-01-01", numero_abonado: "4096", reclamos: [] };
  assert.match(queFalta(VACIO), /Elige/);
  assert.match(queFalta({ ...VACIO, motivo: "OTRO", detalle: " no " }), /escribe/);
  assert.equal(queFalta({ ...VACIO, motivo: "NO_LLEGO" }), "");
  assert.match(queFalta({ ...VACIO, clase: "servicio", motivo: "NO_LLEGO" }), /Marca/);
  assert.deepEqual(cuerpoDe(cuenta, { ...VACIO, motivo: "NO_LLEGO", telefono: "9999" }),
    { clase: "entrega", clave_catastral: "99-01-01-01", numero_abonado: "4096", detalle: "", motivo: "NO_LLEGO", tipo_documento: "FACTURA", cantidad: 1 });
  assert.deepEqual(cuerpoDe(cuenta, { ...VACIO, clase: "servicio", tipos: ["AGUA"], telefono: " 9999 " }),
    { clase: "servicio", clave_catastral: "99-01-01-01", numero_abonado: "4096", detalle: "", tipos: ["AGUA"], telefono: "9999" });
});

test("avisa solo de lo abierto de lo mismo", () => {
  const cuenta = { reclamos: [{ clase: "servicio", que: "AGUA", estado: "PENDIENTE" }, { clase: "servicio", que: "FUGA", estado: "RESUELTO" }, { clase: "entrega", que: "TARDE", estado: "RESPONDIDO" }] };
  assert.equal(yaReclamo(cuenta, { ...VACIO, clase: "servicio", tipos: ["AGUA", "FUGA"] }).length, 1);
  assert.equal(yaReclamo(cuenta, VACIO).length, 0);
  assert.equal(yaReclamo(cuenta, { ...VACIO, motivo: "NO_LLEGO" }).length, 1);
});

test("se lee como se le diría al abonado", () => {
  assert.equal(queReclama({ clase: "entrega", que_etiqueta: "No le llegó", tipo_documento: "FACTURA", cantidad: 1 }), "No le llegó");
  assert.equal(queReclama({ clase: "entrega", que_etiqueta: "No le llegó", tipo_documento: "NOTA_COBRO", cantidad: 1 }), "No le llegó · nota de cobro");
  assert.equal(queReclama({ clase: "entrega", que_etiqueta: "No le llegó", tipo_documento: "FACTURA", cantidad: 3 }), "No le llegó · 3 facturas");
  assert.equal(enQueVa({ clase: "entrega", estado: "SIN_RESPUESTA", tecnico: "Luis Prueba" }), "Falta que Luis Prueba diga qué pasó.");
  assert.equal(enQueVa({ clase: "entrega", estado: "CERRADO", respuesta: "Se la dejé al vecino", atendio: "Luis Prueba", cerrado_en: "2026-12-10T18:00:00Z", solucion: "Se entregó la factura" }),
    "Luis Prueba respondió: Se la dejé al vecino. Se cerró el 10 de diciembre: se entregó la factura.");
  assert.equal(aQuien({ entrega: { origen: "LOTE", responsable: { nombre: "Luis Prueba" }, lote: { fecha: "2026-12-03", estado: "CERRADO" } } }, "entrega"),
    "Le llega a Luis Prueba, que repartió el barrio el 3 de diciembre.");
  assert.match(aQuien({ entrega: { origen: "NINGUNO" } }, "entrega"), /Ningún técnico/);
  assert.equal(facturaPendiente({ sobrante: { estado: "PENDIENTE", fecha: "2026-12-03", motivo: "Casa cerrada" } }), "El técnico no pudo entregarla el 3 de diciembre: casa cerrada.");
  assert.equal(facturaPendiente({ sobrante: null }), "");
});
