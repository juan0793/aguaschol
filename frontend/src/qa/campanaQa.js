// ?campana=1: mensajes, actividad del equipo y pendientes ficticios para la campana de cada perfil.
// ?campana=vacia: sin nada. ?campana=falla: las consultas fallan.
const hace = (minutos) => new Date(Date.now() - minutos * 60000).toISOString();
const YO = 1;
const mensaje = (id, minutos, datos) => ({ id, recipient_user_id: YO, sender_user_id: null, read_at: null, created_at: hace(minutos), ...datos });
// El punto #12 es de una jornada anterior: abrirlo debe cambiar de día.
const diaDe = (minutos) => new Intl.DateTimeFormat("en-CA", { timeZone: "America/Tegucigalpa" }).format(new Date(Date.now() - minutos * 60000));
const puntoQa = (id, minutos) => ({ id, point_type: "caja_registro", latitude: 13.305 + id / 10000, longitude: -87.19, description: `99-01-${id} de prueba`, reference_note: "", marker_color: "#1576d1", validation_status: "pending", diary_date: diaDe(minutos), created_at: hace(minutos), created_by_name: "Técnico Muestra" });
const puntosQa = [puntoQa(20, 10), puntoQa(12, 2000), puntoQa(13, 2010)];

const mensajes = [
  mensaje(91, 18, { sender_user_id: 21, sender_name: "Técnica Prueba", titulo: "Técnica Prueba respondió un reclamo", detalle: "Colonia Ficticia: Se entregó en la casa de la par, portón verde", body: "Técnica Prueba respondió el reclamo #43 de ABONADA FICTICIA (99-01-03): «Se entregó en la casa de la par, portón verde».", entrega_reclamo_id: 43, reclamo_id: 43 }),
  mensaje(90, 55, { sender_name: "Control de entregas", titulo: "Lote de hoy sin cerrar", detalle: "Colonia Ficticia · Técnica Prueba", body: "El lote de Colonia Ficticia sigue abierto. Ciérralo antes de las 5:00 p. m.", entrega_lote_id: 31, lote_id: 31 }),
  mensaje(89, 130, { sender_user_id: 22, sender_name: "Técnico Ejemplo", titulo: "Te asignaron una inspección", detalle: "Barrio de Prueba · Fuga", body: "Inspección reasignada\nINS-2026-0008\nBarrio de Prueba", inspeccion_id: 8 }),
  mensaje(88, 2900, { sender_user_id: 9, sender_name: "Administración QA", body: "Mañana nos reunimos a las 7:00 a. m. en la oficina para repartir los barrios de la semana.\nLleven el teléfono cargado.", difusion: true }),
  mensaje(87, 1500, { sender_user_id: 22, sender_name: "Técnico Ejemplo", body: "Nuevo mensaje en #Campo de Técnico Ejemplo: Mañana llego a las 8, paso primero por la bodega.", read_at: hace(1400) }),
  mensaje(86, 1700, { sender_user_id: 9, sender_name: "Administración QA", titulo: "Todavía no lo entregas", detalle: "Abonado 9001 · Colonia Ficticia", body: "Documento pendiente", entrega_documento_id: 12, read_at: hace(1400) }),
  mensaje(85, 1800, { sender_name: "Reclamos de servicio", titulo: "3 reclamos atrasados", detalle: "El más antiguo: Sin agua · Barrio de Prueba · 9 días", body: "Hay 3 reclamos atrasados", servicio_alerta: true, read_at: hace(1400) }),
  mensaje(84, 1900, { sender_user_id: 9, sender_name: "Administración QA", titulo: "4 candidatos para hacer ficha", detalle: "Barrio de Prueba", body: "Te asignaron 4 candidatos", banco_asignacion: true, read_at: hace(1400) }),
  mensaje(83, 4000, { sender_user_id: 9, sender_name: "Administración QA", body: "Pasa por la oficina a recoger los planos nuevos cuando termines la ruta. Están en la mesa de la entrada, dentro del sobre amarillo.", read_at: hace(3900) }),
  mensaje(82, 4400, { sender_name: "Control de entregas", body: "Completado: Técnica Prueba terminó sus 8 barrios de este ciclo, con 1,204 documentos entregados.", difusion: true, read_at: hace(4300) }),
  ...Array.from({ length: 14 }, (_, i) => mensaje(81 - i, 6000 + i * 700, { sender_user_id: 21, sender_name: "Técnica Prueba", body: `Técnica Prueba respondió el reclamo #${30 - i} de ABONADO FICTICIO`, entrega_reclamo_id: 30 - i, read_at: hace(5000) }))
];
const accion = (id, minutos, actor, action, entity_type, entity_id, summary, final = false, enlace = { view: "entregas", loteId: 31 }) => ({ id, created_at: hace(minutos), actor_id: actor[0], actor_name: actor[1], action, entity_type, entity_id: String(entity_id), summary, final, enlace });
const A = [21, "técnica prueba uno"], B = [22, "técnico ejemplo dos"], C = [23, "operadora ficticia tres"];
const actividad = [
  accion(60, 4, A, "LOTE_CERRADO", "entrega", 31, "Lote #31 cerrado: Colonia Ficticia, 118 de 120 entregadas", true),
  accion(59, 26, B, "banco_clandestinos.sent_to_ficha", "inmueble", 700, "Candidato 99-01-05 pasó del banco a ficha", true, { view: "records", fichaId: 700 }),
  accion(58, 29, B, "inmueble.internal_notes_updated", "inmueble", 700, "Observaciones de 99-01-05", false, { view: "records", fichaId: 700 }),
  accion(57, 31, B, "inmueble.photo_attached", "inmueble", 700, "Foto de 99-01-05", false, { view: "records", fichaId: 700 }),
  accion(56, 2000, C, "map_point.created", "map_point", 12, "Punto GPS creado en Barrio de Prueba", false, { view: "map", puntoId: 12, jornada: diaDe(2000) }),
  accion(55, 1500, A, "inspeccion.finalized", "inspeccion", 8, "Inspección INS-2026-0008 finalizada", true, { view: "inspecciones", inspeccionId: 8 }),
  accion(54, 1620, C, "inspeccion.created", "inspeccion", 9, "Inspección INS-2026-0009 creada", false, { view: "inspecciones", inspeccionId: 9 })
];
export const responderCampana = (ruta, init, modo) => {
  const metodo = init?.method || "GET";
  const vacia = modo === "vacia";
  if (ruta.startsWith("/map-points/diary-groups")) return { groups: [10, 2000].map((minutos) => ({ key: diaDe(minutos), count: minutos === 10 ? 1 : 2, total: minutos === 10 ? 1 : 2 })) };
  if (/^\/map-points(\?|$)/.test(ruta) && metodo === "GET") { const dia = new URLSearchParams(ruta.split("?")[1]).get("date"); return puntosQa.filter((punto) => !dia || punto.diary_date === dia); }
  if (ruta === "/clandestinos/fichas/por-ids") return { items: JSON.parse(init.body).ids.map((id) => ({ id, clave_catastral: "99-01-05", nombre_catastral: "ABONADA FICTICIA", barrio_colonia: "Barrio de Prueba", estado_operativo: "pending", estado_padron: "clandestino", created_at: hace(900), updated_at: hace(20) })), skipped: [] };
  const leer = ruta.match(/^\/profile\/messages\/(\d+)\/read$/);
  if (leer) {
    if (modo === "falla") return { falla: true };
    const uno = mensajes.find((fila) => fila.id === Number(leer[1]));
    if (uno) uno.read_at = new Date().toISOString();
    (window.__leidos ||= []).push(Number(leer[1]));
    return { ok: true };
  }
  if (ruta === "/profile/avisos/quitar") {
    if (modo === "falla" || window.__fallarQuitar) return { falla: true };
    const { ids, quitado = true } = JSON.parse(init.body);
    for (const fila of mensajes) if (ids.includes(fila.id)) { fila.quitado = quitado; if (quitado) fila.read_at ||= new Date().toISOString(); }
    (window.__quitados ||= []).push({ ids, quitado });
    return { quitados: ids.length };
  }
  if (ruta === "/profile" && metodo === "GET") return modo === "falla" ? { falla: true } : { messages: vacia ? [] : mensajes, unread_count: vacia ? 0 : mensajes.filter((fila) => !fila.read_at).length };
  if (ruta === "/profile/avisos") return modo === "falla" ? { falla: true } : vacia ? [] : mensajes;
  if (ruta.startsWith("/admin/team-activity/seen")) return { ok: true };
  if (/^\/admin\/team-activity(\?|$)/.test(ruta)) return modo === "falla" ? { falla: true } : { items: vacia ? [] : actividad, unread: vacia ? 0 : 3, seen_at: hace(40), tecnicos: [], total: actividad.length };
  if (ruta.startsWith("/clandestinos/regularizaciones")) return { total: vacia ? 0 : 128, version: "qa" };
  if (ruta.startsWith("/claves/cobranza?resumen")) return { comparado: true, nuevos: vacia ? 0 : 7, revisar: 0, inconsistencias: vacia ? 0 : 3648, corte: "qa" };
  return undefined;
};
