import test from "node:test";
import assert from "node:assert/strict";
import { crearFichaPdf } from "./fichaAbonadoPdf.js";
import { writeFileSync } from "node:fs";

function ejemplo(n) {
  const cortes = Array.from({length:n},(_,i)=>({
    fecha:new Date(Date.UTC(2026,11,10-i*7,16)).toISOString(),
    codigo:"FOXPRO-20261210-145709-"+String(i).padStart(8,"0")
  }));
  return {
    cortes, actual:cortes[2], anterior:cortes[3],
    fila:{ nombre:"000123", titular:"María Elena Rivera", clave:"01-02-003-004", barrio:"BO. CABAÑAS",
      servicios:["agua","recoleccion"], capital:68000, intereses:10100, total:78100, antes:0,
      serie:cortes.map((_,i)=>i===3?0:i===5?null:80100-i*1000) }
  };
}

test("la ficha de veinte cortes cabe en una carta y conserva los saldos nulos",()=>{
  const doc=crearFichaPdf(ejemplo(20));
  assert.equal(doc.getNumberOfPages(),1);
  assert.equal(doc.lastAutoTable.body.length,20);
  assert.equal(doc.lastAutoTable.body[5].cells[2].text[0],"Sin dato");
  assert.equal(doc.lastAutoTable.body[3].cells[2].text[0],"L 0.00");
  assert.ok(doc.lastAutoTable.finalY < 748);
  if (process.env.FICHA_QA) writeFileSync(process.env.FICHA_QA,Buffer.from(doc.output("arraybuffer")));
});

test("los historiales extensos continúan en otras páginas",()=>{
  const doc=crearFichaPdf(ejemplo(60));
  assert.ok(doc.getNumberOfPages()>1);
  assert.equal(doc.lastAutoTable.body.length,60);
});

test("cada abonado comienza en página nueva, incluso tras una ficha larga",()=>{
  const a=ejemplo(60), b=ejemplo(20);
  b.fila.nombre="000987";
  b.fila.titular="Segundo abonado";
  const n=crearFichaPdf(a).getNumberOfPages();
  const doc=crearFichaPdf([a,b]);
  assert.equal(doc.getNumberOfPages(),n+1);
  assert.equal(doc.lastAutoTable.startPageNumber,n+1);
  if (process.env.LOTE_QA) writeFileSync(process.env.LOTE_QA,Buffer.from(crearFichaPdf([ejemplo(20),b]).output("arraybuffer")));
});
