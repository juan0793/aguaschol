import test from "node:test";
import assert from "node:assert/strict";
import { indexarCuentas } from "./entregasExclusionesRules.js";
import { armarSolares, esTextoSolar, identidadSolar, inspeccionesPorClave, normalizarEnvioSolares } from "./solaresBaldiosRules.js";

const indice = indexarCuentas([
  { abonado: "4314", clave_catastral: "25-11-08-03", inquilino: "MARIA LOPEZ", barrio_colonia: "Barrio El Centro", valor: 100, intereses: 50, total: 150, agua: "S", alcantarillado: "N" },
  { abonado: "0920", clave_catastral: "18-21-04-01", nombre: "PEDRO RUIZ", barrio_colonia: "Col. Las Colinas", valor: 10, intereses: 2, total: 12 }
]);

test("reconoce lo que escribe el técnico sin tomar cualquier 'lote'", () => {
  assert.ok(esTextoSolar("Es un solar"));
  assert.ok(esTextoSolar("terreno baldio"));
  assert.ok(esTextoSolar("Lote vacío, sin construcción"));
  assert.ok(esTextoSolar("no hay casa"));
  assert.equal(esTextoSolar("lote 5 casa azul"), false);
  assert.equal(esTextoSolar("casa cerrada"), false);
  assert.equal(esTextoSolar("solares de la colonia"), false);
});

test("un abonado se ubica por su clave en el padrón", () => {
  const identidad = identidadSolar({ abonado: "04314" }, indice);
  assert.equal(identidad.llave, "25110803");
  assert.equal(identidad.clave, "25-11-08-03");
  assert.equal(identidadSolar({ abonado: "999" }, indice).llave, "A999");
});

test("junta orígenes por lote, suma el saldo y respeta 'no es solar'", () => {
  const solares = armarSolares({
    indice,
    conSaldo: true,
    manuales: [
      { id: 1, tipo: "CLAVE", valor: "77-01-02", estado: "CONFIRMADO", nota: "Catastro", created_at: "2026-11-30" },
      { id: 2, tipo: "ABONADO", valor: "920", estado: "DESCARTADO" }
    ],
    documentos: [
      { id: 10, numero_abonado: "4314", clave_catastral: "", motivo: "SOLAR_BALDIO", observacion: "", fecha: "2026-11-02", tecnico: "Karen" },
      { id: 11, numero_abonado: "", clave_catastral: "25-11-08-03", motivo: "CASA_CERRADA", observacion: "", fecha: "2026-10-02", tecnico: "Oscar" },
      { id: 12, numero_abonado: "", clave_catastral: "18-21-04-01", motivo: "OTRO", observacion: "es un solar", fecha: "2026-11-05", tecnico: "Karen" },
      { id: 13, numero_abonado: "555", clave_catastral: "", motivo: "OTRO", observacion: "terreno baldío", fecha: "2026-11-06", tecnico: "Luis" }
    ],
    campo: [{ id: 3, clave_catastral: "77-01-02", comentario_campo: "monte", created_at: "2026-10-14", latitude: 13.3, longitude: -87.2 }]
  });
  const porLlave = Object.fromEntries(solares.map((solar) => [solar.llave, solar]));
  assert.deepEqual(Object.keys(porLlave).sort(), ["25110803", "770102", "A555"]);
  const centro = porLlave["25110803"];
  assert.equal(centro.certeza, "confirmado");
  assert.equal(centro.saldo.total, 150);
  assert.equal(centro.servicios.agua, 1);
  assert.equal(centro.veces_sin_entregar, 1);
  assert.equal(centro.entregas.length, 2, "también trae la factura de 'casa cerrada' de la misma cuenta");
  assert.deepEqual(centro.tecnicos, ["Karen"]);
  assert.equal(porLlave["770102"].manual.nota, "Catastro");
  assert.deepEqual(porLlave["770102"].detectado_por.sort(), ["campo", "manual"]);
  assert.equal(porLlave.A555.certeza, "por_revisar");
  assert.equal(porLlave["18210401"], undefined, "lo marcado como 'no es solar' no vuelve");
});

test("sin permiso de saldo no se mandan montos", () => {
  const [solar] = armarSolares({ indice, manuales: [{ id: 1, tipo: "ABONADO", valor: "4314", estado: "CONFIRMADO" }] });
  assert.equal(solar.saldo, undefined);
  assert.equal(solar.cuentas[0].total, undefined);
});

test("el alta acepta varias claves y avisa las que no reconoce", () => {
  const { items, invalidos } = normalizarEnvioSolares({ tipo: "clave", valores: "25-11-08-03\n25110803, 1-2", nota: " Catastro " });
  assert.equal(items.length, 1);
  assert.equal(items[0].nota, "Catastro");
  assert.deepEqual(invalidos, ["1-2"]);
  assert.throws(() => normalizarEnvioSolares({ tipo: "X", valores: "1" }), /Elige/);
});

test("la inspección del solar es la abierta o, si no hay, la última cerrada", () => {
  const porClave = inspeccionesPorClave([
    { id: 1, numero_inspeccion: "INS-1", clave_catastral: "25-11-08-03", estado: "FINALIZADA", fecha_finalizacion: "2026-11-20", informacion_encontrada: "Hay una casa" },
    { id: 2, numero_inspeccion: "INS-2", clave_catastral: "25110803", estado: "EN_PROCESO", fecha_asignacion: "2026-11-02", tecnico: "Karen" },
    { id: 3, numero_inspeccion: "INS-3", clave_catastral: "18-21-04-01", estado: "FINALIZADA", fecha_finalizacion: "2026-10-01" },
    { id: 4, numero_inspeccion: "INS-4", clave_catastral: "18-21-04-01", estado: "FINALIZADA", fecha_finalizacion: "2026-11-01", informacion_encontrada: "Sin conexión" },
    { id: 5, numero_inspeccion: "INS-5", clave_catastral: "", estado: "ASIGNADA" }
  ]);
  assert.equal(porClave.size, 2);
  assert.deepEqual([porClave.get("25110803").numero, porClave.get("25110803").abierta, porClave.get("25110803").total], ["INS-2", true, 2]);
  assert.deepEqual([porClave.get("18210401").numero, porClave.get("18210401").abierta, porClave.get("18210401").hallazgo], ["INS-4", false, "Sin conexión"]);
});
