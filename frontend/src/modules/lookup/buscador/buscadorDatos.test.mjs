import test from "node:test";
import assert from "node:assert/strict";
import { leerBusqueda as delServidor } from "../../../../../backend/src/services/buscadorRules.js";
import { comparacion, idDe, leerBusqueda, leerEscrito, llaveDe, lotesDe, nombreHallado, resolver, titularDistinto } from "./buscadorDatos.js";
import { hojaConsultas } from "./consultasHoja.js";

const fila = (clave, abonado, mas = {}) => ({
  clave, base: clave.split("-").slice(0, 3).join("-"), soloLote: false,
  aguas: abonado ? { abonado, clave, nombre: "JULIO EJEMPLO", direccion: "COL. FICTICIA", monto: 100, intereses: 20, total: 120, servicios: ["agua"] } : null,
  alcaldia: [{ clave, nombre: "ROSA MUESTRA", caserio: "FICTICIA", monto: 50, intereses: 5, total: 55, terreno: 1000, edificacion: 500, habita: "S" }], ...mas
});
const FILAS = [fila("99-01-01-01", "4096"), fila("99-01-02-01", "2945"), fila("99-01-02-02", "2946"), fila("99-01-03", "")];
const manzana = { barrio: "99", mz: "01", nombre: "Ficticia", filas: FILAS };
const ver = (q, datos, elegida) => resolver({ que: leerEscrito(q, { terminado: true }), datos, elegida });

test("lee lo mismo que el servidor, y lo que pide se entiende igual allá", () => {
  for (const q of ["99", "113", "99-", "99-01", "99 1 2", "990102", "99010203", "1131207", "11312070", "113120701", "99-01-02-1", "99-01-02-003", "4096", "00123", "abonado 7", "cuenta n.º 99", "ID-14-26", "jc-41-01-0z", "0601-1980-00", "0601-19", "0601198000012", "Muñoz", "saldo de Juan Pérez", "buscar clave 10-10-10", "9", "00", "00-01", "ab", "", "1-2-3-4-5", "2345-1"]) {
    const que = leerBusqueda(q);
    assert.deepEqual(que, delServidor(q), q);
    if (que.tipo === "corta") continue;
    const alla = delServidor(llaveDe(que));
    assert.equal(alla.tipo, que.tipo === "clave" ? "manzana" : que.tipo, q);
    assert.deepEqual([alla.barrio, alla.mz, alla.numero, alla.cifras, alla.texto], [que.barrio, que.mz, que.tipo === "barrio" ? alla.numero : que.numero, que.cifras, que.texto], q);
  }
});

test("un tramo a medio escribir espera la otra cifra, salvo con Enter", () => {
  assert.deepEqual([leerEscrito("99-0").tipo, leerEscrito("99-0").incompleta, leerEscrito("99-01-").tipo, leerEscrito("99-01-0").tipo], ["barrio", true, "manzana", "manzana"]);
  assert.equal(leerEscrito("99-1", { terminado: true }).mz, "01");
  assert.equal(leerEscrito("99-01-02-1", { terminado: true }).clave, "99-01-02-01");
  assert.equal(leerEscrito("113").numero, "113");
  assert.equal(leerEscrito("113-").numero, undefined);
});

test("elige qué mostrar según lo escrito y lo que hay", () => {
  assert.equal(ver("", null).vista, "inicio");
  assert.equal(ver("99-01", null).vista, "espera");
  assert.equal(ver("99-01", { filas: [], manzana }).vista, "manzana");
  assert.equal(ver("99-55", { filas: [], manzana: null }).vista, "vacia");
  assert.equal(ver("99-01-01", { filas: [], manzana }).fila.aguas.abonado, "4096");
  assert.deepEqual([ver("99-01-02", { filas: [], manzana }).vista, ver("99-01-02", { filas: [], manzana }).filas.length], ["lote", 2]);
  assert.equal(ver("99-01-02", { filas: [], manzana }, idDe(FILAS[2])).fila.aguas.abonado, "2946");
  assert.equal(ver("99-01-02-02", { filas: [], manzana }).fila.aguas.abonado, "2946");
  assert.equal(ver("99-01-02-09", { filas: [], manzana }).lote.length, 2);
  assert.equal(ver("rosa", { filas: FILAS }).vista, "lista");
  assert.equal(ver("rosa", { filas: FILAS }, idDe(FILAS[0])).volver, true);
  assert.equal(ver("2945", { filas: [FILAS[1]], manzana }).vista, "cuenta");
  assert.equal(ver("nadie", { filas: [], barrios: [] }).vista, "vacia");
  assert.equal(ver("ficticia", { filas: [], barrios: [{ codigo: "99" }] }).vista, "lista");
});

test("junta las cuentas por lote y compara titulares sin importar orden ni tildes", () => {
  assert.deepEqual(lotesDe(FILAS).map((l) => [l.lote, l.filas.length, l.saldo, l.sin]), [["01", 1, 120, false], ["02", 2, 240, false], ["03", 1, 0, true]]);
  assert.equal(titularDistinto("PEREZ LOPEZ JUAN", "Juan Pérez López"), false);
  assert.equal(titularDistinto("JUAN PEREZ", "JUAN CARLOS PEREZ LOPEZ"), false);
  assert.equal(titularDistinto("JULIO EJEMPLO", "ROSA MUESTRA"), true);
  assert.equal(titularDistinto("", "ROSA"), false);
  assert.deepEqual([nombreHallado(FILAS[0], "MUÉSTRA ro"), nombreHallado(FILAS[0], "julio"), nombreHallado(FILAS[3], "rosa")], ["ROSA MUESTRA (en la Alcaldía)", "JULIO EJEMPLO", "ROSA MUESTRA"]);
  assert.deepEqual(comparacion(FILAS[3]).map((f) => f.aguas), Array(5).fill("Sin cuenta"));
});

test("la hoja lleva todas las consultas elegidas y todo lo de la Alcaldía", () => {
  const hoja = hojaConsultas(FILAS, { aguas: "2026-12-28T18:00:00Z", alcaldia: "2026-12-04T18:00:00Z" });
  assert.deepEqual([hoja.titulo, hoja.detalle, hoja.secciones.length, hoja.pie], ["Consulta de claves", "4 consultas", 8, "Aguas al 28 de diciembre · Alcaldía al 4 de diciembre"]);
  assert.equal(hoja.secciones[2].titulo, "2. JULIO EJEMPLO");
  assert.match(hoja.secciones[1].texto.join(" "), /Servicios: Agua.*Habita el propietario: Sí.*Avalúo del terreno: L 1,000\.00/);
  assert.equal(hojaConsultas([FILAS[0]], null).archivo, "consulta-99-01-01-01");
});
