import assert from "node:assert/strict";
import test from "node:test";
import { jsPDF } from "jspdf";
import { dibujarDocumento } from "../../impresion/hojaPdf.js";
import { AREAS, claveDeHoja } from "../../impresion/areas.js";
import { hojaAviso, hojaEvidencias, hojaFicha, hojaListado, hojaOrdenVisita } from "./fichaHojas.js";

const ficha = { id: 7, clave_catastral: "99-10-01", inquilino: "Persona de Prueba", barrio_colonia: "Barrio de Prueba", estado_operativo: "confirmed", conexion_agua: "Sí", accion_inspeccion: "Casa habitada con agua.\nNo mostró recibo.", comentarios: "Vecina confirma.", levantamiento_datos: "Técnico Uno", analista_datos: "Analista Dos", fecha_aviso: "2026-12-10", aviso_plazo_tipo: "dias", aviso_plazo_valor: 3, tendencia_inmueble: "Propia" };
const hojasDe = (doc) => {
  const pdf = new jsPDF({ unit: "mm", format: "letter" }), textos = [], original = pdf.text.bind(pdf);
  pdf.text = (texto, ...resto) => { textos.push(String(texto)); return original(texto, ...resto); };
  dibujarDocumento(pdf, doc, { letra: (peso) => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold"), area: AREAS.administracion });
  return { hojas: pdf.getNumberOfPages(), textos: textos.join(" ") };
};

test("ficha y aviso caben en una hoja y llevan sus firmas", () => {
  const f = hojasDe(hojaFicha(ficha)), a = hojasDe(hojaAviso(ficha));
  assert.equal(f.hojas, 1); assert.equal(a.hojas, 1);
  ["Técnico Uno", "Levantamiento de datos", "Analista Dos", "Analista de datos"].forEach((t) => assert.ok(f.textos.includes(t), t));
  assert.ok(a.textos.includes("Jefatura de Comercialización"));
  assert.match(a.textos, /tres \(3\) días/);
});

test("con notas largas y foto, la ficha sigue en una hoja carta", () => {
  const largo = "Vivienda habitada con dos familias, conexión sin medidor y descarga al alcantarillado. ".repeat(6);
  const foto = { src: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=", ancho: 900, alto: 1200 };
  assert.equal(hojasDe(hojaFicha({ ...ficha, accion_inspeccion: largo, comentarios: largo }, { foto })).hojas, 1);
});

test("solo la ficha y el aviso llevan firma", () => {
  const conFirma = (doc) => doc.secciones.some((s) => s?.firmas);
  assert.deepEqual([hojaFicha, hojaAviso, hojaOrdenVisita, hojaEvidencias].map((hoja) => conFirma(hoja(ficha))), [true, true, false, false]);
  assert.equal(conFirma(hojaListado([ficha])), false);
});

test("la ficha dice en qué padrón aparece", () => {
  const datos = (doc) => Object.fromEntries(doc.secciones[0].datos);
  assert.equal(hojaFicha(ficha).secciones[0].titulo, "Clandestina");
  assert.equal(datos(hojaFicha(ficha))["Clave de Aguas"], "No está registrada");
  const ambos = hojaFicha(ficha, { alcaldia: { exists_in_aguas: true, clave_catastral: "99-10-01", nombre: "OTRO NOMBRE", aguas_matches: [{ clave_catastral: "99-10-01-01" }] } });
  assert.equal(ambos.secciones[0].titulo, "En varios padrones");
  assert.equal(datos(ambos)["Clave de Aguas"], "99-10-01-01");
});

test("sin nombre ni fecha, el aviso deja el espacio para escribir", () => {
  const { textos } = hojasDe(hojaAviso({ clave_catastral: "99-10-02" }));
  assert.match(textos, /Estimado\(a\) señor\(a\)/); assert.match(textos, /Choluteca, _{5,}/);
});

test("el aviso siempre es de Comercialización, lo imprima quien lo imprima", () => {
  ["admin", "operator", "comercializacion"].forEach((rol) => assert.equal(claveDeHoja("aviso-clandestino", rol), "comercializacion"));
  assert.equal(claveDeHoja("ficha-clandestino", "admin"), "administracion");
});
