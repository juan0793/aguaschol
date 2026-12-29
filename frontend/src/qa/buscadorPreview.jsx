// Banco de Buscar clave (administración, técnicos y Gerencia) dentro de la app. El plano es el de la
// app; cuentas, nombres y saldos son inventados. ?rol=operator|gerente · ?previa=1 · ?lento=1 (900 ms)
// ?sinplano=1. En la consola: window.__fallar = true y window.__registro (lo que se pidió).
import plano from "../../../backend/data/ciudad-tablero.json";
import { leerBusqueda } from "../modules/lookup/buscador/buscadorDatos";

const params = new URLSearchParams(window.location.search);
let anterior = window.fetch;
const opciones = { lento: params.get("lento"), sinplano: params.get("sinplano") };
window.__registro = [];

const azar = (s) => { const x = Math.sin(s * 12.9898) * 43758.5453; return x - Math.floor(x); };
const NOMBRES = ["MARTA EJEMPLO SOTO", "JULIO MUESTRA PAZ", "ROSA PRUEBA LAÍNEZ", "CARLOS EJEMPLO RÍOS", "ANA MUESTRA FLORES", "PEDRO PRUEBA MEJÍA", "LUISA EJEMPLO CANO"];
const dos = (n) => String(n).padStart(2, "0");
const BARRIO = (codigo) => (codigo === "113" ? "Residencial Ficticia" : `Barrio de Prueba ${codigo}`);
const manzanas = new Map([["113", ["01", "02", "101"]]]);
for (const [codigo, , mz] of plano.m) if (codigo && mz) manzanas.set(codigo, [...new Set([...(manzanas.get(codigo) || []), mz])].sort());

let abonado = 1000;
const filasDe = new Map();
const semilla = (t) => [...t].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 9973, 7);
const armar = (codigo, mz) => {
  const llave = `${codigo}-${mz}`;
  if (filasDe.has(llave)) return filasDe.get(llave);
  const s = semilla(llave), total = 4 + Math.floor(azar(s) * 34), filas = [];
  for (let i = 1; i <= total; i += 1) {
    const a = azar(s + i), base = `${llave}-${dos(i)}`, nombre = NOMBRES[Math.floor(a * 97) % 7], debe = Math.round(a * a * 9000 * 100) / 100;
    const cuentas = a > 0.93 ? 3 : 1;
    for (let u = 1; u <= cuentas; u += 1) {
      const clave = `${base}-${dos(u)}`, sin = a < 0.16, capital = a < 0.32 ? 0 : debe, intereses = Math.round(capital * 0.18 * 100) / 100;
      const aguas = sin ? null : { abonado: String((abonado += 1)), clave, nombre: u > 1 ? NOMBRES[(i + u) % 7] : nombre, direccion: BARRIO(codigo).toUpperCase(), monto: capital, intereses, total: capital + intereses, servicios: ["agua", "alcantarillado", "recoleccion"].slice(0, 1 + (i % 3)), factura: { estado: ["ENTREGADA", "LOTE_ABIERTO", "SIN_LOTE"][i % 3], responsable: "Técnico A", fecha: "2026-12-22" } };
      const alcaldia = u > 1 || a > 0.88 && a < 0.93 ? [] : [{ clave: a > 0.5 ? base : clave, nombre: a > 0.7 ? NOMBRES[(i + 3) % 7] : nombre, direccion: `Bloque ${mz}, casa ${i}`, caserio: BARRIO(codigo), codigoCaserio: `0601${codigo}`, identidad: i % 3 ? `0601-19${dos(60 + (i % 30))}-00${dos(i)}${i % 10}` : "", naturaleza: "Urbana", habita: i % 4 ? "S" : "N", periodo: String(2021 + (i % 5)), monto: Math.round(debe / 3), intereses: Math.round(debe / 15), total: Math.round(debe / 3) + Math.round(debe / 15), terreno: 42000 + i * 1500, edificacion: 90000 + i * 3200 }];
      filas.push({ clave: aguas ? clave : alcaldia[0].clave, base, aguas, alcaldia, soloLote: Boolean(aguas && alcaldia[0] && alcaldia[0].clave !== clave) });
    }
  }
  filasDe.set(llave, filas);
  return filas;
};
const deBarrio = (codigo) => (manzanas.get(codigo) || []).map((mz) => [mz, armar(codigo, mz)]);
const manzana = (codigo, mz) => (manzanas.get(codigo)?.includes(mz) ? { barrio: codigo, nombre: BARRIO(codigo), mz, filas: armar(codigo, mz) } : null);
const todas = () => [...manzanas.keys()].flatMap((c) => deBarrio(c).flatMap(([, f]) => f));
const fechas = { aguas: "2026-12-28T18:00:00Z", alcaldia: "2026-12-04T18:00:00Z" };

const responderBusqueda = (q) => {
  const que = leerBusqueda(q);
  if (que.tipo === "barrio") {
    const mzs = deBarrio(que.barrio).map(([mz, filas]) => { const lotes = [...new Set(filas.map((f) => f.base))]; return [mz, lotes.length, lotes.filter((l) => filas.every((f) => f.base !== l || !f.aguas)).length]; });
    const suma = (i) => mzs.reduce((n, m) => n + m[i], 0);
    return { ...que, resumen: mzs.length ? { codigo: que.barrio, nombre: BARRIO(que.barrio), manzanas: mzs, lotes: suma(1), sin: suma(2) } : null, filas: [], fechas };
  }
  if (que.mz) return { ...que, manzana: manzana(que.barrio, que.mz), filas: [], fechas };
  const t = (que.texto || "").normalize("NFD").replace(/\p{M}/gu, "").split(" ");
  const sirve = que.tipo === "abonado" ? (f) => f.aguas?.abonado === que.numero
    : que.tipo === "identidad" ? (f) => f.alcaldia[0]?.identidad.replace(/\D/g, "").startsWith(que.cifras)
      : (f) => { const n = `${f.aguas?.nombre || ""} ${f.alcaldia[0]?.nombre || ""}`.normalize("NFD").replace(/\p{M}/gu, ""); return t.every((p) => n.includes(p)); };
  const filas = todas().filter(sirve);
  const una = filas.length === 1 ? filas[0].base.split("-") : null;
  return { ...que, filas: filas.slice(0, 50), hayMas: filas.length > 50, barrios: que.tipo === "nombre" ? [...manzanas.keys()].filter((c) => BARRIO(c).toUpperCase().includes(que.texto)).slice(0, 6).map((codigo) => ({ codigo, nombre: BARRIO(codigo) })) : [], ...(una ? { manzana: manzana(una[0], una[1]) } : {}), fechas };
};

const json = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });
const responder = async (entrada, init) => {
  const url = typeof entrada === "string" ? entrada : entrada.url, camino = url.replace(/^.*\/api/, "");
  if (camino.startsWith("/claves/buscador/plano")) return opciones.sinplano ? json({}, 500) : json(plano);
  if (camino.startsWith("/claves/buscador")) {
    const pedido = new Headers(init?.headers).get("X-Consulta") || "";
    if (pedido === "preparar") return new Response(null, { status: 204 });
    const q = decodeURIComponent(pedido.slice(2));
    window.__registro.push(q);
    await new Promise((listo) => { setTimeout(listo, opciones.lento ? 900 : 60); });
    return window.__fallar ? json({ message: "El servidor no respondió." }, 500) : json(responderBusqueda(q));
  }
  if (camino.startsWith("/clandestinos/expediente")) {
    await new Promise((listo) => { setTimeout(listo, 150); });
    const conFicha = /[02468]$/.test(camino);
    return json({ clave: "", fichas: conFicha ? [{ id: 9001, estado: "Por visitar" }] : [], banco: [], reclamos: conFicha ? 1 : 0, abiertos: conFicha ? 1 : 0, reportes: 0, inspecciones: 0, eventos: conFicha ? [{ fecha: "2026-11-20T15:00:00Z", tipo: "Ficha", id: 9001, detalle: "Creada por visitar" }, { fecha: "2026-12-02T15:00:00Z", tipo: "Reclamo", id: 12, detalle: "No le llegó la factura" }] : [] });
  }
  return anterior(entrada, init);
};
// El armazón pone su propio fetch al cargarse: queda como el siguiente de este.
Object.defineProperty(window, "fetch", { get: () => responder, set: (otro) => { anterior = otro; } });
await import("./shellPreview");
