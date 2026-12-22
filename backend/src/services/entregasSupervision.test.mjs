import test from "node:test";
import assert from "node:assert/strict";
import {
  armarCuadreCiclo,
  destinatariosComentario,
  estadoBarrioCuadre,
  normalizarComentario,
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

test("el estado de un barrio sale de sus facturas y de lo registrado en el ciclo", () => {
  assert.equal(estadoBarrioCuadre({ facturas: 120, registradas: 0, lotes: 0 }), "PENDIENTE");
  assert.equal(estadoBarrioCuadre({ facturas: 120, registradas: 120, lotes: 2, abiertos: 1 }), "EN_RUTA");
  assert.equal(estadoBarrioCuadre({ facturas: 120, registradas: 120, lotes: 2 }), "CUADRA");
  assert.equal(estadoBarrioCuadre({ facturas: 120, registradas: 100, lotes: 1 }), "FALTAN");
  assert.equal(estadoBarrioCuadre({ facturas: 120, registradas: 125, lotes: 1 }), "DE_MAS");
  assert.equal(estadoBarrioCuadre({ facturas: 0, registradas: 30, lotes: 1 }), "SIN_PADRON");
});

test("el cuadre suma los lotes de varios días, resta las exclusiones y agrupa por técnico", () => {
  const barrios = [
    { codigo: "04", nombre: "Brisas", claves: 200, responsable_id: 1, orden_ruta: 2 },
    { codigo: "05", nombre: "Campo Sol", claves: 90, responsable_id: 1, orden_ruta: 1 },
    { codigo: "06", nombre: "El Centro", claves: 50, responsable_id: 2 },
    { codigo: "07", nombre: "Sin técnico", claves: 40, responsable_id: null }
  ];
  const lotes = [
    { id: 10, fecha: "2026-12-02", barrio_codigo: "04", responsable_id: 1, estado: "CERRADO", total_asignadas: 120, total_sobrantes: 3 },
    { id: 11, fecha: "2026-12-03", barrio_codigo: "04", responsable_id: 1, estado: "CERRADO", total_asignadas: 75, total_sobrantes: 0 },
    { id: 12, fecha: "2026-12-04", barrio_codigo: "05", responsable_id: 3, estado: "ABIERTO", total_asignadas: 90, total_sobrantes: 0 },
    { id: 13, fecha: "2026-12-04", barrio_codigo: "07", responsable_id: 2, estado: "CERRADO", total_asignadas: 44, total_sobrantes: 1 }
  ];
  const nombres = new Map([[1, "Ana"], [2, "Luis"], [3, "Marta"]]);
  const { tecnicos, resumen } = armarCuadreCiclo({ barrios, excluidas: new Map([["04", 5]]), lotes, nombres });
  const ana = tecnicos.find((grupo) => grupo.tecnico === "Ana");
  assert.deepEqual(ana.barrios.map((barrio) => barrio.codigo), ["05", "04"]);
  const brisas = ana.barrios.find((barrio) => barrio.codigo === "04");
  assert.equal(brisas.facturas, 195);
  assert.equal(brisas.registradas, 195);
  assert.equal(brisas.dias, 2);
  assert.equal(brisas.entregadas, 192);
  assert.equal(brisas.estado, "CUADRA");
  // Campo Sol es de Ana en el reparto aunque el lote lo lleve Marta.
  const campo = ana.barrios.find((barrio) => barrio.codigo === "05");
  assert.equal(campo.estado, "EN_RUTA");
  assert.equal(campo.lotes[0].tecnico, "Marta");
  const luis = tecnicos.find((grupo) => grupo.tecnico === "Luis");
  assert.deepEqual(luis.barrios.map((barrio) => [barrio.codigo, barrio.estado, barrio.diferencia]), [["06", "PENDIENTE", null], ["07", "DE_MAS", 4]]);
  assert.equal(resumen.barrios, 4);
  assert.equal(resumen.excluidas, 5);
  assert.equal(resumen.estados.CUADRA, 1);
  // Con el total de Las Lomas corregido a mano deja de salir "De más".
  const conTotal = armarCuadreCiclo({ barrios, lotes, nombres, totales: new Map([["07", { facturas: luis.barrios[1].registradas }]]) });
  const lomas = conTotal.tecnicos.find((grupo) => grupo.tecnico === "Luis").barrios.find((barrio) => barrio.codigo === "07");
  assert.equal(lomas.estado, "CUADRA");
  assert.equal(lomas.automatico, luis.barrios[1].facturas);
  assert.equal(conTotal.resumen.corregidos, 1);
});
