import test from "node:test";
import assert from "node:assert/strict";
import { opcionesBusqueda } from "./opcionesBusqueda.js";

const datos = { padron: { cuentas: [{ abonado: "123", clave: "01-02-03-04", nombre: "Ana" }] } };
const modulos = [{ key: "sigTerritorial", label: "SIG Territorial" }, { key: "padron", label: "Padrón" }];
test("los atajos respetan los permisos y preservan la búsqueda completa", () => {
  const base = { texto: "123", recientes: [], datos };
  assert.deepEqual(opcionesBusqueda({...base, modulos: [], historial: false}).map(o=>o.accion), ["buscar"]);
  assert.deepEqual(opcionesBusqueda({...base, modulos, historial:true}).map(o=>o.accion), ["ficha","mapa","documento","buscar"]);
});
test("recientes se limita al menú disponible y los nombres admiten tildes", () => {
  const base = { modulos, recientes:["users","padron"], datos:{} };
  assert.equal(opcionesBusqueda({...base, texto:""})[0].valor, "padron");
  assert.equal(opcionesBusqueda({...base, texto:"padron"})[0].accion, "modulo");
});
