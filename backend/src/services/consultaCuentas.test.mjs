import XLSX from "xlsx";
import { parseAlcaldiaWorkbookRows } from "./claveLookupService.js";
import test from "node:test";
import assert from "node:assert/strict";
import { buscarCuentas, leerConsulta } from "./consultaCuentas.js";
import { requireManagerAccess } from "../middleware/managerAccess.js";

const cuenta = {abonado:"00123",clave_catastral:"12-03-04-01",nombre:"Prueba",valor:120,intereses:15,total:135,agua:"S"};
const predio = {clave_catastral:"012-03-04-1",nombre:"Municipio",monto:220,intereses:0};
test("una consulta resuelve abonado y clave completa con o sin guiones",()=>{
  for (const q of ["123","00123","12-03-04-01","12030401","12 3 4 1"]) {
    const [r] = buscarCuentas(q,[cuenta],[predio]);
    assert.equal(r.aguas.total,135);
    assert.equal(r.alcaldia[0].total,220);
    assert.equal(r.soloLote,false);
  }
});
test("no atribuye otra unidad ni convierte avalúos en deuda",()=>{
  const lote = {clave_catastral:"12-03-04",avaluo_terreno:20000};
  const otra = {...predio,clave_catastral:"12-03-04-02"};
  assert.deepEqual(buscarCuentas("123",[cuenta],[otra])[0].alcaldia,[]);
  const [r] = buscarCuentas("123",[cuenta],[otra,lote]);
  assert.equal(r.soloLote,true);
  assert.equal(r.alcaldia[0].total,null);
  assert.equal(buscarCuentas("12-03-04",[],[lote])[0].aguas,null);
});
test("conserva duplicados y toma el nuevo padrón sin mezclar saldos",()=>{
  assert.equal(buscarCuentas("123",[cuenta,{...cuenta,abonado:"123"}],[]).length,2);
  assert.equal(buscarCuentas("123",[{...cuenta,total:0}],[])[0].aguas.total,0);
  assert.throws(()=>buscarCuentas("",[],[]),{status:400});
});
test("lee lo buscado del encabezado, con acentos, y sigue aceptando ?q=",()=>{
  const leer = (valor,q)=>leerConsulta({headers:valor===undefined?{}:{"x-consulta":valor},query:{q}});
  assert.equal(leer(undefined,"123"),"123");
  assert.equal(leer(`q=${encodeURIComponent("Muñoz Álvarez")}`),"Muñoz Álvarez");
  assert.equal(leer("q=12-03-04-01","otra"),"12-03-04-01");
  assert.equal(leer("q=%E0%A4%A"),"");
  assert.equal(leer("algo"),"");
});
// Reclamos es el supervisor de entregas: además de consultar, recibe avisos en su campana.
test("ambos perfiles solo consultan cuentas y gestionan su propia sesión",()=>{
  for(const role of ["comercializacion","reclamos"]) {
    const permitido = (method,baseUrl,path)=>requireManagerAccess({method,baseUrl,path,authUser:{role}},
      {status:code=>({json:()=>code})},()=>200);
    assert.equal(permitido("GET","/api/claves","/consulta"),200);
    assert.equal(permitido("GET","/api/profile","/avisos"),200);
    assert.equal(permitido("PATCH","/api/profile","/messages/32/read"),200);
    assert.equal(permitido("POST","/api/profile","/messages"),403);
    assert.equal(permitido("POST","/api/auth","/change-password"),200);
    assert.equal(permitido("GET","/api/auth","/me"),200);
    assert.equal(permitido("POST","/api/auth","/logout"),200);
    assert.equal(permitido("GET","/api/claves","/download"),403);
    assert.equal(permitido("GET","/api/admin","/users"),403);
    assert.equal(permitido("POST","/api/claves","/upload"),403);
    assert.equal(permitido("GET","","/uploads/foto.jpg"),403);
  }
});

test("el Excel municipal conserva montos, distingue ceros y omisiones y separa avalúos",()=>{
  const libro = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(libro,XLSX.utils.json_to_sheet([
    {Clave:"12-03-04-01",Monto:"4,200.00",Intereses:0},
    {Clave:"12-03-04-02","Avalúo terreno":84000}
  ]),"Catastro");
  const {rows} = parseAlcaldiaWorkbookRows(XLSX.write(libro,{type:"buffer",bookType:"xlsx"}));
  assert.deepEqual(rows.map(r=>[r.monto,r.intereses]),[[4200,0],[null,null]]);
  assert.equal(rows[1].avaluo_terreno,84000);
});

test("el nombre municipal admite tildes y palabras en otro orden, sin exponer avalúos",()=>{
  const titular = {...predio,nombre:"María Pérez López",avaluo_terreno:20000,avaluo_edificacion:35000};
  const filas = buscarCuentas("lopez maria",[cuenta],[titular,{...titular,clave_catastral:"20-10-05"},predio]);
  assert.equal(filas.length,2);
  assert.equal(filas[0].aguas.abonado,cuenta.abonado);
  assert.equal(filas[1].aguas,null);
  assert.equal(filas[0].alcaldia[0].total,220);
  assert.ok(!("terreno" in filas[0].alcaldia[0]) && !("edificacion" in filas[0].alcaldia[0]));
  assert.throws(()=>buscarCuentas("ma",[],[titular]),{status:400});
});
