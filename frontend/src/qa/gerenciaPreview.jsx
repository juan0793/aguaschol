import React from "react";
import ReactDOM from "react-dom/client";
import App from "../App";
import { qaManagerReport } from "./gerenciaReportsFixture.js";
import "../styles.css";
import "../components/sidebar/sidebar.css";
import "../styles/audit-console.css";

// Fixtures exclusivamente para esta página QA; ninguna petición sale al backend.
const user = { id: 9999, role: "gerente", full_name: "Ana Prueba", username: "gerencia.qa", is_active: true };
if (new URLSearchParams(location.search).has("actualizacion")) window.__controlAguasForceUpdate = true;
if (new URLSearchParams(location.search).has("bienvenida")) sessionStorage.setItem("aguaschol-bienvenida", "9999");
if (new URLSearchParams(location.search).has("admin")) Object.assign(user, { role: "admin", full_name: "Administración de prueba", username: "admin.qa" });
if (new URLSearchParams(location.search).has("role-preview")) user.preview = { original_role: "admin", read_only: true, expires_at: new Date(Date.now() + 15 * 60000).toISOString(), expired: false };
const session = { token: "qa-gerencia-local", user };
const previousAuth = localStorage.getItem("aguaschol-auth");
localStorage.setItem("aguaschol-auth", JSON.stringify(session));
addEventListener("pagehide", () => {
  if (previousAuth && !previousAuth.includes("qa-gerencia-local")) localStorage.setItem("aguaschol-auth", previousAuth);
  else localStorage.removeItem("aguaschol-auth");
});
// Mantiene la página QA durante recargas de Vite y cambios de vista del shell.
const qaPath = location.pathname;
const replaceHistory = history.replaceState.bind(history);
history.replaceState = (state, title, url) => replaceHistory(state, title, `${qaPath}${new URL(url || location.href, location.href).hash}`);
let failReads = false;
let qaHitosPolls = 0;
let qaFallasRevisadas = false;
const barrio = (name, count) => ({ barrio_colonia: name, total_registros: count, deuda: { capital: 6000, intereses: 3000, total: 9000, deudores: 6, criticos: 2 }, servicios: [{ field: "agua", label: "Agua potable", active: count, inactive: 0, unknown: 0, deuda: { total: 9000 } }] });
const tecnico = { responsable_id: 1, responsable_nombre: "Carlos Prueba" };
const lote = { ...tecnico, id: 9, estado: "CERRADO", barrio_nombre: "Barrio de prueba A", fecha: "2026-10-09",
  tipo_documento: "FACTURA", total_asignadas: 60, total_entregadas: 58, total_sobrantes: 2, pendientes: 1,
  closed_at: "2026-10-09T22:24:21Z", closed_by_nombre: "Supervisión de prueba",
  saldo_sobrantes: { cuentas: 2, con_saldo: 2, total: 1122263.39, capital: 493395.93, mora: 628867.46, total_pendiente: 85777.08 },
  no_entregadas: ["PENDIENTE", "REENTREGADA"].map((estado, i) => ({
    id: i + 1, lote_id: 9, fecha_lote: "2026-10-09", barrio_nombre: "Barrio de prueba A", estado, numero_abonado: String(4200 + i),
    abonado_nombre: "Cuenta de prueba " + (i + 1), motivo: "CASA_CERRADA", dias_pendiente: 1,
    saldo: { encontrado: true, total: i ? 1036486.31 : 85777.08, capital: i ? 452197.93 : 41198, mora: i ? 584288.38 : 44579.08 }
  })) };
const data = {
  "/entregas/config": { permissions: { can_view_all: true }, motivos: [], plantillas_aviso: [] },
  "/entregas/lotes": { items: [lote], total_pages: 1 },
  "/entregas/lotes/9": lote,
  "/entregas/no-entregadas": { total: 1, items: [lote.no_entregadas[0]], total_pages: 1 },
  "/entregas/no-entregadas/1": { ...lote.no_entregadas[0], intentos: [] },
  "/entregas/avance-mes": { desde: "2026-10-01", hasta: "2026-10-09", proxima_jornada: "2026-10-12",
    hoy: { lotes: 1, abiertos: 0, asignadas: 60, entregadas: 58 }, total: 2, entregados: 1, pendientes: 1, porcentaje: 50,
    documentos_entregados: 58, en_curso: 0, barrios: [
      { ...tecnico, nombre: lote.barrio_nombre, codigo: "A", entregadas: 58, estado: "entregado", lotes_cerrados: [9], lotes_abiertos: [] },
      { ...tecnico, nombre: "Barrio de prueba B", codigo: "B", estado: "pendiente", lotes_cerrados: [], lotes_abiertos: [] }
    ] },
  "/auth/me": { user },
  "/claves/services/report": { summary: { total_records: 978, total_barrios: 12, deuda: { capital: 68400, intereses: 31500, total: 99900, deudores: 228, criticos: 4 } }, barrios: ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"].map((letra, i) => ({ ...barrio(`Barrio de prueba ${letra}`, 120 - i * 7), deuda: { capital: 9000 - i * 600, intereses: 4000 - i * 250, total: 13000 - i * 850, deudores: 30 - i * 2, criticos: 4 } })) },
  "/claves/meta": { updated_at: "2026-10-10T12:00:00Z" },
  "/inspecciones/resumen": { creadas_mes: 12, finalizadas_mes: 8, creadas_mes_anterior: 9, finalizadas_mes_anterior: 10, asignadas: 4, en_proceso: 3, seguimiento: 2, mas_antigua_asignada_dias: 9, carga_tecnicos: [{ tecnico_id: 1, nombre: "Técnico de prueba A", activas: 7 }, { tecnico_id: 2, nombre: "Técnico de prueba B", activas: 3 }] },
  "/entregas/resumen": { entregadas: 142, pendientes: 18, vencidas: 3, lotes_abiertos: 2, efectividad: 60, comparativo: { asignadas: 210, efectividad: 55.2 }, por_barrio: [["Barrio de prueba A", 60, 52], ["Barrio de prueba B", 48, 38], ["Barrio de prueba C", 40, 28], ["Barrio de prueba D", 36, 22], ["Barrio de prueba E", 30, 15]].map(([barrio_nombre, asignadas, entregadas]) => ({ barrio_nombre, asignadas, entregadas, efectividad: Math.round(entregadas / asignadas * 10000) / 100 })), por_dia: Array.from({ length: 12 }, (_, i) => ({ fecha: `2026-10-${String(i + 1).padStart(2, "0")}`, asignadas: 20, entregadas: 12, no_entregadas: 3 })) },
  "/clandestinos/fichas": { total: 64, items: [] },
  "/map-points/diary-groups": { groups: [{ key: "2026-10-10", total: 142 }] },
  "/admin/team-activity": { items: [{ id: 1, summary: "Inspección finalizada — prueba", actor_name: "Técnico de prueba" }], total: 1, tecnicos: [["Técnico de prueba A", 14, 2, 8], ["Técnico de prueba B", 9, 1, 26], ["Técnico de prueba C", 5, 0, 95], ["Técnico de prueba D", 3, 0, 180]].map(([nombre, hoy, finalizados, minutos], id) => ({ id: id + 1, nombre, hoy, total: hoy, finalizados, ultima: new Date(Date.now() - minutos * 60000).toISOString() })), categorias: {}, dias: [] },
  "/railway/summary": { period: { start: "2026-10-09T06:00:00Z", end: "2026-11-09T06:00:00Z", updatedAt: new Date().toISOString() }, currentUsage: 2.36, estimatedUsage: 18.4 },
  "/barrios": [], "/claves/services/accounts": { cuentas: [], total_cuentas: 0 }
};
const fetchReal = window.fetch.bind(window);
window.fetch = async (url, options = {}) => {
  if (options.signal?.aborted) throw new DOMException("Cancelado", "AbortError");
  const path = new URL(String(url), location.origin).pathname.replace(/^\/api/, "");
  if (/\.(ttf|png)$/.test(path)) return fetchReal(url, options); // letras y logo de las hojas
  if (failReads && path !== "/auth/me") return new Response(JSON.stringify({ message: "Fallo de lectura simulado en QA." }), { status: 503, headers: { "Content-Type": "application/json" } });
  if (path === "/admin/team-activity" && String(url).includes("hitos=1")) {
    qaHitosPolls += 1;
    const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
    const base = [
      { id: 101, action: "inspeccion.finalized", categoria: "inspecciones", actor_name: "Técnico de prueba A", summary: "Inspección #28 finalizada", enlace: { view: "inspecciones" }, created_at: ago(6) },
      { id: 100, action: "LOTE_CERRADO", categoria: "entregas", actor_name: "Técnico de prueba B", summary: "Lote BO. de prueba A · 52 de 60", enlace: { view: "entregas", loteId: 9 }, created_at: ago(34) },
      { id: 99, action: "banco_clandestinos.sent_to_ficha", categoria: "fichas", actor_name: "Técnico de prueba C", summary: "Clave 00-00-014 pasó a ficha", enlace: { view: "banco" }, created_at: ago(95) },
      { id: 98, action: "technical_report.created", categoria: "fichas", actor_name: "Técnico de prueba A", summary: "Reporte técnico en Colonia de prueba D", enlace: null, created_at: ago(180) }
    ];
    const items = qaHitosPolls > 1 ? [{ id: 102, action: "LOTE_CERRADO", categoria: "entregas", actor_name: "Técnico de prueba D", summary: "Lote Barrio de prueba E · 15 de 30", enlace: { view: "entregas", loteId: 10 }, created_at: ago(0) }, ...base] : base;
    return new Response(JSON.stringify({ items, unread: qaHitosPolls > 1 ? 3 : 2, seen_at: ago(60), has_more: false, tecnicos: [] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (path === "/admin/team-activity/seen") return new Response(JSON.stringify({ seen_at: new Date().toISOString() }), { status: 200, headers: { "Content-Type": "application/json" } });
  if (path === "/fallas/revisadas") { qaFallasRevisadas = true; return new Response(JSON.stringify({ revisadas: 4 }), { status: 200, headers: { "Content-Type": "application/json" } }); }
  if (path === "/fallas") {
    const hace = (min) => new Date(Date.now() - min * 60000).toISOString();
    const items = qaFallasRevisadas ? [] : [
      { id: 4, user_id: 11, user_nombre: "Técnico de prueba A", user_rol: "operator", origen: "dispositivo", tipo: "sin_conexion", metodo: "POST", ruta: "/api/map-points", accion: "Guardar punto GPS", codigo: null, mensaje: "Sin conexión con el servidor.", veces: 3, ocurrido_en: hace(12), revisada: false },
      { id: 3, user_id: 12, user_nombre: "Técnico de prueba B", user_rol: "validadora_campo", origen: "servidor", tipo: "rechazada", metodo: "POST", ruta: "/api/entregas/lotes/41/cerrar", accion: "Cerrar lote #41", codigo: 409, mensaje: "El lote ya estaba cerrado.", veces: 1, ocurrido_en: hace(48), revisada: false },
      { id: 2, user_id: 13, user_nombre: "Técnico de prueba C", user_rol: "operator", origen: "servidor", tipo: "rechazada", metodo: "POST", ruta: "/api/inspecciones/28/finalizar", accion: "Finalizar inspección #28", codigo: 404, mensaje: "Inspección no encontrada.", veces: 1, ocurrido_en: hace(130), revisada: false },
      { id: 1, user_id: 11, user_nombre: "Técnico de prueba A", user_rol: "operator", origen: "servidor", tipo: "error_servidor", metodo: "PUT", ruta: "/api/inmuebles/12", accion: "Editar ficha #12", codigo: 500, mensaje: "Error interno del servidor.", veces: 2, ocurrido_en: hace(300), revisada: false }
    ];
    return new Response(JSON.stringify({ items, total: items.length, sin_revisar: items.length, por_tipo: qaFallasRevisadas ? {} : { sin_conexion: 1, rechazada: 2, error_servidor: 1 }, personas: [{ id: 11, nombre: "Técnico de prueba A", sin_revisar: 2, total: 2 }, { id: 12, nombre: "Técnico de prueba B", sin_revisar: 1, total: 1 }, { id: 13, nombre: "Técnico de prueba C", sin_revisar: 1, total: 1 }], pagina: 1, por_pagina: 30 }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  if (path === "/reports/manager" && options.method === "POST") {
    const filters = JSON.parse(options.body);
    return new Response(JSON.stringify(qaManagerReport(filters)), { status: 201, headers: { "Content-Type": "application/json" } });
  }
  if (/^\/reports\/manager\/RPT-.*\/events$/.test(path)) return new Response("{\"ok\":true}", { status: 200, headers: { "Content-Type": "application/json" } });
  const result = data[path];
  if (path === "/entregas/resumen") {
    const params = new URL(String(url), location.origin).searchParams;
    const from = params.get("fecha_desde");
    const to = params.get("fecha_hasta");
    const days = Number(to?.slice(-2)) || 12;
    return new Response(JSON.stringify({ ...result, asignadas: days * 20, entregadas: days * 12, por_dia: Array.from({ length: days }, (_, i) => ({ fecha: `${from?.slice(0, 7)}-${String(i + 1).padStart(2, "0")}`, asignadas: 20, entregadas: 12, no_entregadas: 3 })) }), { status: 200, headers: { "Content-Type": "application/json" } });
  }
  return new Response(JSON.stringify(result ?? { message: "Ruta fuera del fixture QA." }), { status: result == null ? 503 : 200, headers: { "Content-Type": "application/json" } });
};
ReactDOM.createRoot(document.getElementById("root")).render(<><div style={{ background: "#fff2cd", padding: "5px 12px", fontSize: 12 }}>QA local · Datos sintéticos. <button type="button" onClick={() => { failReads = true; }}>Simular error de lectura</button> <button type="button" onClick={() => { failReads = false; }}>Restablecer API de prueba</button></div><App /></>);
// QA: ?vista=informes&informe=<tipo>&pestana=<texto> abre Consultas e informes con los mismos clics de una persona.
const qaParams = new URLSearchParams(location.search);
if (qaParams.get("vista") === "informes") {
  const click = (selector, text) => [...document.querySelectorAll(selector)].find((node) => !text || node.textContent.includes(text))?.click();
  setTimeout(() => click(".manager-reports-link"), 1200);
  if (qaParams.get("informe")) setTimeout(() => click(".mr-index button", qaParams.get("informe")), 1800);
  if (qaParams.get("pestana")) setTimeout(() => click(".mr-tabs button", qaParams.get("pestana")), 2600);
}
// QA: ?gerencia=cartera abre la pestaña "Cartera y padrón".
if (qaParams.get("gerencia") === "cartera") setTimeout(() => [...document.querySelectorAll(".manager-tabs button")].find((node) => node.textContent.includes("Cartera"))?.click(), 1400);
// QA: ?campana=1 abre la campana de Gerencia.
if (qaParams.get("campana") === "1") setTimeout(() => document.querySelector(".mn-bell")?.click(), 2000);
// QA: ?fallas abre "Fallas del equipo"; ?fallas=icono abre el panel del icono.
if (qaParams.has("fallas")) {
  setTimeout(() => document.querySelector(".fi-button")?.click(), 1800);
  if (qaParams.get("fallas") === "pantalla") setTimeout(() => document.querySelector(".fi-panel footer button")?.click(), 2400);
}
