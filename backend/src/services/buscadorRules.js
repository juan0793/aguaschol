// Qué se está buscando en Buscar clave (administración), sin base de datos y con pruebas.
// La clave es una dirección: barrio, manzana, lote y cuenta. La pantalla usa la misma lectura
// (frontend/src/modules/lookup/buscador/buscadorDatos.js); una prueba comprueba que coincidan.
import { claveRural } from "../utils/claveCanonica.js";

const dos = (n) => String(Number(n)).padStart(2, "0");
const CORTA = { tipo: "corta" };

const deClave = (partes) => {
  if (!Number(partes[0])) return CORTA;
  const [barrio, mz, lote, unidad] = partes.map(dos);
  if (lote) return { tipo: "clave", barrio, mz, base: `${barrio}-${mz}-${lote}`, clave: [barrio, mz, lote, unidad].filter(Boolean).join("-") };
  return mz ? { tipo: "manzana", barrio, mz } : { tipo: "barrio", barrio };
};

export const leerBusqueda = (texto) => {
  const t = String(texto ?? "").trim().replace(/\s+/g, " ").toUpperCase().replace(/^(?:(?:BUSCAR|CLAVE|NOMBRE|SALDO DE) )+/, "");
  const abonado = /^(?:ABONADO|CUENTA)\s*(?:N[.º°]*\s*)?(\d{1,9})$/.exec(t);
  if (abonado) return { tipo: "abonado", numero: String(Number(abonado[1])) };
  if (!t || t.length > 100) return CORTA;
  const rural = claveRural(t);
  if (rural) return { tipo: "rural", clave: rural };
  if (/^\d{4}-\d{0,4}(-\d{0,5})?$/.test(t) || /^\d{10,13}$/.test(t)) {
    const cifras = t.replace(/\D/g, "");
    return cifras.length >= 7 ? { tipo: "identidad", cifras } : CORTA;
  }
  if (/^\d+$/.test(t)) {
    if (t.length === 1) return CORTA;
    // "113" puede ser el barrio o el abonado: se muestran los dos.
    if (t.length <= 3) return Number(t) ? { tipo: "barrio", barrio: dos(t), numero: String(Number(t)) } : CORTA;
    if (t.length <= 5) return { tipo: "abonado", numero: String(Number(t)) };
    if (t.length > 9) return CORTA;
    const n = t.length % 2 ? 3 : 2;
    return deClave([t.slice(0, n), ...t.slice(n).match(/\d\d/g)]);
  }
  if (/^[\d .-]+$/.test(t)) {
    const partes = t.split(/[ .-]+/).filter(Boolean);
    return partes.length && partes.length <= 4 && partes.every((p) => p.length <= 3) ? deClave(partes) : CORTA;
  }
  return (t.match(/\p{L}/gu) || []).length >= 3 ? { tipo: "nombre", texto: t } : CORTA;
};
