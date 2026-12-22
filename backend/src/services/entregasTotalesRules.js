// Total de facturas de un barrio corregido a mano. El sistema lo calcula solo (cuentas del
// padrón menos Exclusiones para el cuadre; ciclos anteriores para saber si el barrio ya se
// completó), pero cuando hay facturas repetidas ese número sale inflado y parece que faltan
// facturas. La corrección manda en los dos sitios hasta que se quita.
import { fail } from "./entregasRules.js";

export const MAX_FACTURAS_BARRIO = 20000;
export const MAX_NOTA_TOTAL = 200;

export const normalizarTotal = (payload = {}) => {
  const texto = String(payload.facturas ?? "").replace(/[,\s]/g, "");
  if (!/^\d+$/.test(texto) || Number(texto) < 1) throw fail("Escribe cuántas facturas lleva el barrio, de 1 en adelante.");
  if (Number(texto) > MAX_FACTURAS_BARRIO) throw fail(`El total no puede pasar de ${MAX_FACTURAS_BARRIO.toLocaleString("en-US")} facturas.`);
  const nota = String(payload.nota ?? "").replace(/\s+/g, " ").trim();
  if (nota.length > MAX_NOTA_TOTAL) throw fail(`La nota admite ${MAX_NOTA_TOTAL} caracteres como máximo.`);
  return { facturas: Number(texto), nota };
};

// Reemplaza en las cargas de los ciclos anteriores las de los barrios corregidos. En `carga`
// (facturas y notas de cobro juntas) las notas se conservan y solo cambia lo de facturas.
export const corregirCargas = ({ carga = new Map(), cargaFacturas = new Map(), totales = new Map() } = {}) => {
  const todo = new Map(carga);
  const facturas = new Map(cargaFacturas);
  for (const [codigo, { facturas: total }] of totales) {
    const previa = carga.get(codigo);
    const notas = Math.max((previa?.documentos || 0) - (cargaFacturas.get(codigo)?.documentos || 0), 0);
    todo.set(codigo, { ciclos: 0, jornadas: null, ...previa, documentos: total + notas, ultimo: total + notas, fuente: "corregido" });
    facturas.set(codigo, { ...cargaFacturas.get(codigo), documentos: total, ultimo: total });
  }
  return { carga: todo, cargaFacturas: facturas };
};
