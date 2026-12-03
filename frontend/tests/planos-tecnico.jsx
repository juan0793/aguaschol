import React from "react";
import ReactDOM from "react-dom/client";
import { Toaster } from "sonner";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import "../src/styles.css";
import PlanosWorkspace from "../src/modules/planos/PlanosWorkspace";

// Banco de Planos y croquis › Por técnico, con datos de mentira: técnicos y barrios
// ficticios (códigos 80–88), planos base generados aquí y una versión publicada.
// Abre `tests/planos-tecnico.html` y toca "Por técnico".
// - window.__registro guarda los POST a /entregas/reparto/lote.
const personal = [
  { id: 31, nombre_completo: "Técnica Prueba Uno", activo: true },
  { id: 32, nombre_completo: "Técnico Prueba Dos", activo: true },
  { id: 33, nombre_completo: "Técnico Prueba Tres", activo: true },
  { id: 34, nombre_completo: "Técnica Nueva Cuatro", activo: true }
];
let reparto = [
  ["80", "Bo. Ficticio Norte", 820, 31, 1], ["81", "Col. Ejemplo", 640, 31, 2], ["82", "Bo. de Prueba", 410, 31, 3], ["83", "Res. Imaginaria", 220, 31, null],
  ["84", "Col. Muestra", 900, 32, 1], ["85", "Bo. Simulado", 300, 32, 2],
  ["86", "Col. Borrador", 510, 33, 1], ["87", "Bo. Maqueta", 260, 33, 2], ["88", "Col. Patrón", 120, null, null]
].map(([codigo, nombre, claves, responsable_id, orden_ruta]) => ({ codigo, nombre, claves, responsable_id, orden_ruta }));
const planos = ["80", "81", "82", "84", "86", "87"].map((codigo, i) => ({ id: 100 + i, codigo_barrio: codigo.padStart(2, "0"), nombre_barrio: reparto.find((b) => b.codigo === codigo).nombre.toUpperCase(), archivo_pdf: `/uploads/planos/${codigo}.pdf`, estado: "pendiente" }));
const versiones = [
  { id: 900, barrio_id: 101, numero_version: 2, estado: "publicado", nombre_barrio: "COL. EJEMPLO", archivo_pdf_final: "/uploads/planos/81-v2.pdf" },
  { id: 899, barrio_id: 101, numero_version: 1, estado: "aprobado", nombre_barrio: "COL. EJEMPLO", archivo_pdf_final: "" }
];

const planoPdf = async (nombre, actualizado) => {
  const doc = await PDFDocument.create();
  const pagina = doc.addPage([792, 612]);
  const fuente = await doc.embedFont(StandardFonts.HelveticaBold);
  pagina.drawRectangle({ x: 30, y: 30, width: 732, height: 552, borderColor: rgb(0.2, 0.3, 0.4), borderWidth: 2 });
  for (let i = 0; i < 8; i += 1) pagina.drawRectangle({ x: 70 + (i % 4) * 170, y: 80 + Math.floor(i / 4) * 220, width: 140, height: 180, borderColor: rgb(0.5, 0.55, 0.6), borderWidth: 1 });
  pagina.drawText(`${actualizado ? "Mapa actualizado v2" : "Plano base"} · ${nombre}`, { x: 50, y: 560, size: 18, font: fuente, color: actualizado ? rgb(0.1, 0.5, 0.35) : rgb(0.1, 0.2, 0.35) });
  return doc.save();
};

window.__registro = [];
const json = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta, opciones = {}) => {
  await new Promise((resolve) => setTimeout(resolve, 150));
  const camino = String(ruta).split("?")[0];
  if (camino === "/planos/barrios") return json({ barrios: planos });
  if (camino === "/planos/asignaciones/mias") return json({ barrios: planos });
  if (camino === "/planos/versiones") return json({ versiones });
  if (camino === "/planos/revision/pendientes") return json({ versiones: [] });
  if (camino === "/entregas/personal") return json(personal);
  if (camino === "/entregas/reparto") return json({ barrios: reparto, total_claves: 0, actualizado_en: null });
  if (camino === "/entregas/reparto/lote") {
    const cuerpo = JSON.parse(opciones.body);
    window.__registro.push(cuerpo);
    const porCodigo = new Map(cuerpo.asignaciones.map((item) => [item.barrio_codigo, item]));
    reparto = reparto.map((barrio) => (porCodigo.has(barrio.codigo) ? { ...barrio, responsable_id: porCodigo.get(barrio.codigo).responsable_id || null, orden_ruta: porCodigo.get(barrio.codigo).orden_ruta || null } : barrio));
    return json({ guardadas: cuerpo.asignaciones.length });
  }
  const plano = camino.match(/\/uploads\/planos\/(\d+)(-v2)?\.pdf$/);
  if (plano) {
    if (plano[1] === "86") return new Response("no existe", { status: 404 });
    const bytes = await planoPdf(reparto.find((b) => b.codigo === plano[1])?.nombre || plano[1], Boolean(plano[2]));
    return new Response(bytes, { status: 200, headers: { "Content-Type": "application/pdf" } });
  }
  return json({ message: `Sin datos de prueba para ${camino}` }, 404);
};

ReactDOM.createRoot(document.getElementById("root")).render(
  <main style={{ padding: 20, background: "#f4f7fb", minHeight: "100vh" }}>
    <Toaster position="top-right" richColors />
    <PlanosWorkspace apiFetch={apiFetch} isAdmin users={[]} />
  </main>
);
