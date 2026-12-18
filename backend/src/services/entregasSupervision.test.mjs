import test from "node:test";
import assert from "node:assert/strict";
import {
  armarCuadre,
  compararCuadre,
  destinatariosComentario,
  normalizarComentario,
  normalizarCuadre,
  rangoCuadre,
  textoComentario
} from "./entregasSupervisionRules.js";

test("el comentario conserva los saltos de línea y respeta el largo", () => {
  assert.equal(normalizarComentario("  Revisa  la 13-02-04\r\n\r\n\r\n\ty la 13-02-05 "), "Revisa la 13-02-04\n\ny la 13-02-05");
  assert.throws(() => normalizarComentario(" "), /Escribe el comentario/);
  assert.throws(() => normalizarComentario("x".repeat(601)), /600/);
});

test("un comentario le llega al técnico y a quienes ya escribieron, nunca al autor", () => {
  // El supervisor (7) escribe en el lote del técnico (20).
  assert.deepEqual(destinatariosComentario({ autorId: 7, responsableUserId: 20, supervisores: [7, 8] }), [20]);
  // El técnico contesta: le llega a quien escribió antes, no a todos los supervisores.
  assert.deepEqual(destinatariosComentario({ autorId: 20, responsableUserId: 20, autoresPrevios: [7, 20], supervisores: [7, 8] }), [7]);
  // El técnico abre la conversación: le llega a los supervisores.
  assert.deepEqual(destinatariosComentario({ autorId: 20, responsableUserId: 20, supervisores: [7, 8] }), [7, 8]);
  // Lote de alguien sin usuario: solo a quienes ya escribieron.
  assert.deepEqual(destinatariosComentario({ autorId: 7, responsableUserId: null, autoresPrevios: [1, 7] }), [1]);
});

test("el aviso dice quién comentó, qué lote y el texto en una línea", () => {
  const texto = textoComentario({ autor: "Ana", lote: { id: 41, barrio_nombre: "El Centro", fecha: "2026-12-18" }, texto: "Faltan\n3 facturas" });
  assert.equal(texto, "Ana comentó el lote #41 (El Centro, 18 dic): Faltan 3 facturas");
  assert.ok(textoComentario({ lote: { id: 1 }, texto: "x".repeat(500) }).endsWith("…"));
});

test("el cuadre valida números, fecha y que no devuelva más de lo recibido", () => {
  assert.deepEqual(
    normalizarCuadre({ fecha: "2026-12-18", responsable_id: "4", entregadas: "120", devueltas: "", nota: "  dos  paquetes " }, { hoy: "2026-12-18" }),
    { fecha: "2026-12-18", responsable_id: 4, tipo_documento: "FACTURA", entregadas: 120, devueltas: null, nota: "dos paquetes" }
  );
  assert.throws(() => normalizarCuadre({ fecha: "2026-12-19", responsable_id: 4, entregadas: 1 }, { hoy: "2026-12-18" }), /todavía no llega/);
  assert.throws(() => normalizarCuadre({ fecha: "2026-12-18", responsable_id: 4, entregadas: "1.5" }), /número entero/);
  assert.throws(() => normalizarCuadre({ fecha: "2026-12-18", responsable_id: 4, entregadas: 10, devueltas: 11 }), /más documentos/);
  assert.throws(() => normalizarCuadre({ fecha: "2026-12-18", responsable_id: 4, entregadas: 10, tipo_documento: "RECIBO" }), /tipo/);
});

test("el rango del cuadre va de un día hasta 62", () => {
  assert.deepEqual(rangoCuadre({}, "2026-12-18"), { desde: "2026-12-18", hasta: "2026-12-18" });
  assert.deepEqual(rangoCuadre({ desde: "2026-12-01", hasta: "2026-12-18" }, "2026-12-18"), { desde: "2026-12-01", hasta: "2026-12-18" });
  assert.throws(() => rangoCuadre({ desde: "2026-12-18", hasta: "2026-12-01" }, "2026-12-18"), /posterior/);
  assert.throws(() => rangoCuadre({ desde: "2026-09-01", hasta: "2026-12-18" }, "2026-12-18"), /62/);
});

test("comparar el cuadre con los lotes da cada estado", () => {
  const cerrado = { lotes: 2, abiertos: 0, asignadas: 150, sobrantes: 12 };
  assert.equal(compararCuadre(null, cerrado).estado, "SIN_CUADRE");
  assert.equal(compararCuadre(null, { lotes: 0 }).estado, null);
  assert.equal(compararCuadre({ entregadas: 10, devueltas: null }, { lotes: 0 }).estado, "SIN_LOTE");
  assert.deepEqual(compararCuadre({ entregadas: 150, devueltas: 12 }, cerrado), { estado: "CUADRA", dif_entregadas: 0, dif_devueltas: 0 });
  assert.deepEqual(compararCuadre({ entregadas: 155, devueltas: 12 }, cerrado), { estado: "DIFERENCIA", dif_entregadas: 5, dif_devueltas: 0 });
  assert.deepEqual(compararCuadre({ entregadas: 150, devueltas: 10 }, cerrado), { estado: "DIFERENCIA", dif_entregadas: 0, dif_devueltas: -2 });
  assert.equal(compararCuadre({ entregadas: 150, devueltas: null }, cerrado).estado, "FALTA_DEVOLUCION");
  // Con un lote abierto los sobrantes todavía no son definitivos.
  assert.deepEqual(compararCuadre({ entregadas: 150, devueltas: 3 }, { ...cerrado, abiertos: 1 }), { estado: "EN_RUTA", dif_entregadas: 0, dif_devueltas: null });
});

test("armar el cuadre junta los lotes de cada técnico por día y tipo", () => {
  const { filas, resumen } = armarCuadre({
    lotes: [
      { id: 1, fecha: "2026-12-18", responsable_id: 4, tecnico: "Pedro", tipo_documento: "FACTURA", estado: "CERRADO", total_asignadas: 100, total_sobrantes: 5 },
      { id: 2, fecha: "2026-12-18", responsable_id: 4, tecnico: "Pedro", tipo_documento: "FACTURA", estado: "REVISADO", total_asignadas: 50, total_sobrantes: 7 },
      { id: 3, fecha: "2026-12-18", responsable_id: 5, tecnico: "Ana", tipo_documento: "FACTURA", estado: "ABIERTO", total_asignadas: 80, total_sobrantes: 0 },
      { id: 4, fecha: "2026-12-17", responsable_id: 4, tecnico: "Pedro", tipo_documento: "NOTA_COBRO", estado: "CERRADO", total_asignadas: 20, total_sobrantes: 1 }
    ],
    cuadres: [
      { id: 9, fecha: "2026-12-18", responsable_id: 4, tecnico: "Pedro", tipo_documento: "FACTURA", entregadas: 150, devueltas: 12 },
      { id: 10, fecha: "2026-12-18", responsable_id: 6, tecnico: "Luis", tipo_documento: "FACTURA", entregadas: 30, devueltas: null }
    ]
  });
  assert.deepEqual(filas.map((fila) => [fila.fecha, fila.tecnico, fila.tipo_documento, fila.estado]), [
    ["2026-12-18", "Ana", "FACTURA", "SIN_CUADRE"],
    ["2026-12-18", "Luis", "FACTURA", "SIN_LOTE"],
    ["2026-12-18", "Pedro", "FACTURA", "CUADRA"],
    ["2026-12-17", "Pedro", "NOTA_COBRO", "SIN_CUADRE"]
  ]);
  assert.deepEqual(filas[2].registro, { lotes: 2, abiertos: 0, asignadas: 150, sobrantes: 12, lote_ids: [1, 2] });
  assert.equal(resumen.SIN_CUADRE, 2);
  assert.equal(resumen.CUADRA, 1);
});
