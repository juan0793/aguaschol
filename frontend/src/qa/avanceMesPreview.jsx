import React from "react";
import ReactDOM from "react-dom/client";
import AvanceMes from "../modules/entregas/components/AvanceMes";
import "../styles.css";
import "../modules/entregas/styles/entregas.css";

// Datos sintéticos solo para QA: técnicos y barrios del reparto con estados de ejemplo.
const zonas = { "Carlos Osorto": 4, "Luis Fernando": 7, Alfredo: 6, "Diego Zaldaña": 8, "Oscar Álvarez": 11, Melissa: 7, Sayma: 12, "Elmer Gómez": 11, Sindy: 9 };
let codigo = 1;
const barrios = Object.entries(zonas).flatMap(([nombre, cantidad], persona) => Array.from({ length: cantidad }, (_, i) => {
  const estado = i < Math.round(cantidad * [0.75, 0.4, 0.5, 0.6, 0.3, 0.55, 0.45, 0.2, 0.35][persona]) ? "entregado" : i === cantidad - 1 && persona % 2 ? "en_curso" : "pendiente";
  const id = codigo++; return { codigo: String(id), nombre: `Barrio de prueba ${id}`, claves: 200, carga: { documentos: 100 + id * 4, fuente: "padron" }, responsable_id: persona + 1, responsable_nombre: nombre, estado, lotes: estado === "pendiente" ? 0 : 1, asignadas: estado === "pendiente" ? 0 : 180, entregadas: estado === "entregado" ? 172 : 0, lotes_cerrados: estado === "entregado" ? [100 + id] : [], lotes_abiertos: estado === "en_curso" ? [200 + id] : [] };
}));
const contar = (estado) => barrios.filter((barrio) => barrio.estado === estado).length;
const mes = { desde: "2026-10-01", hasta: "2026-10-12", total: barrios.length, entregados: contar("entregado"), en_curso: contar("en_curso"), pendientes: contar("pendiente"), porcentaje: Math.round(contar("entregado") / barrios.length * 1000) / 10, documentos_entregados: contar("entregado") * 172, ciclo_declarado: false, barrios };
mes.proxima_jornada = "2026-10-13";
mes.ritmo_tecnicos = Object.keys(zonas).map((_, i) => ({ responsable_id: i + 1, documentos_por_jornada: 185 }));
const lotes = barrios.filter((b) => b.estado !== "pendiente").map((b) => ({
  id: b.lotes_cerrados[0] || b.lotes_abiertos[0], responsable_id: b.responsable_id,
  fecha: b.lotes_abiertos.length ? mes.hasta : "2026-10-09", barrio_nombre: b.nombre,
  estado: b.lotes_abiertos.length ? "ABIERTO" : "CERRADO", total_asignadas: 180,
  total_entregadas: b.entregadas, total_sobrantes: 8, pendientes: b.lotes_cerrados.length ? 1 : 0
}));
const primero = lotes.find((lote) => lote.responsable_id === 8);
lotes.push({ ...primero, id: 501, fecha: "2026-10-08" });
const repetido = barrios.find((b) => b.lotes_cerrados.includes(primero.id));
repetido.lotes_cerrados.push(501);
repetido.entregadas += primero.total_entregadas;
mes.documentos_entregados += primero.total_entregadas;
const api = {
  lotes: async ({ responsable_id }) => ({ items: lotes.filter((lote) => lote.responsable_id === responsable_id).sort((a,b) => b.fecha.localeCompare(a.fecha)) }),
  noEntregadas: async ({ responsable_id }) => ({ items: lotes.filter((lote) => lote.responsable_id === responsable_id && lote.pendientes)
    .map((lote) => ({ id: lote.id, lote_id: lote.id, barrio_nombre: lote.barrio_nombre, fecha_lote: lote.fecha, abonado_nombre: "Abonado de prueba", dias_pendiente: 12 - Number(lote.fecha.slice(-2)) })) })
};
// La lista completa ya está visible. ?lista=N selecciona el tramo del técnico N.
// ?completo=1: Melissa (tramo 5) terminó todo; Alfredo (tramo 2) tiene un barrio a medias.
if (new URLSearchParams(location.search).get("completo")) {
  for (const barrio of barrios.filter((b) => [3, 6].includes(b.responsable_id))) Object.assign(barrio, { estado: "entregado", entregadas: 172, asignadas: 180, lotes: 1, lotes_abiertos: [], lotes_cerrados: [100 + Number(barrio.codigo)] });
  barrios.find((b) => b.responsable_id === 3).parcial = { facturas: 180, esperadas: 372 };
  mes.entregados = contar("entregado");
  mes.completados = [{ responsable_id: 6, nombre: "Melissa", barrios: 7, entregadas: 1204, lugar: 1, completado_en: "2026-10-11T21:40:00Z" }];
}
mes.tiempos = [{ responsable_id: 6, nombre: "Melissa", barrios: 7, terminados: 5, lugar: mes.completados?.length ? 1 : null, completado_en: mes.completados?.[0]?.completado_en || null, tiempos: { minutos: 830, documentos: 1204, efectividad: 96, barrios: [
  ["Colonia Ficticia", 300, 380], ["Barrio de Prueba Norte", 240, 410], ["Barrio Ejemplo Sur", 170, 234], ["Colonia Muestra", 120, 180]
].map(([nombre, minutos, documentos]) => ({ nombre, jornadas: 1, minutos, documentos, parte_tiempo: Math.round(minutos / 8.3), parte_documentos: Math.round(documentos / 12.04) })) } }];
for (const b of barrios) b.total = { registradas: b.parcial?.facturas ?? b.asignadas, anteriores: b.parcial?.esperadas ?? 190, corregido: Number(b.codigo) === 13 ? { facturas: 175, nota: "venían repetidas", por: "Admin de prueba", en: "2026-10-10T15:00:00Z" } : null };
api.corregirTotalBarrio = async (codigo, datos) => { window.__total = { codigo, ...datos }; const b = barrios.find((x) => x.codigo === codigo); b.total.corregido = { ...datos, por: "Admin de prueba", en: new Date().toISOString() }; b.parcial = null; };
api.quitarTotalBarrio = async (codigo) => { window.__total = { codigo, quitado: true }; barrios.find((x) => x.codigo === codigo).total.corregido = null; };
const qaLista = new URLSearchParams(location.search).get("lista");
if (qaLista && qaLista !== "todos") setTimeout(() => document.querySelectorAll(".ent-mes-grupo")[Number(qaLista)]?.click(), 800);
const raiz = ReactDOM.createRoot(document.getElementById("root"));
const dibujar = () => raiz.render(<main className="cl-module ent-module" style={{ maxWidth: 1280, margin: "24px auto", padding: "0 20px" }}><div className="ent-card ent-resumen-avance"><AvanceMes mes={mes} api={api} onDocumento={() => {}} onPlan={() => {}} onAbrirLote={() => {}} onTotal={() => dibujar()} notify={(texto) => { window.__aviso = texto; }} /></div></main>);
dibujar();
