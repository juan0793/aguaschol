import assert from "node:assert/strict";
import test from "node:test";
import { jsPDF } from "jspdf";
import { TOPE_ESPERA, columnasEspera, filtrosEnPalabras, gruposPorTecnico, tonoDe, totalesReclamos } from "./reclamosMesa.js";
import { modoFecha, moverFecha, semanasDelMes, tituloFiltro } from "./reclamosFormato.js";
import { crearReporteReclamos } from "./reclamosPdf.js";

const ahora = new Date("2026-12-21T18:00:00Z");
const reclamo = (id, dias, extra = {}) => ({
  id, estado: "SIN_RESPUESTA", abonado_nombre: `ABONADO DE PRUEBA ${id}`, clave_catastral: `99-01-${id}`, numero_abonado: String(id), barrio_nombre: "Col. Ficticia",
  motivo_etiqueta: "No le llegó", cantidad: 1, tipo_documento: "FACTURA", detalle: "Texto de prueba.", responsable: { id: id % 3, nombre: `Técnico ${id % 3}` },
  responsable_origen: "REPARTO", lote: null, respuesta: "", created_by_nombre: "Oficina", created_at: new Date(ahora - dias * 864e5).toISOString(), ...extra
});

test("la línea de espera pone cada reclamo en su día y junta lo que pasa del tope", () => {
  const columnas = columnasEspera([reclamo(1, 0), reclamo(2, 4, { estado: "RESPONDIDO" }), reclamo(3, 4), reclamo(4, 90)], ahora);
  assert.equal(columnas.length, TOPE_ESPERA + 1);
  assert.deepEqual(columnas[4].items.map((item) => item.id), [3, 2]);
  assert.deepEqual(columnas.at(-1).items.map((item) => item.id), [4]);
  assert.equal(columnasEspera([reclamo(1, 1)], ahora).length, 8);
});

test("el filtro por fecha avanza entre días, meses y años", () => {
  assert.deepEqual(["2026-10-15", "2026-10", "2026", ""].map(modoFecha), ["dia", "mes", "anio", ""]);
  assert.equal(moverFecha("2026-12-31", 1), "2027-01-01");
  assert.equal(moverFecha("2027-01", -1), "2026-12");
  assert.equal(moverFecha("2026", -1), "2025");
  const semanas = semanasDelMes("2026-02"); // empieza en domingo y cabe en cuatro semanas
  assert.deepEqual([semanas.length, semanas[0][0], semanas[3][6]], [4, "2026-02-01", "2026-02-28"]);
  assert.deepEqual(semanasDelMes("2026-12")[0], ["", "", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.deepEqual(["", "2026-12-22", "2026-12-21", "2026-12-05", "2025-12-05", "2026-12", "2026"].map((fecha) => tituloFiltro(fecha, "2026-12-22")), ["Calendario", "Hoy", "Ayer", "5 de diciembre", "5 de diciembre de 2025", "Diciembre", "Año 2026"]);
});

test("tono, totales y grupos", () => {
  assert.equal(tonoDe(reclamo(1, 3), ahora), "ocre");
  assert.equal(tonoDe(reclamo(1, 4), ahora), "rojo");
  const lista = [reclamo(1, 2), reclamo(2, 9, { estado: "RESPONDIDO" }), reclamo(3, 1, { responsable: null }), reclamo(4, 1, { estado: "CERRADO" })];
  assert.deepEqual(totalesReclamos(lista, ahora), { total: 4, sin_respuesta: 2, respondidos: 1, archivados: 1, mas_antiguo: 2 });
  assert.equal(gruposPorTecnico(lista).at(-1).nombre, "Sin técnico");
  assert.equal(filtrosEnPalabras({ estado: "ABIERTOS", q: "99" }, "Técnico 1"), "Abiertos · Técnico 1 · búsqueda “99”");
  assert.equal(filtrosEnPalabras({ estado: "SIN_RESPUESTA", registro: "Ana Prueba" }), "Sin respuesta · registrados por Ana Prueba");
  assert.equal(filtrosEnPalabras({ estado: "TODOS", fecha: "2026-10" }, "Técnico 1"), "Todos · entraron: octubre de 2026 · Técnico 1");
});

const hojas = (lista, opciones) => {
  const pdf = new jsPDF({ unit: "mm", format: "letter" });
  crearReporteReclamos(pdf, { letra: (peso) => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold"), lista, ahora, ...opciones });
  return pdf.getNumberOfPages();
};

test("las fichas van dos por hoja y una muy larga va sola", () => {
  const cinco = [1, 2, 3, 4, 5].map((id) => reclamo(id, id));
  assert.equal(hojas(cinco, { formato: "fichas" }), 3);
  const larga = reclamo(9, 1, { detalle: "Texto largo de prueba. ".repeat(120) });
  assert.equal(hojas([reclamo(1, 1), larga, reclamo(2, 1)], { formato: "fichas" }), 3);
});

test("el listado reparte muchos reclamos en varias hojas", () => {
  const muchos = Array.from({ length: 80 }, (_, i) => reclamo(i + 1, i % 12));
  assert.ok(hojas(muchos, { formato: "lista", porTecnico: true }) >= 4);
  assert.equal(hojas(muchos.slice(0, 5), { formato: "lista" }), 1);
});
