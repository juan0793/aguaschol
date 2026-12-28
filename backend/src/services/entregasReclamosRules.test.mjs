import assert from "node:assert/strict";
import test from "node:test";
import { buscarEnPadron, elegirResponsable, normalizarReclamo, normalizarRespuesta, resumirAbonado } from "./entregasReclamosRules.js";

const padron = [
  { clave_catastral: "05-12-003-01", clave_base: "05-12-003", abonado: "10234", inquilino: "MARIA LOPEZ", barrio_colonia: "BO. EL CENTRO" },
  { clave_catastral: "05-12-003-02", clave_base: "05-12-003", abonado: "10235", nombre: "JUAN PEREZ", barrio_colonia: "BO. EL CENTRO" },
  { clave_catastral: "07-01-010-01", clave_base: "07-01-010", abonado: "88001", inquilino: "ANA CRUZ", barrio_colonia: "COL. LAS PALMAS" }
];
const normalizar = (valor) => {
  const partes = String(valor).split("-").filter(Boolean);
  if (![3, 4].includes(partes.length)) throw new Error("clave no válida");
  return partes.join("-");
};

test("un número sin guiones se busca primero como abonado", () => {
  const resultado = buscarEnPadron(padron, " 10235 ", normalizar);
  assert.equal(resultado.campo, "abonado");
  assert.deepEqual(resultado.coincidencias.map((item) => item.clave_catastral), ["05-12-003-02"]);
});

test("una clave completa encuentra su inmueble y una clave base todos los del predio", () => {
  assert.equal(buscarEnPadron(padron, "07-01-010-01", normalizar).coincidencias.length, 1);
  const base = buscarEnPadron(padron, "05-12-003", normalizar);
  assert.equal(base.campo, "clave");
  assert.equal(base.coincidencias.length, 2);
});

test("lo que no está en el padrón vuelve sin coincidencias y lo corto se rechaza", () => {
  assert.equal(buscarEnPadron(padron, "99-99-999-99", normalizar).coincidencias.length, 0);
  assert.throws(() => buscarEnPadron(padron, "ab", normalizar), /números/);
  assert.equal(buscarEnPadron(padron, "84", normalizar).coincidencias.length, 0);
  assert.throws(() => buscarEnPadron(padron, "", normalizar), /clave catastral/);
});

test("el resumen del abonado lleva el barrio de la clave y nunca la deuda", () => {
  const resumen = resumirAbonado({ ...padron[0], valor: 500, total: 700 });
  assert.equal(resumen.barrio_codigo, "05");
  assert.equal(resumen.abonado_nombre, "MARIA LOPEZ");
  assert.equal("total" in resumen, false);
});

test("responde quien entregó el barrio en el ciclo, primero los lotes cerrados y el más reciente", () => {
  const lotes = [
    { id: 40, fecha: "2026-10-03", estado: "CERRADO", responsable_id: 7, tipo_documento: "FACTURA" },
    { id: 52, fecha: "2026-10-09", estado: "ABIERTO", responsable_id: 9, tipo_documento: "FACTURA" },
    { id: 47, fecha: "2026-10-06", estado: "CERRADO", responsable_id: 8, tipo_documento: "FACTURA" }
  ];
  assert.deepEqual(elegirResponsable({ lotes, repartoResponsableId: 3 }), { origen: "LOTE", responsable_id: 8, lote_id: 47 });
});

test("con el tipo de documento prefiere los lotes de ese tipo", () => {
  const lotes = [
    { id: 1, fecha: "2026-10-09", estado: "CERRADO", responsable_id: 7, tipo_documento: "NOTA_COBRO" },
    { id: 2, fecha: "2026-10-02", estado: "CERRADO", responsable_id: 8, tipo_documento: "FACTURA" }
  ];
  assert.equal(elegirResponsable({ lotes, tipoDocumento: "FACTURA" }).responsable_id, 8);
  assert.equal(elegirResponsable({ lotes, tipoDocumento: "NOTA_COBRO" }).responsable_id, 7);
});

test("sin lote en el ciclo responde quien tiene el barrio en el reparto", () => {
  assert.deepEqual(elegirResponsable({ lotes: [], repartoResponsableId: "5" }), { origen: "REPARTO", responsable_id: 5, lote_id: null });
  assert.deepEqual(elegirResponsable({}), { origen: "NINGUNO", responsable_id: null, lote_id: null });
});

test("el reclamo pide clave o abonado, motivo y una cantidad razonable", () => {
  assert.throws(() => normalizarReclamo({ motivo: "NO_LLEGO" }), /clave catastral o el número de abonado/);
  assert.throws(() => normalizarReclamo({ numero_abonado: "10234" }), /motivo/);
  assert.throws(() => normalizarReclamo({ numero_abonado: "10234", motivo: "OTRO", detalle: "x" }), /Otro/);
  assert.throws(() => normalizarReclamo({ numero_abonado: "10234", motivo: "NO_LLEGO", cantidad: 0 }), /cantidad/);
  const reclamo = normalizarReclamo({ numero_abonado: " 10234 ", motivo: "no_llego", cantidad: "2" });
  assert.deepEqual(
    { abonado: reclamo.numero_abonado, motivo: reclamo.motivo, cantidad: reclamo.cantidad, tipo: reclamo.tipo_documento, responsable: reclamo.responsable_id },
    { abonado: "10234", motivo: "NO_LLEGO", cantidad: 2, tipo: "FACTURA", responsable: null }
  );
});

test("la respuesta del técnico no puede quedar vacía", () => {
  assert.throws(() => normalizarRespuesta({ respuesta: "  ok " }), /mínimo 5/);
  assert.equal(normalizarRespuesta({ respuesta: "  La dejé con la vecina.  " }), "La dejé con la vecina.");
});

test("el aviso va al responsable y a todo el equipo, una vez y sin el autor", async () => {
  const { armarAvisosReclamo } = await import("./entregasReclamosRules.js");
  const reclamo = { numero_abonado: "17752", clave_catastral: "42-12-10-01", barrio_nombre: "Barrio El Estruendo", motivo_etiqueta: "Otro", tipo_documento: "FACTURA", cantidad: 1, responsable: { nombre: "Elmer Gómez" } };
  const avisos = armarAvisosReclamo({ reclamo, responsableUserId: 9, tecnicos: [{ id: 9 }, { id: 4 }, { id: 1 }], autorId: 1 });
  assert.deepEqual(avisos.map((aviso) => aviso.recipient_user_id), [9, 4]);
  assert.match(avisos[0].body, /^Reclamo de entrega para ti: abonado 17752 \(42-12-10-01\), Barrio El Estruendo · Otro · 1 factura\./);
  assert.match(avisos[1].body, /^Nuevo reclamo de entrega para Elmer Gómez: /);
  const sinUsuario = armarAvisosReclamo({ reclamo, tecnicos: [{ id: 4 }] });
  assert.match(sinUsuario[0].body, /Elmer Gómez \(no tiene usuario en la app\)/);
});

test("la respuesta avisa a quien registró y a los supervisores, no a quien responde", async () => {
  const { armarAvisosRespuesta } = await import("./entregasReclamosRules.js");
  const reclamo = { id: 8, abonado_nombre: "Abonado de Prueba", clave_catastral: "99-01-01", respuesta: "La recibió la hija.", respondido_por_nombre: "Técnico Prueba", created_by: 1 };
  const avisos = armarAvisosRespuesta({ reclamo, supervisores: [{ id: 6 }, { id: 1 }, { id: 4 }], autorId: 4 });
  assert.deepEqual(avisos.map((aviso) => aviso.recipient_user_id), [1, 6]);
  assert.equal(avisos[0].body, "Técnico Prueba respondió el reclamo #8 de Abonado de Prueba (99-01-01): La recibió la hija.");
});

test("el filtro por día, mes o año va de medianoche a medianoche de Honduras", async () => {
  const { rangoDeFecha } = await import("./entregasReclamosRules.js");
  const rango = (periodo) => { const r = rangoDeFecha(periodo); return r && [r.desde.toISOString(), r.hasta.toISOString()]; };
  assert.deepEqual(rango("2026-12-31"), ["2026-12-31T06:00:00.000Z", "2027-01-01T06:00:00.000Z"]);
  assert.deepEqual(rango("2026-12"), ["2026-12-01T06:00:00.000Z", "2027-01-01T06:00:00.000Z"]);
  assert.deepEqual(rango("2026"), ["2026-01-01T06:00:00.000Z", "2027-01-01T06:00:00.000Z"]);
  for (const malo of ["", undefined, "2026-02-31", "2026-13", "octubre", "2026-1"]) assert.equal(rango(malo), null);
});

test("el archivo cuenta por día, mes y año en hora de Honduras", async () => {
  const { contarPorPeriodo, periodoDe } = await import("./entregasReclamosRules.js");
  // 02:00 UTC del 16 es todavía el 15 en Honduras (UTC-6).
  assert.equal(periodoDe("2026-10-16T02:00:00Z", "dia"), "2026-10-15");
  const fechas = ["2026-10-16T02:00:00Z", "2026-10-15T15:00:00Z", "2026-09-30T12:00:00Z", "2025-12-31T23:00:00Z"];
  assert.deepEqual(contarPorPeriodo(fechas, "dia").map((item) => [item.periodo, item.total]), [["2026-10-15", 2], ["2026-09-30", 1], ["2025-12-31", 1]]);
  assert.deepEqual(contarPorPeriodo(fechas, "mes").map((item) => item.periodo), ["2026-10", "2026-09", "2025-12"]);
  assert.deepEqual(contarPorPeriodo(fechas, "anio"), [{ periodo: "2026", total: 3 }, { periodo: "2025", total: 1 }]);
});

test("se busca también por nombre, en cualquier orden y sin tildes", () => {
  const padron = [{ inquilino: "MEJIA PRUEBA ROSA", clave_catastral: "99-01-01", abonado: "10" }, { inquilino: "OTRO VECINO", clave_catastral: "99-01-02", abonado: "11" }];
  const { campo, coincidencias } = buscarEnPadron(padron, "rosa mejía", (valor) => String(valor || "").toLowerCase());
  assert.equal(campo, "nombre");
  assert.deepEqual(coincidencias.map((item) => item.abonado), ["10"]);
});

test("archivar guarda la solución; No procedía pide el porqué", async () => {
  const { normalizarCierre, normalizarDevolucion } = await import("./entregasReclamosRules.js");
  assert.deepEqual(normalizarCierre(undefined), { solucion: "", nota: "", avisado: false });
  assert.deepEqual(normalizarCierre({ solucion: "entregada", nota: " La recibió. ", avisado: true }), { solucion: "ENTREGADA", nota: "La recibió.", avisado: true });
  assert.throws(() => normalizarCierre({ solucion: "NO_PROCEDIA" }), /por qué no procedía/);
  assert.throws(() => normalizarCierre({ solucion: "X" }), /cómo se solucionó/);
  assert.throws(() => normalizarDevolucion({ nota: "" }), /qué le falta/);
});

test("el historial recuerda la solución, el aviso y la devolución, y calla lo deshecho", async () => {
  const { armarHistorial, estadoDesdeMovimientos } = await import("./entregasReclamosRules.js");
  const paso = (tipo, details, en = "2026-12-01T12:00:00Z") => ({ action: `entrega_reclamo_${tipo}`, actor: "Ana", details, en, created_at: en });
  const cierre = paso("cerrado", { solucion: "DIRECCION", nota: "Portón verde.", avisado: false });
  assert.deepEqual(estadoDesdeMovimientos("CERRADO", [cierre]), { solucion: { codigo: "DIRECCION", etiqueta: "Se corrigió la dirección" }, nota_cierre: "Portón verde.", avisado: false });
  assert.equal(estadoDesdeMovimientos("CERRADO", [cierre, paso("avisado")]).avisado, true);
  // El aviso de un cierre anterior no vale para el nuevo.
  assert.equal(estadoDesdeMovimientos("CERRADO", [cierre, paso("avisado"), cierre]).avisado, false);
  assert.deepEqual(estadoDesdeMovimientos("CERRADO", []), {});
  assert.equal(estadoDesdeMovimientos("SIN_RESPUESTA", [paso("devuelto", { nota: "Llévala de nuevo", respuesta: "No había nadie" })]).devuelto.nota, "Llévala de nuevo");
  assert.deepEqual(estadoDesdeMovimientos("RESPONDIDO", [paso("devuelto", { nota: "x" })]), {});
  const eventos = armarHistorial([paso("creado"), paso("recordado", { nombre: "Beto" }), cierre, paso("reabierto", { deshacer: true }), paso("cerrado", null), paso("reabierto", null)]);
  assert.deepEqual(eventos.map((evento) => [evento.tipo, evento.extra]), [["creado", false], ["recordado", true], ["cerrado", false], ["reabierto", true]]);
  assert.equal(eventos[1].texto, "le recordó a Beto");
});

test("un recordatorio por técnico, con los números de sus reclamos", async () => {
  const { avisoRecordatorio, avisoAlTecnico, medianocheHn } = await import("./entregasReclamosRules.js");
  const uno = { id: 7, abonado_nombre: "Vecina de Prueba", clave_catastral: "99-01-01", barrio_nombre: "Barrio Prueba", motivo_etiqueta: "No le llegó" };
  assert.match(avisoRecordatorio([uno]), /reclamo #7 de Vecina de Prueba \(99-01-01\)/);
  assert.match(avisoRecordatorio([1, 2, 3, 4, 5, 6].map((id) => ({ ...uno, id }))), /en 6 reclamos: .* y 2 más/);
  assert.match(avisoAlTecnico("devuelto", uno, "Falta llevarla."), /devolvieron el reclamo #7 .*: Falta llevarla\.$/);
  // 03:00 UTC del 5 es todavía el 4 en Honduras.
  assert.equal(medianocheHn(-3, new Date("2026-12-05T03:00:00Z")).toISOString(), "2026-12-01T06:00:00.000Z");
});
