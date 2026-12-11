import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import EntregasPage from "../modules/entregas/pages/EntregasPage";
import "../modules/entregas/styles/entregas.css";
import { toLocalIsoDate } from "../modules/entregas/utils/entregasDate";

// Banco de la pestaña Hoy de Control de entregas. Datos de mentira (técnicos
// "Prueba", barrios "Ficticio"), con la forma real de /entregas/lotes.
// Abre `qa-hoy.html#entregas/lotes`.
// - ?rol=tecnico: técnico con un lote propio abierto y otro de alguien sin usuario.
// - ?vacio=1: todavía no hay lotes hoy.  ?muchos=1: siete técnicos.
// - ?todo=1: todos los lotes cerrados.   ?falla=1: la consulta de hoy falla.
const parametros = new URLSearchParams(location.search);
const tecnico = parametros.get("rol") === "tecnico";
const HOY = toLocalIsoDate();
const a = (hora, minuto = 0) => { const d = new Date(`${HOY}T00:00:00`); d.setHours(hora, minuto); return d.toISOString(); };

const personas = ["Luis Prueba Herrera", "Karen Melissa Prueba Maradiaga", "Oscar Prueba Álvarez", "Sindy Prueba", "Elmer Prueba Gómez", "Diego Prueba Zaldaña", "Técnica Prueba con un Nombre Bastante Largo"].map((nombre, i) => ({ id: 30 + i, nombre_completo: nombre, user_id: i === 3 ? null : 100 + i }));
const lote = (id, p, barrio, asignadas, sobrantes, abre, cierra, tipo = "FACTURA") => {
  const persona = personas[p];
  const abierto = !cierra;
  const entregadas = abierto ? 0 : asignadas - sobrantes;
  return {
    id, fecha: HOY, responsable_id: persona.id, responsable_nombre: persona.nombre_completo, responsable_user_id: persona.user_id,
    barrio_codigo: String(80 + id % 20), barrio_nombre: barrio, tipo_documento: tipo, estado: abierto ? "ABIERTO" : "CERRADO",
    total_asignadas: asignadas, total_sobrantes: abierto ? 0 : sobrantes, total_entregadas: entregadas,
    efectividad: abierto ? 0 : Math.round((entregadas / asignadas) * 1000) / 10, total_detalle: 0, pendientes: abierto ? 0 : sobrantes,
    created_at: a(...abre), closed_at: cierra ? a(...cierra) : null
  };
};

let lotesHoy = [
  lote(330, 0, "Col. Ficticio Youteender", 70, 1, [7, 5], [15, 24]),
  lote(329, 0, "Col. Cristo de Prueba", 250, 5, [7, 2], [14, 51]),
  lote(328, 1, "Bo. Campo Ficticio", 170, 12, [7, 10], [15, 20]),
  lote(331, 2, "Res. Imaginaria del Norte", 410, 0, [8, 15], null),
  lote(332, 3, "Bo. de Prueba", 96, 0, [9, 40], null, "NOTA_COBRO")
];
if (parametros.has("muchos")) {
  lotesHoy = lotesHoy.concat([
    lote(333, 4, "Col. Ejemplo", 220, 9, [7, 30], [13, 5]),
    lote(334, 5, "Bo. Simulado Sur", 180, 2, [7, 45], [12, 40]),
    lote(335, 6, "Col. Demostración con un Nombre de Barrio Largo", 305, 0, [8, 0], null)
  ]);
}
if (parametros.has("todo")) lotesHoy = lotesHoy.map((l) => (l.estado === "ABIERTO" ? lote(l.id, personas.findIndex((p) => p.id === l.responsable_id), l.barrio_nombre, l.total_asignadas, 3, [8, 0], [16, 2]) : l));
if (parametros.has("vacio")) lotesHoy = [];
// El técnico (Karen) ve los suyos y los de quien no tiene usuario (Sindy).
const visibles = () => (tecnico ? lotesHoy.filter((l) => l.responsable_id === 31 || l.responsable_user_id == null) : lotesHoy);
if (tecnico) lotesHoy = lotesHoy.map((l) => (l.id === 328 ? lote(328, 1, "Bo. Campo Ficticio", 170, 0, [7, 10], null) : l)).concat([lote(327, 1, "Col. Prueba Vieja", 120, 4, [6, 50], [11, 15])]);

const resumenDe = (items) => {
  const cerrados = items.filter((l) => l.estado !== "ABIERTO");
  return {
    total: items.length, responsables: new Set(items.map((l) => l.responsable_id)).size,
    asignadas: items.reduce((s, l) => s + l.total_asignadas, 0), abiertos: items.length - cerrados.length,
    entregadas: cerrados.reduce((s, l) => s + l.total_asignadas - l.total_sobrantes, 0), sobrantes: cerrados.reduce((s, l) => s + l.total_sobrantes, 0)
  };
};

const permisos = tecnico
  ? { can_create_lote: true, can_edit_lote: true, can_close_own_lote: true, can_manage_seguimiento: true, can_view_all: false, can_view_saldo: false }
  : { can_manage_personal: true, can_create_lote: true, can_edit_lote: true, can_close_own_lote: true, can_force_close: true, can_reopen_lote: true, can_delete_lote: true, can_close_ciclo: true, can_view_descartes: true, can_manage_exclusiones: true, can_manage_seguimiento: true, can_generate_report: true, can_manage_reparto: true, can_correct_report: true, can_view_all: true, can_view_saldo: true, can_send_aviso: true, can_view_prioridad: true, prioridad_alcance: "todos" };
const config = {
  tipos_documento: ["FACTURA", "NOTA_COBRO"], jornada: { fecha: HOY }, estados_lote: ["ABIERTO", "CERRADO"], estados_no_entregada: ["PENDIENTE"], estados_en_seguimiento: ["PENDIENTE"],
  resultados_intento: [], tipos_personal: [], motivos: [], barrios: [], semana_actual: { fecha_inicio: HOY, fecha_fin: HOY },
  ciclo: { fecha_inicio: HOY.slice(0, 8) + "01", dias_abierto: 10 }, personal_vinculado: tecnico ? { id: 31, nombre_completo: personas[1].nombre_completo } : null,
  barrios_por_responsable: {}, plantillas_aviso: [], exclusiones: [], permissions: permisos
};

window.__registro = [];
const respuesta = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta = "", opciones = {}) => {
  await new Promise((resolve) => window.setTimeout(resolve, 150));
  const [camino, consulta = ""] = String(ruta).split("?");
  window.__registro.push(ruta);
  const q = new URLSearchParams(consulta);
  if (camino === "/entregas/config") return respuesta(config);
  if (camino === "/entregas/resumen") return respuesta({ periodo: { fecha_inicio: HOY, fecha_fin: HOY }, por_barrio: [], por_dia: [] });
  if (camino === "/entregas/avance-mes") return respuesta({ message: "Sin avance del mes en este banco." }, 404);
  if (camino === "/entregas/personal") return respuesta(personas.map((p) => ({ ...p, activo: 1, tipo_personal: "TECNICO" })));
  if (camino === "/entregas/plan") return respuesta({ fecha: HOY, hoy: HOY, propio: true, responsable: { id: 31, nombre: personas[1].nombre_completo }, ritmo: null, barrios: [{ codigo: "90", nombre: "Bo. Siguiente", estado: "pendiente", orden_ruta: 1, carga: null, anotado: false }] });
  if (/^\/entregas\/lotes\/\d+$/.test(camino)) {
    const encontrado = lotesHoy.find((l) => String(l.id) === camino.split("/").pop());
    window.__abierto = encontrado?.id;
    return encontrado ? respuesta({ ...encontrado, no_entregadas: [], intentos: [] }) : respuesta({ message: "No existe." }, 404);
  }
  if (camino === "/entregas/lotes" && q.get("fecha_desde") === HOY && q.get("fecha_hasta") === HOY) {
    if (parametros.has("falla")) return respuesta({ message: "No se pudo conectar con el servidor." }, 503);
    const items = visibles().filter((l) => !q.get("estado") || l.estado === q.get("estado"));
    return respuesta({ items, total: items.length, resumen: resumenDe(items) });
  }
  return respuesta({ items: [], total: 0, resumen: resumenDe([]) });
};

if (!location.hash) location.hash = "#entregas/lotes";
ReactDOM.createRoot(document.getElementById("root")).render(
  <EntregasPage apiFetch={apiFetch} session={{ user: { id: tecnico ? 101 : 1, role: tecnico ? "validadora_campo" : "admin", full_name: tecnico ? personas[1].nombre_completo : "Administración de prueba" } }} showAlert={(mensaje) => console.log("[aviso]", mensaje)} />
);
