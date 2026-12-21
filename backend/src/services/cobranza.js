export const MINIMO = 100000; // L 1,000 en centavos
import { claveCanonica } from "../utils/claveCanonica.js";

const limpio = v => String(v ?? "").trim();
const centavos = v => Math.round(Number(v) * 100);
const campos = ["agua","alcantarillado","barrido","recoleccion","desechos_peligrosos"];

export function analizarCobranza(registros, minimo = MINIMO) {
  const porId = new Map(), claves = new Map();
  const filas = registros.map((r, i) => {
    const id = limpio(r.abonado);
    const clave = claveCanonica(r.clave_catastral);
    const fila = { indice: i, id, clave: limpio(r.clave_catastral), barrio: limpio(r.barrio_colonia),
      nombre: limpio(r.nombre || r.inquilino), saldo: centavos(r.total), agua: r.agua === "S" };
    if (id) porId.set(id, porId.has(id) ? null : fila);
    if (clave) claves.set(clave, (claves.get(clave) || 0) + 1);
    return fila;
  });
  const pendientes = [];
  for (const fila of filas) {
    const r = registros[fila.indice];
    for (const [campo, origen] of [["capital","valor"],["intereses","intereses"]]) {
      const n = centavos(r[origen]);
      fila[campo] = limpio(r[origen]) && Number.isSafeInteger(n) ? n : null;
    }
    const motivos = [];
    const clave = claveCanonica(fila.clave);
    if (!fila.id) motivos.push("Sin abonado");
    else if (!porId.get(fila.id)) motivos.push("Abonado repetido");
    if (!clave) motivos.push("Clave incompleta");
    else if (claves.get(clave) > 1) motivos.push("Clave compartida");
    if (!fila.barrio) motivos.push("Sin barrio");
    if (!fila.nombre) motivos.push("Sin titular");
    if (!Number.isSafeInteger(fila.saldo) || r.total == null || r.total === "") {
      fila.saldo = null;
      motivos.push("Saldo no disponible");
    } else if (fila.saldo <= 0) continue;
    if (!campos.some(c => r[c] === "S")) motivos.push("Sin servicios activos");
    if (r.valor != null && r.intereses != null && fila.saldo != null &&
        Math.abs(centavos(r.valor) + centavos(r.intereses) - fila.saldo) > 1) motivos.push("Capital e intereses no cuadran");
    fila.motivo = motivos.join(" · ");
    if ((fila.agua && fila.saldo >= minimo) || fila.motivo) pendientes.push(fila);
  }
  pendientes.sort((a,b) => b.saldo - a.saldo);
  return { pendientes, porId };
}

export function seguimiento(filas, porId) {
  return filas.map(f => {
    const actual = porId.get(f.id);
    const misma = actual && claveCanonica(actual.clave) === claveCanonica(f.clave) && actual.nombre === f.nombre;
    const saldo = misma ? actual.saldo : null;
    const estado = !porId.has(f.id) ? "Ausente" : saldo == null ? "Verificar identidad o saldo" :
      saldo <= 0 ? "Al día" : saldo < f.saldo ? "Disminuyó" : saldo > f.saldo ? "Aumentó" : "Sin cambios";
    return { ...f, antes: f.saldo, saldo, estado };
  });
}

export function seleccionarReporte(ids, porId, notas, desde = MINIMO, hasta = null) {
  if (!Number.isSafeInteger(desde) || desde < 0 ||
      (hasta !== null && (!Number.isSafeInteger(hasta) || hasta < desde))) return null;
  if (!Array.isArray(ids) || !ids.length || ids.length > 1000 || new Set(ids).size !== ids.length) return null;
  const filas = [];
  for (const id of ids) {
    const f = porId.get(id);
    if (!f || !f.agua || f.motivo || !(f.saldo > 0) || f.saldo < desde || (hasta !== null && f.saldo > hasta) || notas.get(id)?.excluido) return null;
    filas.push({ ...f, nota: notas.get(id)?.nota || "" });
  }
  return filas;
}

export function cambiosImpresos(anteriores, porId, incluirTodos = false) {
  const filas = [];
  let verificar = 0;
  for (const antes of anteriores) {
    const actual = porId.get(antes.id);
    if (!actual || !Number.isSafeInteger(actual.saldo) || !Number.isSafeInteger(antes.saldo)
      || !claveCanonica(antes.clave) || claveCanonica(actual.clave) !== claveCanonica(antes.clave)
      || !actual.nombre || actual.nombre !== limpio(antes.nombre)) {
      verificar++;
      continue;
    }
    // El saldo ya incluye los intereses. Un aumento de un componente compensa la baja del otro.
    const abono = Math.max(0, antes.saldo - Math.max(0, actual.saldo));
    if (!incluirTodos && !abono) continue;
    filas.push({ ...actual, antes: antes.saldo, origen: antes.corte, abono,
      capitalAntes: antes.capital ?? null, interesesAntes: antes.intereses ?? null,
      estado: actual.saldo <= 0 ? "Al día" : actual.saldo < antes.saldo ? "Disminuyó" : actual.saldo === antes.saldo ? "Sin cambios" : "Aumentó" });
  }
  return { filas, verificar };
}

// Cuentas de todo el padrón que bajaron desde el corte anterior. Solo se comparan las que
// conservan abonado, clave y titular. Una baja no confirma un pago: puede ser un ajuste.
export function bajasDelCorte(saldos, porId) {
  const anteriores = [];
  for (const [id, c] of saldos) {
    if (!c.ambiguo && c.clave && c.titular && c.total > 0)
      anteriores.push({ id, clave:c.clave, nombre:c.titular, saldo:c.total, capital:c.capital, intereses:c.intereses });
  }
  return cambiosImpresos(anteriores, porId).filas
    .map(({ id,clave,nombre,barrio,saldo,capital,intereses,antes,capitalAntes,interesesAntes,abono,estado }) =>
      ({ id,clave,nombre,barrio,saldo,capital,intereses,antes,capitalAntes,interesesAntes,abono,estado }))
    .sort((a,b) => b.abono - a.abono);
}

export function contarCobranza(pendientes, notas) {
  const n = { revisar:0, inconsistencias:0, nuevos:0 };
  for (const f of pendientes) {
    if (f.motivo) n.inconsistencias++;
    else if (f.saldo >= MINIMO && !notas.get(f.id)?.excluido) {
      n.revisar++;
      if (f.nuevo) n.nuevos++;
    }
  }
  return n;
}

// Lo que se ve en el Resumen, ya sumado: unos KB en vez de la lista completa. Tiene la misma
// forma que `portadaDe` de frontend/src/modules/requests/cartera.js (una prueba las compara).
const PRIMERAS = 50;
export function portadaCobranza(pendientes, { notas, marcas, cambios, bajas, reportes }) {
  const p = { ...contarCobranza(pendientes, notas), reportes, total:0, capital:0, intereses:0, completo:true, impresas:0, deudores:[] };
  const barrios = new Map();
  for (const f of pendientes) {
    if (f.motivo || f.saldo < MINIMO || notas.get(f.id)?.excluido) continue;
    p.total += f.saldo;
    p.capital += f.capital;
    p.intereses += f.intereses;
    if (f.capital == null || f.intereses == null) p.completo = false;
    if (marcas.has(f.id)) p.impresas++;
    if (p.deudores.length < PRIMERAS) p.deudores.push(f);
    if (!barrios.has(f.barrio)) barrios.set(f.barrio, { nombre:f.barrio, saldo:0, n:0 });
    const b = barrios.get(f.barrio);
    b.saldo += f.saldo;
    b.n++;
  }
  p.barrios = [...barrios.values()].sort((a,b) => b.saldo - a.saldo);
  p.abonos = null;
  if (cambios) {
    const suma = filas => ({ n:filas.length, suma:filas.reduce((n,f) => n + f.abono, 0) });
    const impresas = cambios.filas.map(f => ({ ...f, marcada:true }));
    const abono = impresas.filter(f => f.abono > 0);
    const otros = (bajas?.filas || []).filter(f => !cambios.marcadas.has(f.id)).map(f => ({ ...f, origen:bajas.codigo || bajas.fecha, marcada:false }));
    const todo = [...abono, ...otros].sort((a,b) => b.abono - a.abono);
    p.abonos = { todo:suma(todo), abono:suma(abono), otros:bajas ? suma(otros) : null, igual:impresas.length - abono.length,
      impresas:impresas.length, verificar:cambios.verificar, origenes:[...new Set(todo.map(f => f.origen))], primeros:todo.slice(0,PRIMERAS) };
  }
  return p;
}
