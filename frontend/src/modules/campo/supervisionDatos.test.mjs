import assert from "node:assert/strict";
import test from "node:test";
import {
  TIPOS_PUNTO,
  alternarTecnico,
  claveTecnico,
  filtrarPuntos,
  inicialesDe,
  matrizPorHora,
  resumenEquipo,
  tecnicosDeJornada,
  textoDuracion,
  textoRangoHoras
} from "./supervisionDatos.js";

const en = (hora, minuto = 0) => new Date(2026, 11, 2, hora, minuto).toISOString();
const punto = (id, tecnico, hora, minuto = 0, extra = {}) => ({
  id,
  created_by: tecnico?.id ?? null,
  created_by_name: tecnico?.nombre ?? "",
  created_at: en(hora, minuto),
  point_type: "caja_registro",
  accuracy_meters: 5,
  ...extra
});
const ana = { id: 7, nombre: "Ana Sofía Mejía" };
const luis = { id: 3, nombre: "Luis Paz" };

const jornada = [
  punto(1, luis, 8, 5),
  punto(2, luis, 8, 40, { point_type: "descarga", accuracy_meters: null }),
  punto(3, luis, 11, 10),
  punto(4, ana, 9, 0, { accuracy_meters: 3 }),
  punto(5, ana, 9, 20, { point_type: "alerta", accuracy_meters: 7 }),
  punto(6, null, 10, 0)
];

test("agrupa por técnico en orden alfabético con un color fijo", () => {
  const tecnicos = tecnicosDeJornada(jornada);
  assert.deepEqual(tecnicos.map((tecnico) => tecnico.nombre), ["Ana Sofía Mejía", "Luis Paz", "Sin técnico"]);
  assert.equal(new Set(tecnicos.map((tecnico) => tecnico.color)).size, 3);
  assert.equal(tecnicos[0].iniciales, "AM");
  assert.equal(tecnicos[1].total, 3);
  assert.equal(tecnicos[1].porTipo.descarga, 1);
  assert.equal(tecnicos[1].aMano, 1);
});

test("conserva los colores de la jornada al medir un filtro", () => {
  const dia = tecnicosDeJornada(jornada);
  const colores = new Map(dia.map((tecnico) => [tecnico.clave, tecnico.color]));
  const soloLuis = tecnicosDeJornada(filtrarPuntos(jornada, { tecnicos: ["u3"], desde: null, hasta: null }), colores);
  assert.equal(soloLuis.length, 1);
  assert.equal(soloLuis[0].color, dia[1].color);
});

test("mide horario, ritmo, pausa y precisión", () => {
  const [anaT, luisT] = tecnicosDeJornada(jornada);
  assert.equal(luisT.duracionMin, 185);
  assert.equal(luisT.horasActivas, 2);
  assert.equal(luisT.ritmo, 1.5);
  assert.equal(luisT.mayorPausaMin, 150);
  assert.equal(anaT.precisionMedia, 5);
  assert.equal(anaT.porHora.get(9), 2);
});

test("filtra por técnicos y rango de horas inclusivo", () => {
  assert.equal(filtrarPuntos(jornada).length, 6);
  assert.deepEqual(filtrarPuntos(jornada, { tecnicos: ["u3"], desde: null, hasta: null }).map((p) => p.id), [1, 2, 3]);
  assert.deepEqual(filtrarPuntos(jornada, { tecnicos: [], desde: 9, hasta: 10 }).map((p) => p.id), [4, 5, 6]);
  assert.deepEqual(filtrarPuntos(jornada, { tecnicos: ["u3", "u7"], desde: 9, hasta: null }).map((p) => p.id), [3, 4, 5]);
});

test("alterna técnicos en el filtro", () => {
  const uno = alternarTecnico({ tecnicos: [], desde: 8, hasta: null }, "u3");
  assert.deepEqual(uno, { tecnicos: ["u3"], desde: 8, hasta: null });
  assert.deepEqual(alternarTecnico(uno, "u3").tecnicos, []);
});

test("arma la tabla técnico × hora sin huecos", () => {
  const matriz = matrizPorHora(tecnicosDeJornada(jornada));
  assert.deepEqual(matriz.horas, [8, 9, 10, 11]);
  assert.deepEqual(matriz.filas[1].conteos, [2, 0, 0, 1]);
  assert.deepEqual(matriz.totales, [2, 2, 1, 1]);
  assert.equal(matriz.maximo, 2);
  assert.deepEqual(matrizPorHora([]).horas, []);
});

test("resume al equipo", () => {
  const resumen = resumenEquipo(tecnicosDeJornada(jornada));
  assert.equal(resumen.total, 6);
  assert.equal(resumen.tecnicos, 3);
  assert.equal(resumen.masPuntos.nombre, "Luis Paz");
  assert.equal(resumen.horaPico, 8);
  assert.equal(resumen.promedioPorTecnico, 2);
});

test("claves, iniciales y textos", () => {
  assert.equal(claveTecnico({ created_by: 0 }), "u0");
  assert.equal(claveTecnico({ pending: true }), "local");
  assert.equal(inicialesDe("juan"), "JU");
  assert.equal(inicialesDe(""), "?");
  assert.equal(textoDuracion(185), "3 h 5 min");
  assert.equal(textoDuracion(45), "45 min");
  assert.equal(textoRangoHoras({ tecnicos: [], desde: 8, hasta: 11 }), "De 8 a. m. a 12 p. m.");
  assert.equal(textoRangoHoras({ tecnicos: [], desde: null, hasta: null }), "Todo el día");
  assert.equal(TIPOS_PUNTO.length, 6);
});
