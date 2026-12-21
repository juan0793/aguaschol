import test from "node:test";
import assert from "node:assert/strict";
import {abonosDe,analizar,balance,dia,fechaVigente,motivos,periodo,porMonto,portadaDe,tendencia} from "./cartera.js";

test("compara las mismas cuentas sin convertir ausencias en pagos",()=>{
  const filas=[{id:"1",saldo:600,barrio:"N"},{id:"2",saldo:400,barrio:"S"}];
  const a=analizar(filas,{fechas:["a","b","c"],series:{1:[600,500,300],2:[400,500,null]}});
  assert.deepEqual(a.serie.map(p=>p.saldo),[600,500,300]);
  assert.equal(a.cambio,0);
  assert.equal(a.mitad,1);
  assert.equal(a.media,500);
  assert.equal(a.completo,false);
  assert.equal(a.barrios[0].nombre,"N");
  assert.equal(balance([{antes:700,saldo:null},{antes:10,saldo:0}]).cambio,-10);
});
test("clasifica la mora usando cortes consecutivos",()=>{
  assert.equal(tendencia([300,200,100]),"Mora creciente");
  assert.equal(tendencia([300,300,300]),"Mora persistente");
  assert.equal(tendencia([300,null,100]),"Sin comparación");
  assert.equal(tendencia([300,0]),"Nueva mora");
  assert.equal(tendencia([300,400]),"En descenso");
});
test("fechas de los cortes en hora de Honduras",()=>{
  assert.equal(dia("FOXPRO-20261214-083000-AB"),"14 dic 2026");
  assert.equal(dia("2026-12-22T03:00:00Z",true),"21 de diciembre de 2026");
  assert.equal(periodo("FOXPRO-20261214-083000-AB","2026-12-21T15:35:00Z"),"del 14 al 21 de diciembre de 2026");
  assert.equal(periodo("FOXPRO-20261130-083000-AB","2026-12-21T15:35:00Z"),"del 30 de noviembre al 21 de diciembre de 2026");
  assert.equal(periodo("FOXPRO-20261230-083000-AB","2027-01-04T15:35:00Z"),"del 30 de diciembre de 2026 al 4 de enero de 2027");
  assert.equal(dia("lote-manual"),"lote-manual");
  assert.equal(dia("2026-12-14"),"14 dic 2026");
  assert.equal(dia("2026-12-14T00:00:00.000Z"),"14 dic 2026");
  assert.equal(dia(fechaVigente({corte:"FOXPRO-20261218-083000-AB",fecha:"2026-12-21T15:00:00Z"})),"18 dic 2026");
  assert.equal(dia(fechaVigente({corte:"actual",fecha:"2026-12-21T15:00:00Z"})),"21 dic 2026");
});
test("junta impresas y sin marcar sin contar dos veces",()=>{
  const cambios={filas:[{id:"1",abono:500,saldo:0,origen:"FOXPRO-20261214-1-A"},{id:"2",abono:0,saldo:90,origen:"FOXPRO-20261214-1-A"}],
    otros:[{id:"3",abono:900,saldo:10}],previo:{codigo:"FOXPRO-20261214-1-A"}};
  const a=abonosDe(cambios);
  assert.deepEqual(a.todo.map(f=>[f.id,f.marcada]),[["3",false],["1",true]]);
  assert.deepEqual([a.igual.length,a.impresas,dia(a.desde)],[1,2,"14 dic 2026"]);
  cambios.filas[0].origen="FOXPRO-20261101-1-A";
  assert.equal(abonosDe(cambios).desde,null);
  assert.deepEqual(abonosDe(null).todo,[]);
});
test("tramos por monto y motivos por corregir",()=>{
  assert.deepEqual(porMonto([{saldo:10000000},{saldo:499999},{saldo:500000}]).map(t=>[t.nombre,t.n]),
    [["Más de L 100,000",1],["L 5,000 a 10,000",1],["Menos de L 5,000",1]]);
  assert.deepEqual(motivos([{motivo:"Sin titular · Clave compartida"},{motivo:"Clave compartida"},{motivo:""}]),[["Clave compartida",2],["Sin titular",1]]);
});

test("Por revisar usa la ficha del resumen para una sola cuenta y conserva el reporte y su nota", async () => {
  const { datosFichaCobranza, fichaDeReporte } = await import("./datosFichaCobranza.js");
  const cuenta = {id:"5108", nombre:"Cuenta de ejemplo", barrio:"Centro", clave:"01-02",
    capital:23145160, intereses:24535610, saldo:47680770, nota:"Verificar dirección"};
  const datos = {corte:"FOXPRO-20261221-demo"};
  const ficha = fichaDeReporte({id:12, filas:[cuenta]}, datos);
  assert.deepEqual(ficha, {...datosFichaCobranza(datos, cuenta), reporte:12, nota:cuenta.nota});
  assert.equal(ficha.saldos[2][1], "L 476,807.70");
  assert.equal(fichaDeReporte({id:13, filas:[cuenta, {...cuenta,id:"5109"}]}, datos), null);
});

test("Abonos emite ficha para una cuenta, conserva el movimiento y deja los lotes como listado", async () => {
  const { fichaDeAbonos } = await import("./datosFichaCobranza.js");
  const datos = {corte:"FOXPRO-20261221-demo"};
  const cuenta = {id:"24720", origen:"2026-12-14", antes:12670988, saldo:5585212, abono:7085776, marcada:false};
  const ficha = fichaDeAbonos([cuenta], datos);
  assert.equal(ficha.impresion, "Sin marcar");
  assert.equal(ficha.cambios[0][1], "L 126,709.88");
  assert.deepEqual(ficha.cambios[1], ["Abono estimado · 55.9 %", "L 70,857.76"]);
  assert.equal(ficha.saldos[2][1], "L 55,852.12");
  assert.equal(fichaDeAbonos([{...cuenta,abono:0,saldo:cuenta.antes,marcada:true}],datos).cambios[1][1], "L 0.00");
  assert.equal(fichaDeAbonos([cuenta,{...cuenta,id:"2"}], datos), null);
});

test("la vista rápida conserva los totales y el cambio anterior sin construir gráficos",()=>{
  const filas=[{id:"1",saldo:180,capital:160,intereses:20,barrio:"Centro"}];
  const hist={fechas:["a","b"],series:{"1":[180,200]}};
  const completo=analizar(filas,hist);
  assert.deepEqual(analizar(filas,hist,{detalle:false}),{...completo,barrios:[],serie:[]});
});

test("la búsqueda conserva tildes equivalentes y reconoce las notas editadas",async()=>{
  const { crearBuscador, texto }=await import("./buscarCobranza.js");
  const buscar=crearBuscador(true);
  const fila={nombre:"María López",id:"701",nota:"Revisar medidor"};
  assert.ok(buscar(fila,texto("MARIA")));
  assert.ok(buscar(fila,"medidor"));
  assert.ok(!buscar({...fila,nota:""}, "medidor"));
  assert.ok(!crearBuscador()(fila,"medidor"));
});

test("los abonos de distintos lotes del mismo día comparten fecha",()=>{
  const origen="FOXPRO-20261214-1-A";
  const datos={filas:[{id:"1",abono:5,origen}],otros:[{id:"2",abono:3}],previo:{codigo:"FOXPRO-20261214-2-B"}};
  assert.equal(abonosDe(datos).desde,origen);
});
test("la portada del servidor y la calculada con la lista dicen lo mismo",async()=>{
  const {analizarCobranza,bajasDelCorte,cambiosImpresos,portadaCobranza}=await import("../../../../backend/src/services/cobranza.js");
  const cuenta=(n,total,otros)=>({abonado:String(n),clave_catastral:"99-01-01-"+String(n).padStart(2,"0"),nombre:"Cuenta "+n,barrio_colonia:n%2?"Norte":"Sur",agua:"S",valor:total-1,intereses:1,total,...otros});
  const {pendientes,porId}=analizarCobranza([cuenta(1,5000),cuenta(2,4000),cuenta(3,3000),cuenta(4,2000,{nombre:""}),cuenta(5,1500),cuenta(6,0,{valor:0,intereses:0}),cuenta(7,500)],1);
  const notas=new Map([["5",{nota:"",excluido:1}]]), marcas=new Set(["2"]), origen="FOXPRO-20261214-083000-AB";
  const antes=n=>({id:String(n),corte:origen,clave:"99-01-01-0"+n,nombre:"Cuenta "+n,saldo:600000,capital:1,intereses:1});
  const impresas={...cambiosImpresos([antes(1),{...antes(3),saldo:300000}],porId,true),marcadas:new Set(["1","3"])};
  const saldos=new Map([1,2,6].map(n=>[String(n),{total:600000,clave:"99-01-01-0"+n,titular:"Cuenta "+n,capital:1,intereses:1}]));
  const bajas={filas:bajasDelCorte(saldos,porId),codigo:origen};
  const servidor=portadaCobranza(pendientes,{notas,marcas,cambios:impresas,bajas,reportes:3});
  const datos={corte:"c",fecha:"f",inconsistencias:pendientes.filter(f=>f.motivo).length,reportes:[1,2,3],
    filas:pendientes.map(f=>({...f,impreso:marcas.has(f.id),excluido:Boolean(notas.get(f.id)?.excluido)}))};
  const pantalla=portadaDe(datos,{filas:impresas.filas,verificar:impresas.verificar,otros:bajas.filas.filter(f=>!impresas.marcadas.has(f.id)),previo:bajas});
  assert.deepEqual(servidor.abonos,pantalla.abonos);
  assert.deepEqual(servidor.deudores.map(f=>f.id),pantalla.deudores.map(f=>f.id));
  for(const k of ["revisar","inconsistencias","reportes","total","capital","intereses","completo","impresas","barrios"]) assert.deepEqual(servidor[k],pantalla[k],k);
  assert.deepEqual([servidor.revisar,servidor.impresas,servidor.abonos.todo.n,servidor.abonos.igual],[3,1,3,1]);
});
