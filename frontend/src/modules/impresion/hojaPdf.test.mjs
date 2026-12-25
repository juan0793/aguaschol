import assert from "node:assert/strict";
import test from "node:test";
import { jsPDF } from "jspdf";
import { AREAS, areaDeRol } from "./areas.js";
import { casilla, celda, etiquetaCifra, num, textoFiltro } from "./documento.js";
import { dibujarDocumento } from "./hojaPdf.js";
import { areaCon } from "./ajustes.js";
import { claveDeHoja, legible } from "./areas.js";
import { DIBUJOS } from "./dibujos.js";
import { PAPELES, medidas } from "./papeles.js";

const hoja = (doc, area = AREAS.administracion, papel = "carta") => {
  const pdf = new jsPDF({ unit: "mm", format: medidas(papel, doc.orientacion), orientation: doc.orientacion || "portrait" });
  let escritos = [];
  const original = pdf.text.bind(pdf);
  pdf.text = (texto, ...resto) => { escritos.push({ texto: String(texto), hoja: pdf.getCurrentPageInfo().pageNumber, x: resto[0], y: resto[1] }); return original(texto, ...resto); };
  // Un intento descartado (al ajustar a menos hojas) no cuenta.
  const borrar = pdf.deletePage.bind(pdf);
  pdf.deletePage = (n) => { escritos = escritos.filter((e) => e.hoja !== n).map((e) => (e.hoja > n ? { ...e, hoja: e.hoja - 1 } : e)); return borrar(n); };
  dibujarDocumento(pdf, doc, { letra: (peso) => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold"), area });
  return { pdf, escritos };
};
const filas = (n) => Array.from({ length: n }, (_, i) => [String(i + 1), celda(`Persona ${i + 1}`, { detalle: "Abonado 99" }), "L 1,250.00"]);
const columnas = [num("N.º"), { titulo: "Nombre" }, num("Saldo")];

test("cada perfil tiene su diseño y uno desconocido usa el de administración", () => {
  assert.equal(areaDeRol("gerente").nombre, "Gerencia");
  assert.equal(areaDeRol("validadora_campo").clave, "campo");
  assert.equal(areaDeRol("otro").clave, "administracion");
});

test("una lista larga pasa de hoja sin perder filas, repite los títulos y numera cada hoja", () => {
  const { pdf, escritos } = hoja({ titulo: "Lista", secciones: [{ columnas, filas: filas(120), pie: ["", "Total", "L 150,000.00"] }] });
  const hojas = pdf.getNumberOfPages();
  assert.ok(hojas > 1);
  assert.equal(escritos.filter((e) => /^Persona \d+$/.test(e.texto)).length, 120);
  assert.equal(escritos.filter((e) => e.texto === "Nombre").length, hojas);
  for (let i = 1; i <= hojas; i += 1) assert.ok(escritos.some((e) => e.hoja === i && e.texto === `${i} de ${hojas}`));
  assert.ok(escritos.every((e) => e.y < pdf.internal.pageSize.getHeight() - 5), "nada queda fuera de la hoja");
});

test("dos tablas lado a lado comparten las hojas que siguen", () => {
  const lado = (n) => ({ titulo: "Barrio", columnas: [{ titulo: "Nombre" }, num("Total")], filas: Array.from({ length: n }, (_, i) => [`B${n}-${i}`, "1"]) });
  const { pdf, escritos } = hoja({ titulo: "Reparto", secciones: [{ lado: [lado(70), lado(65)] }, { titulo: "Después", texto: "Sigue" }] });
  assert.equal(pdf.getNumberOfPages(), 2);
  assert.equal(escritos.filter((e) => e.texto === "Reparto").length, 2);
  assert.ok(escritos.find((e) => e.texto === "Después").hoja === 2);
});

test("los grupos, las casillas y las celdas vacías no rompen la tabla", () => {
  const { escritos } = hoja({ titulo: "Ruta", secciones: [{ columnas: [{ titulo: "Barrio" }, num("Claves"), { titulo: "Listo", alinear: "centro" }], filas: [{ grupo: "Ana", detalle: "2 barrios" }, ["Centro", "10", casilla()], ["", celda("0", { cero: true }), casilla()]] }] }, AREAS.campo);
  assert.ok(escritos.some((e) => e.texto === "Ana") && escritos.some((e) => e.texto === "Centro"));
});

test("el filtro se lee en una frase y omite lo vacío", () => {
  assert.equal(textoFiltro([["Barrio", "Centro"], ["Técnico", ""], ["Filtro", "solo repetidos"]]), "Barrio: Centro  ·  solo repetidos");
});

test("lo que sobra por unas líneas se ajusta a una sola hoja en cualquier papel", () => {
  for (const papel of Object.keys(PAPELES)) for (const area of Object.values(AREAS)) {
    let n = 5;
    const armar = () => hoja({ titulo: "Lista", secciones: [{ columnas, filas: filas(n), pie: ["", "Total", "L 1.00"] }] }, area, papel);
    while (hoja({ titulo: "Lista", secciones: [{ columnas, filas: filas(n + 1), pie: ["", "Total", "L 1.00"] }] }, area, papel).pdf.getNumberOfPages() === 1) n += 1;
    const { pdf, escritos } = armar();
    assert.equal(pdf.getNumberOfPages(), 1);
    assert.ok(n > 14, `${area.nombre} en ${papel}: ${n} filas de dos líneas`);
    assert.ok(escritos.every((e) => e.y < pdf.internal.pageSize.getHeight() - 5 && e.x <= pdf.internal.pageSize.getWidth()));
  }
});

test("Administración imprime con el estilo del departamento de la hoja; los demás, con el suyo", () => {
  assert.equal(claveDeHoja("entregas-reclamos", "admin"), "reclamos");
  assert.equal(claveDeHoja("cobranza", "admin"), "administracion");
  assert.equal(claveDeHoja("entregas-reclamos", "gerente"), "gerencia");
});

test("un ajuste que rompería la hoja no se acepta", () => {
  const area = areaCon("gerencia", { areas: { gerencia: { acento: "#ffff00", dibujo: "nada", titulos: "nunito", marca: true } } });
  assert.equal(area.dibujo, "tanques");
  assert.equal(area.titulos, "nunito");
  assert.equal(area.marca, true);
  assert.notEqual(area.acento, "#ffff00");
  assert.equal(legible("rojo"), null);
  for (const dibujo of Object.keys(DIBUJOS)) assert.equal(hoja({ titulo: "Prueba", secciones: [{ texto: "Hola" }] }, { ...area, dibujo }).pdf.getNumberOfPages(), 1);
});

test("una clave no se parte en dos renglones", () => {
  const { escritos } = hoja({ titulo: "Claves", secciones: [{ columnas: [{ titulo: "Clave", alinear: "mono", fuerte: true }, "Barrio"], filas: [["99-80-10-01", "Barrio de Prueba"]] }] });
  assert.ok(escritos.some((e) => e.texto === "99-80-10-01"));
});

test("una sola cosa se nombra en singular", () => {
  assert.equal(etiquetaCifra(1, "Barrios sin asignar"), "Barrio sin asignar");
  assert.equal(etiquetaCifra("1", "Inspecciones abiertas"), "Inspección abierta");
  assert.equal(etiquetaCifra(1, "Puntos GPS"), "Punto GPS");
  assert.equal(etiquetaCifra(1, "Más de 7 días"), "Más de 7 días");
  assert.equal(etiquetaCifra(12, "Barrios"), "Barrios");
});
