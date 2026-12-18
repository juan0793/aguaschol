import test from "node:test";
import assert from "node:assert/strict";
import { informeCuenta } from "./informeCuenta.js";

const datos = {
  aguas:{fecha:"2026-12-16T12:00:00Z",disponible:true},
  alcaldia:{fecha:"2026-11-04T12:00:00Z",disponible:true}
};
const predio = {nombre:"Titular municipal", clave:"12-01-03", periodo:"2025", terreno:230000};

test("el informe usa el saldo de Aguas y separa el lote municipal",()=>{
  const aguas = {abonado:"00123",nombre:"Titular",clave:"12-01-03-01",direccion:"Centro",
    monto:1500,intereses:500,total:2000,servicios:["agua","barrido"]};
  const hoja = informeCuenta({aguas,alcaldia:[predio],soloLote:true},datos,"RPT-1");
  assert.equal(hoja.total,2000);
  assert.equal(hoja.parteIntereses,25);
  assert.equal(hoja.abonado,"00123");
  assert.deepEqual(hoja.servicios.filter(s=>s.activo).map(s=>s.campo),["agua","barrido"]);
  assert.match(hoja.municipio.nota,/lote/);
  assert.match(hoja.municipio.filas.flat().join(" "),/2025/);
  assert.doesNotMatch(JSON.stringify(hoja),/230000/);
});

test("sin cuenta de Aguas solo se imprime información catastral",()=>{
  const hoja = informeCuenta({aguas:null,alcaldia:[predio]},datos,"RPT-2");
  assert.equal(hoja.soloMunicipal,true);
  assert.equal(hoja.titulo,"Consulta catastral");
  assert.match(hoja.municipio.nota,/Sin coincidencia/);
  assert.doesNotMatch(hoja.municipio.filas.flat().join(" "),/Saldo/);
});
