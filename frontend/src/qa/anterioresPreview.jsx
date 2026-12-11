import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import EntregasPage from "../modules/entregas/pages/EntregasPage";
import "../modules/entregas/styles/entregas.css";
import { addDaysIso, toLocalIsoDate } from "../modules/entregas/utils/entregasDate";

// Banco de la pestaña Anteriores de Control de entregas. Datos de mentira
// (técnicos "Prueba", barrios "Ficticio") con la forma real de /entregas/lotes,
// incluida la serie `por_dia`. Abre `qa-anteriores.html#entregas/historial`.
// - ?rol=tecnico: sin saldo y con "Cerrar lote" en lo propio.
// - ?vacio=1: no hay lotes anteriores.   ?falla=1: la consulta falla.
// - ?lento=1: cada respuesta tarda 1.2 s (para ver las transiciones).
const parametros = new URLSearchParams(location.search);
const tecnico = parametros.get("rol") === "tecnico";
const HOY = toLocalIsoDate();
const demora = parametros.has("lento") ? 1200 : 180;

const personas = ["Luis Prueba Herrera", "Karen Melissa Prueba Maradiaga", "Oscar Prueba Álvarez", "Sindy Prueba", "Elmer Prueba Gómez", "Diego Prueba Zaldaña", "Técnica Prueba con un Nombre Bastante Largo"].map((nombre, i) => ({ id: 30 + i, nombre_completo: nombre, user_id: i === 3 ? null : 100 + i }));
const barrios = ["Bo. Ficticio Centro", "Col. Prueba Norte", "Res. Imaginaria del Valle", "Bo. de Prueba", "Col. Ficticia Las Flores", "Bo. Inventado San Juan", "Col. Ensayo Primero de Mayo", "Res. Ficticia del Lago con Nombre Largo"];

// Pseudoaleatorio fijo para que el banco sea igual en cada carga.
let semilla = 7;
const azar = () => { semilla = (semilla * 16807) % 2147483647; return (semilla - 1) / 2147483646; };

let lotes = [];
let id = 400;
for (let atras = 75; atras >= 1; atras -= 1) {
  const fecha = addDaysIso(HOY, -atras);
  const domingo = new Date(`${fecha}T12:00:00`).getDay() === 0;
  if (domingo && azar() > 0.15) continue;
  const cuantos = domingo ? 1 : 2 + Math.floor(azar() * 5);
  for (let n = 0; n < cuantos; n += 1) {
    const p = Math.floor(azar() * personas.length);
    const asignadas = 40 + Math.floor(azar() * 360);
    const abierto = atras <= 6 && azar() < 0.12;
    const sobrantes = abierto ? 0 : Math.floor(asignadas * (azar() < 0.2 ? 0.08 : 0.025) * azar());
    const entregadas = asignadas - sobrantes;
    id += 1;
    lotes.push({
      id, fecha, responsable_id: personas[p].id, responsable_nombre: personas[p].nombre_completo, responsable_user_id: personas[p].user_id,
      barrio_codigo: String(80 + (id % barrios.length)), barrio_nombre: barrios[id % barrios.length], tipo_documento: azar() < 0.8 ? "FACTURA" : "NOTA_COBRO",
      estado: abierto ? "ABIERTO" : azar() < 0.1 ? "REVISADO" : "CERRADO",
      total_asignadas: asignadas, total_sobrantes: sobrantes, total_entregadas: abierto ? 0 : entregadas,
      efectividad: abierto ? 0 : Math.round((entregadas / asignadas) * 1000) / 10, total_detalle: abierto ? Math.floor(azar() * 4) : sobrantes, pendientes: abierto ? 0 : Math.floor(sobrantes * azar()),
      saldo_sobrantes: sobrantes ? { cuentas: sobrantes, total: sobrantes * 410.35, mora: sobrantes * 120.1 } : null
    });
  }
}
if (parametros.has("vacio")) lotes = [];
lotes.sort((a, b) => (a.fecha === b.fecha ? b.id - a.id : a.fecha < b.fecha ? 1 : -1));

const resumenDe = (items) => {
  const cerrados = items.filter((l) => l.estado !== "ABIERTO");
  return {
    total: items.length, responsables: new Set(items.map((l) => l.responsable_id)).size,
    asignadas: items.reduce((s, l) => s + l.total_asignadas, 0), abiertos: items.length - cerrados.length,
    entregadas: cerrados.reduce((s, l) => s + l.total_asignadas - l.total_sobrantes, 0), sobrantes: cerrados.reduce((s, l) => s + l.total_sobrantes, 0)
  };
};
const porDia = (items) => {
  const dias = new Map();
  for (const l of items) {
    const d = dias.get(l.fecha) || { fecha: l.fecha, lotes: 0, abiertos: 0, asignadas: 0, en_ruta: 0, entregadas: 0, sobrantes: 0 };
    const abierto = l.estado === "ABIERTO";
    d.lotes += 1; d.asignadas += l.total_asignadas;
    if (abierto) { d.abiertos += 1; d.en_ruta += l.total_asignadas; } else { d.entregadas += l.total_asignadas - l.total_sobrantes; d.sobrantes += l.total_sobrantes; }
    dias.set(l.fecha, d);
  }
  return [...dias.values()].sort((a, b) => (a.fecha < b.fecha ? -1 : 1));
};

const permisos = tecnico
  ? { can_create_lote: true, can_edit_lote: true, can_close_own_lote: true, can_manage_seguimiento: true, can_view_all: false, can_view_saldo: false }
  : { can_manage_personal: true, can_create_lote: true, can_edit_lote: true, can_close_own_lote: true, can_force_close: true, can_reopen_lote: true, can_delete_lote: true, can_close_ciclo: true, can_view_descartes: true, can_manage_exclusiones: true, can_manage_seguimiento: true, can_generate_report: true, can_manage_reparto: true, can_correct_report: true, can_view_all: true, can_view_saldo: true, can_send_aviso: true, can_view_prioridad: true, prioridad_alcance: "todos" };
const config = {
  tipos_documento: ["FACTURA", "NOTA_COBRO"], jornada: { fecha: HOY }, estados_lote: ["ABIERTO", "CERRADO", "REVISADO"], estados_no_entregada: ["PENDIENTE"], estados_en_seguimiento: ["PENDIENTE"],
  resultados_intento: [], tipos_personal: [], motivos: [], barrios: barrios.map((barrio, i) => ({ codigo: String(80 + i), barrio })), semana_actual: { fecha_inicio: HOY, fecha_fin: HOY },
  ciclo: { fecha_inicio: addDaysIso(HOY, -18), dias_abierto: 18 }, personal_vinculado: tecnico ? { id: 31, nombre_completo: personas[1].nombre_completo } : null,
  barrios_por_responsable: {}, plantillas_aviso: [], exclusiones: [], permissions: permisos
};

window.__registro = [];
const respuesta = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta = "") => {
  const [camino, consulta = ""] = String(ruta).split("?");
  const q = new URLSearchParams(consulta);
  await new Promise((resolve) => window.setTimeout(resolve, camino === "/entregas/lotes" ? demora : 120));
  window.__registro.push(ruta);
  if (camino === "/entregas/config") return respuesta(config);
  if (camino === "/entregas/resumen") return respuesta({ periodo: { fecha_inicio: HOY, fecha_fin: HOY }, por_barrio: [], por_dia: [] });
  if (camino === "/entregas/avance-mes") return respuesta({ message: "Sin avance del mes en este banco." }, 404);
  if (camino === "/entregas/personal") return respuesta(personas.map((p) => ({ ...p, activo: 1, tipo_personal: "TECNICO" })));
  if (/^\/entregas\/lotes\/\d+$/.test(camino)) {
    const encontrado = lotes.find((l) => String(l.id) === camino.split("/").pop());
    window.__abierto = encontrado?.id;
    return encontrado ? respuesta({ ...encontrado, no_entregadas: [], intentos: [] }) : respuesta({ message: "No existe." }, 404);
  }
  if (camino === "/entregas/lotes") {
    if (q.get("fecha_desde") === HOY && q.get("fecha_hasta") === HOY) return respuesta({ items: [], total: 0, resumen: resumenDe([]) });
    if (parametros.has("falla")) return respuesta({ message: "No se pudo conectar con el servidor." }, 503);
    const texto = (q.get("q") || "").toLowerCase();
    const rango = lotes.filter((l) => (!q.get("fecha_desde") || l.fecha >= q.get("fecha_desde")) && (!q.get("fecha_hasta") || l.fecha <= q.get("fecha_hasta"))
      && (!q.get("estado") || l.estado === q.get("estado")) && (!q.get("responsable_id") || String(l.responsable_id) === q.get("responsable_id"))
      && (!q.get("barrio_codigo") || l.barrio_codigo === q.get("barrio_codigo")) && (!q.get("tipo_documento") || l.tipo_documento === q.get("tipo_documento"))
      && (!texto || l.responsable_nombre.toLowerCase().includes(texto) || l.barrio_nombre.toLowerCase().includes(texto)));
    const desde = q.get("dia_desde");
    const hasta = q.get("dia_hasta") || desde;
    const items = desde ? rango.filter((l) => l.fecha >= desde && l.fecha <= hasta) : rango;
    const limite = Number(q.get("limit")) || 25;
    const pagina = Number(q.get("page")) || 1;
    return respuesta({
      ...(q.get("por_dia") === "1" ? { por_dia: porDia(rango) } : {}),
      items: items.slice((pagina - 1) * limite, pagina * limite), total: items.length, page: pagina, limit: limite,
      total_pages: Math.max(Math.ceil(items.length / limite), 1), resumen: resumenDe(items)
    });
  }
  if (camino === "/entregas/no-entregadas") return respuesta({ items: [], total: 0 });
  return respuesta({ items: [], total: 0, resumen: resumenDe([]) });
};

if (!location.hash) location.hash = "#entregas/historial";
ReactDOM.createRoot(document.getElementById("root")).render(
  <EntregasPage apiFetch={apiFetch} session={{ user: { id: tecnico ? 101 : 1, role: tecnico ? "validadora_campo" : "admin", full_name: tecnico ? personas[1].nombre_completo : "Administración de prueba" } }} showAlert={(mensaje) => console.log("[aviso]", mensaje)} />
);
