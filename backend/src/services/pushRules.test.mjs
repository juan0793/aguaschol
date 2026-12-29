import assert from "node:assert/strict";
import test from "node:test";
import { avisoPushDe, enlaceDeAviso, normalizarSuscripcion, suscripcionVencida } from "./pushRules.js";
import * as textos from "./pushTextos.js";
import { avisoAlTecnico, armarAvisosReclamo } from "./entregasReclamosRules.js";
import { pushAlerta } from "./serviciosReclamosRules.js";

test("avisoPushDe arma el aviso del técnico de Entregas con su enlace", () => {
  const aviso = avisoPushDe({ id: 51, sender_user_id: 1, sender_name: "Oficina", recipient_user_id: 7, body: "Revisa el documento   #9", entrega_documento_id: 9 });
  assert.deepEqual(aviso, {
    userId: 7,
    payload: { title: "Oficina", body: "Revisa el documento #9", url: "/entregas#entregas/pendientes?documento=9", tag: "aviso-51", message_id: 51 }
  });
});

test("avisoPushDe cubre reclamos, lotes, banco y mensajes directos", () => {
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "x", entrega_reclamo_id: 4 }).payload.url, "/reclamos?reclamo=4");
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "x", entrega_lote_id: 8 }).payload.url, "/entregas#entregas/lotes?lote=8");
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "x", banco_asignacion: true }).payload.url, "/clandestinos#clandestinos/banco");
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "x", servicio_alerta: true }).payload.url, "/reclamos-servicio#atrasados");
  const directo = avisoPushDe({ id: 2, sender_user_id: 5, sender_name: "Ana Prueba", recipient_user_id: 3, body: "Hola" });
  assert.equal(directo.payload.title, "Ana Prueba");
  assert.equal(directo.payload.url, "/perfil");
});

test("avisoPushDe ignora chat general, recibos, borrados, leídos y mensajes a uno mismo", () => {
  assert.equal(avisoPushDe({ id: 1, is_general: true, recipient_user_id: 3, body: "x" }), null);
  assert.equal(avisoPushDe({ id: 1, read_receipt: true, is_general: true }), null);
  assert.equal(avisoPushDe({ is_general: true, deleted_id: 4 }), null);
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "x", read_at: "2026-11-13T10:00:00Z" }), null);
  assert.equal(avisoPushDe({ id: 1, sender_user_id: 3, recipient_user_id: 3, body: "x" }), null);
  assert.equal(avisoPushDe({ id: 1, recipient_user_id: 3, body: "   " }), null);
  assert.equal(avisoPushDe(null), null);
});

test("avisoPushDe recorta textos largos", () => {
  const aviso = avisoPushDe({ id: 1, recipient_user_id: 3, body: "a".repeat(400) });
  assert.equal(aviso.payload.body.length, 160);
  assert.ok(aviso.payload.body.endsWith("…"));
});

test("enlaceDeAviso no acepta ids inválidos", () => {
  assert.equal(enlaceDeAviso({ entrega_documento_id: "1; drop" }), "/perfil");
});

test("normalizarSuscripcion valida endpoint https y claves", () => {
  const buena = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "B".repeat(87), auth: "c".repeat(22) } };
  assert.deepEqual(normalizarSuscripcion(buena), { endpoint: buena.endpoint, p256dh: "B".repeat(87), auth: "c".repeat(22) });
  assert.equal(normalizarSuscripcion({ ...buena, endpoint: "http://inseguro/x" }), null);
  assert.equal(normalizarSuscripcion({ ...buena, keys: { p256dh: "corta", auth: "c".repeat(22) } }), null);
  assert.equal(normalizarSuscripcion({}), null);
});

test("suscripcionVencida solo con 404 y 410", () => {
  assert.equal(suscripcionVencida(410), true);
  assert.equal(suscripcionVencida(404), true);
  assert.equal(suscripcionVencida(500), false);
  assert.equal(suscripcionVencida(429), false);
});

test("la notificación usa la versión corta y la campana conserva el texto completo", () => {
  const mensaje = { id: 9, recipient_user_id: 3, body: "Texto largo de la campana", push: { title: "Lote cerrado", body: "Cabañas · Oscar", tag: "lote-4" }, entrega_lote_id: 4 };
  const { payload } = avisoPushDe(mensaje);
  assert.deepEqual([payload.title, payload.body, payload.tag], ["Lote cerrado", "Cabañas · Oscar", "lote-4"]);
  assert.equal(avisoPushDe({ id: 9, sender_user_id: 1, sender_name: "Ana Prueba", recipient_user_id: 3, body: "Hola", difusion: true }).payload.title, "Ana Prueba · Todo el equipo");
});

test("los textos cortos dicen qué pasó y dónde", () => {
  const lote = { id: 4, fecha: "2026-10-27", barrio_nombre: "BARRIO CABAÑAS", responsable_nombre: "Oscar Prueba" };
  const casos = [
    [textos.pushLote("CIERRE", lote), "Lote cerrado", "Bo. Cabañas · Oscar Prueba"],
    [textos.pushRecordatorio("FIN", lote, true), "Cierra tu lote de hoy", "Bo. Cabañas"],
    [textos.pushRecordatorio("ATRASADO", lote, false), "Lote atrasado sin cerrar", "Bo. Cabañas · martes 27 de octubre · Oscar Prueba"],
    [textos.pushComentario("Ana Prueba", lote, "Faltan dos"), "Ana Prueba comentó un lote", "Bo. Cabañas: Faltan dos"],
    [textos.pushDocumento({ plantilla: "ENTREGAR_HOY", nota: "" }, "Entregar hoy", { id: 2, numero_abonado: "4096", barrio_nombre: "Col. Ficticia" }), "Entregar hoy", "Abonado 4096 · Col. Ficticia"],
    [textos.pushCompletado({ nombre: "Oscar Prueba", entregadas: 1234, lugar: 1 }), "Oscar Prueba completó sus barrios", "Primer lugar · 1,234 documentos entregados"],
    [textos.pushCicloNuevo("2026-10-26", "2026-10-25"), "Nuevo ciclo de entregas", "Empieza el lunes 26 de octubre. Los barrios cuentan desde cero."],
    [textos.pushAsignados(12, [{ barrio: "Uno" }, { barrio: "Dos" }, { barrio: "Tres" }]), "12 candidatos para hacer ficha", "Uno, Dos y 1 más"],
    [textos.pushInspeccion("nueva", { id: 3, barrio_snapshot: "Col. Ficticia" }, "Fuga"), "Nueva inspección para ti", "Col. Ficticia · Fuga"],
    [pushAlerta({ total: 12, antiguo: { tipo: "AGUA", barrio_nombre: "Col. Ficticia", created_at: "2026-12-01T18:00:00Z" } }, new Date("2026-12-22T18:00:00Z")), "12 reclamos atrasados", "El más antiguo: No llega el agua · Col. Ficticia · 21 días"]
  ];
  for (const [push, title, body] of casos) assert.deepEqual([push.title, push.body], [title, body]);
});

test("un reclamo avisa sin nombre ni clave del abonado, y sus avisos se reemplazan entre sí", () => {
  const reclamo = { id: 7, abonado_nombre: "Vecina de Prueba", clave_catastral: "99-01-01", barrio_nombre: "Col. Ficticia", motivo_etiqueta: "No le llegó", respuesta: "La recibió la hija.", respondido_por_nombre: "Oscar Prueba", tipo_documento: "FACTURA", cantidad: 1, responsable: { nombre: "Oscar Prueba" } };
  const [suyo, equipo] = armarAvisosReclamo({ reclamo, responsableUserId: 9, tecnicos: [{ id: 4 }] }).map((aviso) => aviso.push);
  assert.deepEqual(suyo, { title: "Nuevo reclamo para ti", body: "No le llegó · Col. Ficticia", tag: "reclamo-7" });
  assert.equal(equipo.body, "No le llegó · Col. Ficticia · Oscar Prueba");
  const todos = [suyo, equipo, textos.pushReclamoAsignado(reclamo), textos.pushReclamoDevuelto(reclamo, "Falta llevarla"), textos.pushReclamoRespondido(reclamo), textos.pushReclamosPendientes([reclamo])];
  for (const push of todos) {
    assert.equal(push.tag, "reclamo-7");
    assert.doesNotMatch(push.title + push.body, /Vecina|99-01-01|false|undefined/);
  }
  assert.match(avisoAlTecnico("asignado", reclamo), /Vecina de Prueba/);
  assert.deepEqual(textos.pushReclamosPendientes([reclamo, { ...reclamo, id: 8 }]), { title: "Falta tu respuesta en 2 reclamos", body: "Col. Ficticia", tag: "reclamos-pendientes" });
});
