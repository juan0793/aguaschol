import test from "node:test";
import assert from "node:assert/strict";
import { jsPDF } from "jspdf";
import { AREAS } from "../impresion/areas.js";
import { dibujarDocumento } from "../impresion/hojaPdf.js";
import { hojaFichaAbonado } from "./fichaAbonadoHoja.js";

function ejemplo(n) {
  const cortes = Array.from({ length: n }, (_, i) => ({ fecha: new Date(Date.UTC(2026, 11, 10 - i * 7, 16)).toISOString(), codigo: "FOXPRO-20261210-145709-" + String(i).padStart(8, "0") }));
  return {
    cortes, actual: cortes[2], anterior: cortes[3],
    fila: {
      nombre: "000123", titular: "María Elena Rivera", clave: "01-02-003-004", barrio: "BO. CABAÑAS", servicios: ["agua", "recoleccion"], capital: 68000, intereses: 10100, total: 78100, antes: 0,
      serie: cortes.map((_, i) => (i === 3 ? 0 : i === 5 ? null : 80100 - i * 1000))
    }
  };
}
const paginas = (datos) => {
  const pdf = new jsPDF({ unit: "mm", format: "letter" });
  return dibujarDocumento(pdf, hojaFichaAbonado(datos), { letra: (peso) => pdf.setFont("helvetica", peso === "normal" ? "normal" : "bold"), area: AREAS.administracion }).getNumberOfPages();
};

test("la ficha de veinte cortes cabe en una hoja y conserva los saldos nulos", () => {
  const [hoja] = hojaFichaAbonado(ejemplo(20)), filas = hoja.secciones[1].filas;
  assert.equal(paginas(ejemplo(20)), 1);
  assert.equal(filas.length, 20);
  assert.equal(filas[5][2].texto, "Sin dato");
  assert.equal(filas[3][2].texto, "L 0.00");
  assert.equal(filas[2][2].tono, "azul");
});

test("los historiales largos siguen en otra hoja y cada abonado empieza en la suya", () => {
  const largo = ejemplo(60);
  assert.ok(paginas(largo) > 1);
  assert.equal(paginas([largo, ejemplo(20)]), paginas(largo) + 1);
});
