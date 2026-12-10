import test from "node:test";
import assert from "node:assert/strict";
import { cumpleSituacion, datosInspeccion, filtrarSolares, motivoFila, ordenarSolares, resumenFranja, sabemosDe, serviciosTexto, tituloCiclo, totalesSolares } from "./solares.js";

const solares = [
  { llave: "25110803", clave: "25-11-08-03", abonado: "4314", nombre: "María López", barrio: "Barrio El Centro", certeza: "confirmado", detectado_por: ["motivo"], cuentas: [{ abonado: "4314" }], servicios: { agua: 1 }, saldo: { capital: 100, mora: 50, total: 150 }, veces_sin_entregar: 2, ultima_vez: "2026-11-02", tecnicos: ["Karen"], entregas: [{ detecta: "motivo", fecha: "2026-11-02", tecnico: "Karen", observacion: "solar con monte" }, { detecta: "", fecha: "2026-10-01" }], campo: [] },
  { llave: "770102", clave: "77-01-02", nombre: "", barrio: "", barrio_codigo: "77", certeza: "por_revisar", detectado_por: ["texto"], cuentas: [], servicios: {}, saldo: { capital: 0, mora: 0, total: 0 }, veces_sin_entregar: 1, ultima_vez: "2026-11-20", tecnicos: [], entregas: [], campo: [] },
  { llave: "18210401", clave: "18-21-04-01", nombre: "Pedro Ruiz", barrio: "Barrio El Centro", certeza: "confirmado", detectado_por: ["manual", "campo"], cuentas: [{}], servicios: {}, saldo: { capital: 6000, mora: 1000, total: 7000 }, veces_sin_entregar: 0, ultima_vez: "2026-10-14", tecnicos: [], entregas: [], campo: [{ fecha: "2026-10-14", comentario: "monte" }], manual: { quien: "Juan", fecha: "2026-11-30", nota: "Catastro" } }
];

test("filtra por búsqueda sin acentos, clave sin guiones, fuente y certeza", () => {
  assert.equal(filtrarSolares(solares, { buscar: "maria" }).length, 1);
  assert.equal(filtrarSolares(solares, { buscar: "2511" }).length, 1);
  assert.equal(filtrarSolares(solares, { fuente: "campo" })[0].llave, "18210401");
  assert.equal(filtrarSolares(solares, { certeza: "por_revisar" })[0].llave, "770102");
  assert.equal(filtrarSolares(solares, { barrio: "Barrio 77" }).length, 1);
  assert.equal(filtrarSolares(solares, { rango: "r3" })[0].llave, "18210401");
});

test("ordena por saldo, veces y recientes", () => {
  assert.deepEqual(ordenarSolares(solares, "saldo").map((s) => s.llave), ["18210401", "25110803", "770102"]);
  assert.equal(ordenarSolares(solares, "veces")[0].llave, "25110803");
  assert.equal(ordenarSolares(solares, "reciente")[0].llave, "770102");
});

test("totales y estadísticas", () => {
  const totales = totalesSolares(solares);
  assert.equal(totales.total, 3);
  assert.equal(totales.confirmados, 2);
  assert.equal(totales.con_saldo, 2);
  assert.equal(totales.sin_padron, 1);
  assert.equal(totales.con_agua, 1);
  assert.equal(totales.saldo, 7150);
  assert.equal(totales.por_barrio[0].barrio, "Barrio El Centro");
  assert.equal(totales.por_barrio[0].n, 2);
  assert.equal(totales.por_rango.find((r) => r.codigo === "cero").n, 1);
  assert.equal(totales.por_fuente.campo, 1);
});

test("textos de lo que se sabe y de los servicios", () => {
  const renglones = sabemosDe(solares[0]);
  assert.match(renglones[0], /1 factura sin entregar como solar · última 02\/11\/2026, Karen/);
  assert.match(renglones[1], /1 vez más/);
  assert.match(renglones.at(-1), /solar con monte/);
  assert.match(sabemosDe(solares[2]).join(" | "), /Agregado por Juan .* Catastro/);
  assert.equal(serviciosTexto(solares[0]), "Agua");
  assert.equal(serviciosTexto(solares[1]), "No está en el padrón");
  assert.equal(serviciosTexto(solares[2]), "Sin servicios activos");
});

test("motivoFila dice el origen y una cita corta", () => {
  const revisar = motivoFila({ certeza: "por_revisar", detectado_por: ["texto"], entregas: [{ detecta: true, observacion: "Solar baldío con monte", tecnico: "Técnica Dos" }] });
  assert.deepEqual(revisar, { revisar: true, origen: "Solo una observación", cita: "«Solar baldío con monte» · Técnica Dos" });
  const campo = motivoFila({ certeza: "confirmado", detectado_por: ["motivo", "campo"], entregas: [{ detecta: true, tecnico: "Técnico Uno" }], campo: [{ comentario: "Lote con monte" }] });
  assert.equal(campo.origen, "Motivo del técnico · Campo");
  assert.equal(campo.cita, "Campo: «Lote con monte»");
  assert.equal(motivoFila({ certeza: "confirmado", detectado_por: ["manual"], manual: { nota: "Recorrido", quien: "Ana" } }).cita, "Recorrido · Ana");
});

test("la franja se resume y cada ciclo tiene su título", () => {
  const franja = [{ mes: "oct", etiqueta: "oct 2026", estado: "sin_entregar", como_solar: true, tecnico: "Técnica" }, { mes: "nov", estado: "entregada" }];
  assert.equal(resumenFranja(franja).texto, "1 de 2 ciclos sin entregar");
  assert.equal(resumenFranja([]).texto, "Sin historial de entregas");
  assert.equal(tituloCiclo(franja[0]), "oct 2026 · Sin entregar · anotada como solar · Técnica");
});

test("cada cifra de arriba es un filtro con el mismo conteo", () => {
  const totales = totalesSolares(solares);
  assert.equal(filtrarSolares(solares, { situacion: "agua" }).length, totales.por_servicio.agua);
  assert.equal(filtrarSolares(solares, { situacion: "con_deuda" }).length, totales.con_saldo);
  assert.equal(filtrarSolares(solares, { situacion: "sin_cuenta" }).length, totales.sin_padron);
  assert.equal(totales.por_servicio.barrido, 0);
  assert.equal(cumpleSituacion(solares[0], ""), true);
});

test("el filtro de inspección separa lo que ya se mandó a verificar", () => {
  const lista = [{ ...solares[0], inspeccion: { numero: "INS-1", abierta: true } }, solares[2]];
  assert.deepEqual(filtrarSolares(lista, { inspeccion: "con" }).map((s) => s.llave), ["25110803"]);
  assert.deepEqual(filtrarSolares(lista, { inspeccion: "sin" }).map((s) => s.llave), ["18210401"]);
  assert.equal(totalesSolares(lista).con_inspeccion, 1);
});

test("la inspección se abre con la cuenta que tiene el servicio", () => {
  const datos = datosInspeccion({ clave: "25-11-08-03", servicios: { agua: 1 }, cuentas: [{ abonado: "10", servicios: { agua: 0 } }, { abonado: "20", servicios: { agua: 1 } }] });
  assert.equal(datos.clave_catastral, "25-11-08-03");
  assert.equal(datos.abonado, "20");
  assert.match(datos.trabajo_solicitado, /servicio activo de agua\./);
});
