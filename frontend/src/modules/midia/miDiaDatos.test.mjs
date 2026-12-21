import test from "node:test";
import assert from "node:assert/strict";
import { armarPodio, armarAreas, cuandoJornada, diasCalendario, espera, fechaLarga, hechoHoy, loPrimero, marcaDe, nivelAgua, tonoEspera } from "./miDiaDatos.js";

const HOY = "2026-12-11";
const reclamo = (dias) => ({ pendientes: 1, equipo: 0, mas_antiguo_dias: dias, items: [{ id: 5, abonado_nombre: "MARIA DE PRUEBA", dias, barrio: "Col. Ficticia", motivo: "No le llegó" }] });
const lote = (dias) => ({ pendientes: 1, documentos: 96, plan_hoy: [], items: [{ id: 31, barrio: "Bo. Ejemplo", documentos: 96, tipo: "FACTURA", dias }] });
const inspeccion = (extra = {}) => ({ pendientes: 1, asignadas: 1, en_proceso: 0, seguimiento: 0, items: [{ id: 8, numero: "INS-8", motivo: "Fuga", barrio: "Bo. Sur", seguimiento: "", dias: 2, ...extra }] });

test("lo primero: lo atrasado antes que lo de hoy, y lo de hoy antes que el resto", () => {
  const todo = { hoy: HOY, reclamos: reclamo(8), entregas: lote(2), inspecciones: inspeccion(), clandestinos: { items: [{ barrio: "Norte", total: 3 }] } };
  assert.deepEqual(loPrimero(todo).destino, { tipo: "lote", id: 31 });
  assert.deepEqual(loPrimero({ ...todo, entregas: lote(0) }).destino, { tipo: "reclamo", id: 5 });
  assert.deepEqual(loPrimero({ ...todo, entregas: lote(0), reclamos: reclamo(1) }).destino, { tipo: "lote", id: 31 });
  assert.deepEqual(loPrimero({ ...todo, entregas: lote(0), reclamos: reclamo(1), inspecciones: inspeccion({ seguimiento: "2026-12-10" }) }).destino, { tipo: "inspeccion", id: 8 });
  const plan = { hoy: HOY, reclamos: reclamo(1), entregas: { items: [], plan_hoy: [{ nombre: "Sur" }, { nombre: "Norte" }] } };
  assert.equal(loPrimero(plan).frase, "Para hoy anotaste Sur y Norte. Falta crear los lotes.");
  assert.deepEqual(loPrimero({ hoy: HOY, clandestinos: { items: [{ barrio: "Norte", total: 3 }] } }).destino, { tipo: "banco", barrio: "Norte" });
  assert.equal(loPrimero({ hoy: HOY }), null);
});

test("la frase dice el nombre y la espera en palabras", () => {
  assert.equal(loPrimero({ hoy: HOY, reclamos: reclamo(8) }).frase, "Empieza por el reclamo de Maria De Prueba: espera respuesta desde hace 8 días.");
  assert.equal(loPrimero({ hoy: HOY, entregas: lote(1) }).frase, "Empieza por cerrar el lote de Bo. Ejemplo: está abierto desde ayer.");
  assert.equal(loPrimero({ hoy: HOY, entregas: lote(0) }).frase, "Hoy entregas Bo. Ejemplo: 96 facturas.");
});

test("espera, tono y nivel del agua", () => {
  assert.deepEqual(espera(0), { cifra: "Hoy", unidad: "" });
  assert.deepEqual(espera(1), { cifra: "1", unidad: "día" });
  assert.equal(tonoEspera(4), "rojo");
  assert.equal(tonoEspera(3), "ocre");
  assert.equal(tonoEspera(0), "calma");
  assert.equal(nivelAgua({ pendientes: 3, respondidos: 6 }), 6 / 9);
  assert.equal(nivelAgua({}), null);
});

test("áreas: con pendientes, libres y las que no cargaron", () => {
  const areas = armarAreas({ reclamos: reclamo(2), entregas: { pendientes: 0, documentos: 0, items: [], plan_hoy: [] }, inspecciones: null, clandestinos: { pendientes: 3, total: 10, items: [{ barrio: "Norte", total: 3 }] } });
  assert.deepEqual(areas.pendientes.map((area) => area.clave), ["reclamos", "clandestinos"]);
  assert.deepEqual(areas.libres.map((area) => area.clave), ["entregas"]);
  assert.deepEqual(areas.fallidas.map((area) => area.clave), ["inspecciones"]);
  assert.equal(areas.pendientes[1].detalle, "Llevas 7 de 10");
});

test("la marca de cada caso y los días de calendario en Honduras", () => {
  assert.deepEqual(marcaDe({ dias: 8 }, HOY), { antes: "hace", cifra: "8", unidad: "días", tono: "rojo" });
  assert.deepEqual(marcaDe({ dias: 0 }, HOY), { antes: "", cifra: "Hoy", unidad: "", tono: "calma" });
  assert.deepEqual(marcaDe({ dias: 5, seguimiento: HOY }, HOY), { cifra: "Toca", unidad: "hoy", tono: "ocre" });
  assert.equal(marcaDe({ dias: 5, seguimiento: "2026-12-20" }, HOY).cifra, "5");
  // Registrado ayer a las 4 p. m. y visto hoy a las 8 a. m.: es "1 día", aunque no hayan pasado 24 horas.
  assert.equal(diasCalendario("2026-12-10T22:00:00Z", new Date("2026-12-11T14:00:00Z")), 1);
});

test("sin ficha enlazada, reclamos y entregas no salen como al día", () => {
  const vacio = { pendientes: 0, items: [] };
  const dia = { vinculado: false, reclamos: vacio, entregas: vacio, inspecciones: vacio, clandestinos: vacio };
  assert.deepEqual(armarAreas(dia).libres.map((area) => area.clave), ["inspecciones", "clandestinos"]);
});

test("hoy llevas y fechas", () => {
  assert.deepEqual(hechoHoy({ reclamos: 1, facturas: 96, puntos: 0 }).map((item) => `${item.total} ${item.texto}`), ["96 documentos entregados", "1 reclamo respondido"]);
  assert.deepEqual(hechoHoy(null), []);
  assert.equal(fechaLarga(HOY), "Viernes 11 de diciembre");
  assert.equal(cuandoJornada("2026-12-12", HOY), "mañana");
  assert.equal(cuandoJornada("2026-12-14", "2026-12-12"), "el lunes");
});

test("podio: felicita a quien terminó y no sale si nadie ha terminado", () => {
  const fila = (nombre, lugar, propio = false) => ({ nombre, lugar, barrios: 7, propio, completado_en: "2026-12-16T21:00:00Z" });
  assert.equal(armarPodio(null), null);
  assert.equal(armarPodio({ primeros: [], propio: null }), null);
  const ajeno = armarPodio({ primeros: [fila("Ana", 1)], propio: null });
  assert.equal(ajeno.titulo, "Ya terminó sus facturas del ciclo");
  assert.match(ajeno.lista[0].detalle, /^Terminó 7 barrios · 16 dic/);
  const mixto = armarPodio({ primeros: [fila("Ana", 1), { ...fila("Luis", 2), completado_en: null, terminados: 5 }], propio: null });
  assert.equal(mixto.titulo, "Los que van adelante en las facturas del ciclo");
  assert.equal(mixto.lista[1].detalle, "Lleva 5 de 7 barrios");
  assert.deepEqual(mixto.lista.map((item) => item.terminado), [true, false]);
  const propio = armarPodio({ primeros: [fila("Ana", 1), fila("Luis", 2, true)], propio: fila("Luis", 2, true) });
  assert.equal(propio.titulo, "¡Felicidades! Terminaste tus 7 barrios en segundo lugar.");
  assert.equal(propio.lista[1].nombre, "Tú");
  assert.equal(armarPodio({ primeros: [fila("Ana", 1)], propio: fila("Luis", 5, true) }).titulo, "¡Felicidades! Terminaste tus 7 barrios.");
});
