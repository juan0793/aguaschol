import assert from "node:assert/strict";
import test from "node:test";
import { cargarCortes } from "./cacheCortes.js";

const lotes = Array.from({length:20},(_,i)=>({codigo:"C"+i,fecha:new Date(2026,9,20-i).toISOString()}));
function servidor() {
  const llamadas = [];
  async function pedir(params) {
    llamadas.push(params);
    if (!params.grupo) return {lotes,resumen:{total:100}};
    const codigos = params.grupo.split(",");
    assert.ok(codigos.length<=5);
    return {resumenes:Object.fromEntries(codigos.map(c=>[c,{total:42}]))};
  }
  return {llamadas,pedir};
}

test("20 cortes en cinco llamadas, vuelta inmediata y actualización sin vaciar la serie",async()=>{
  const cache = {};
  const {llamadas,pedir} = servidor();
  await cargarCortes(cache,"v1",pedir,()=>{});
  assert.equal(llamadas.length,5);
  const lista=cache.estado.lista;
  assert.equal(lista.length,20);
  await cargarCortes(cache,"v1",pedir,s=>assert.equal(s.lista,lista));
  assert.equal(llamadas.length,5);
  await cargarCortes(cache,"v2",pedir,s=>assert.equal(s.lista.length,20));
  assert.equal(llamadas.length,6);
  await cargarCortes(cache,"v2",pedir,()=>{},true);
  assert.equal(llamadas.length,7);
});

test("salir mientras carga permite retomar sin duplicar solicitudes",async()=>{
  const cache = {};
  const {llamadas,pedir} = servidor();
  const p = cargarCortes(cache,"v1",pedir,()=>{});
  cache.observador=null;
  let ultimo;
  assert.equal(cargarCortes(cache,"v1",pedir,s=>{ultimo=s;}),p);
  await p;
  assert.equal(ultimo.lista.length,20);
  assert.equal(llamadas.length,5);
});

test("al fallar un grupo se reintentan solo los cortes ausentes",async()=>{
  const cache = {};
  const {llamadas,pedir} = servidor();
  await cargarCortes(cache,"v1",p=>p.grupo?.startsWith("C1,") ? Promise.reject(new Error()) : pedir(p),()=>{});
  assert.ok(cache.estado.error);
  llamadas.length=0;
  await cargarCortes(cache,"v1",pedir,()=>{},true);
  assert.equal(llamadas.length,2);
  assert.equal(cache.estado.error,false);
});

test("la fecha del padrón que llega después no repite lo ya pedido",async()=>{
  const cache = {};
  const {llamadas,pedir} = servidor();
  const p = cargarCortes(cache,null,pedir,()=>{});
  assert.equal(cargarCortes(cache,"v1",pedir,()=>{}),p);
  await p;
  await cargarCortes(cache,"v1",pedir,()=>{});
  assert.equal(llamadas.length,5);
  assert.equal(cache.estado.lista.length,20);
});

test("los cortes que el servidor ya tiene listos llegan en la primera respuesta",async()=>{
  const cache = {};
  const llamadas = [];
  await cargarCortes(cache,"v1",async params=>{
    llamadas.push(params);
    return params.grupo ? {resumenes:{C19:{total:1}}} :
      {lotes,resumen:{total:100},resumenes:Object.fromEntries(lotes.slice(1,19).map(l=>[l.codigo,{total:42}]))};
  },()=>{});
  assert.deepEqual(llamadas,[{resumenes:"1"},{grupo:"C19"}]);
  assert.ok(cache.estado.lista.every(l=>l.datos));
});
