// Buscar clave de administración: qué se está escribiendo, qué se muestra y con qué palabras.
// Sin React, con pruebas. `leerBusqueda` repite la del servidor (backend/src/services/buscadorRules.js)
// para mover la ciudad antes de que lleguen los datos; una prueba comprueba que coincidan.
import { diaLargo, montoTexto, textoFactura } from "../cuentaTextos.js";

const dos = (n) => String(Number(n)).padStart(2, "0");
const CORTA = { tipo: "corta" };
const claveRural = (t) => { const k = t.replace(/[\s.-]+/g, "-"); return /^[A-Z]{2}-\d{2,3}-\d{2,3}(-[A-Z0-9]{1,3})?$/.test(k) ? k : ""; };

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

// Mientras se escribe, "99-0" todavía no es la manzana 00: el último tramo de una sola cifra
// espera a la otra. Con Enter se toma como está.
export const leerEscrito = (texto, { terminado = false } = {}) => {
  const t = String(texto ?? "").trim();
  const partes = /^\d{1,3}(?:[ .-]+\d{0,3}){1,3}$/.test(t) ? t.split(/[ .-]+/) : [];
  if (!terminado && partes.length > 1 && partes[partes.length - 1].length < 2) {
    return { ...leerBusqueda(partes.slice(0, -1).join("-")), numero: undefined, incompleta: true };
  }
  const que = leerBusqueda(t);
  return partes.length > 1 ? { ...que, numero: undefined } : que;
};

// Lo que se pide al servidor. Una clave pide su manzana completa: los demás lotes ya quedan aquí.
export const llaveDe = (que) => {
  switch (que.tipo) {
    case "barrio": return que.barrio;
    case "manzana": case "clave": return `${que.barrio}-${que.mz}`;
    case "abonado": return `ABONADO ${que.numero}`;
    case "rural": return que.clave;
    case "identidad": return que.cifras.length < 10 ? `${que.cifras.slice(0, 4)}-${que.cifras.slice(4)}`.replace(/^(\d{4}-\d{4})(?=\d)/, "$1-") : que.cifras;
    case "nombre": return que.texto;
    default: return "";
  }
};

export const idDe = (fila) => `${fila.clave}|${fila.aguas?.abonado || ""}|${fila.clave ? "" : fila.alcaldia[0]?.nombre || ""}`;
export const nombreDe = (fila) => fila.aguas?.nombre || fila.alcaldia[0]?.nombre || "Titular sin registrar";
export const saldoDe = (fila) => Number(fila.aguas?.total) || 0;
export const cuantos = (n, uno, varios) => `${Number(n).toLocaleString("en-US")} ${n === 1 ? uno : varios}`;

// Las filas de una manzana juntas por lote, en orden de clave.
export const lotesDe = (filas = []) => {
  const lotes = new Map();
  for (const fila of filas) {
    if (!lotes.has(fila.base)) lotes.set(fila.base, { base: fila.base, lote: fila.base.split("-")[2], filas: [], saldo: 0, sin: true });
    const lote = lotes.get(fila.base);
    lote.filas.push(fila);
    if (fila.aguas) { lote.sin = false; lote.saldo += Math.max(0, saldoDe(fila)); }
  }
  return [...lotes.values()];
};
export const datoLote = (lote) => (lote.sin ? { texto: "Sin cuenta", tono: "ocre" } : lote.saldo > 0 ? { texto: montoTexto(lote.saldo), tono: "" } : { texto: "Al día", tono: "verde" });
export const datoFila = (fila) => {
  if (!fila.aguas) return { texto: "Sin cuenta", tono: "ocre" };
  const saldo = saldoDe(fila);
  return saldo > 0 ? { texto: montoTexto(saldo), tono: "" } : { texto: saldo < 0 ? "A favor" : "Al día", tono: "verde" };
};

/**
 * Qué se ve. `datos`: respuesta de lo escrito (o null si no ha llegado) · `elegida`: idDe(fila) tocada.
 * vista: inicio | espera | barrio | manzana | lote | cuenta | lista | vacia
 */
export const resolver = ({ que, datos, elegida = "" }) => {
  if (que.tipo === "corta") return { vista: "inicio" };
  if (!datos) return { vista: "espera" };
  if (que.tipo === "barrio") {
    // "113" también puede ser un abonado; "113-" ya no.
    const filas = que.numero ? datos.filas : [];
    const fila = filas.find((f) => idDe(f) === elegida);
    if (fila) return { vista: "cuenta", fila, volver: true };
    return datos.resumen || filas.length ? { vista: "barrio", filas } : { vista: "vacia" };
  }
  if (que.tipo === "manzana") return datos.manzana ? { vista: "manzana" } : { vista: "vacia" };
  if (que.tipo === "clave") {
    const delLote = (datos.manzana?.filas || []).filter((f) => f.base === que.base);
    const filas = que.clave === que.base ? delLote : delLote.filter((f) => f.clave === que.clave);
    if (!filas.length) return { vista: "vacia", lote: delLote.length ? delLote : null };
    const fila = filas.length === 1 ? filas[0] : filas.find((f) => idDe(f) === elegida);
    return fila ? { vista: "cuenta", fila, filas: delLote, volver: filas.length > 1 } : { vista: "lote", filas };
  }
  const { filas } = datos;
  if (!filas.length && !datos.barrios?.length) return { vista: "vacia" };
  const fila = filas.length === 1 && !datos.barrios?.length ? filas[0] : filas.find((f) => idDe(f) === elegida);
  return fila ? { vista: "cuenta", fila, volver: filas.length > 1 || datos.barrios?.length > 0 } : { vista: "lista", filas };
};

// "JUAN PÉREZ LÓPEZ" y "PEREZ LOPEZ JUAN" son la misma persona, y "JUAN PEREZ" puede serlo.
const palabras = (t) => String(t || "").normalize("NFD").replace(/\p{M}/gu, "").toUpperCase().split(/[^A-Z0-9]+/).filter((p) => p.length > 1);
export const titularDistinto = (a, b) => {
  const [corta, larga] = [palabras(a), palabras(b)].sort((x, y) => x.length - y.length);
  return corta.length > 0 && !corta.every((p) => larga.includes(p));
};

// En una búsqueda por nombre, el que coincidió: puede ser el de la Alcaldía o el inquilino.
export const nombreHallado = (fila, texto) => {
  const pedidas = palabras(texto), trae = (n) => pedidas.length > 0 && pedidas.every((p) => palabras(n).some((x) => x.includes(p)));
  if (trae(fila.aguas?.nombre)) return fila.aguas.nombre;
  if (trae(fila.aguas?.inquilino)) return `${fila.aguas.inquilino} (inquilino)`;
  const m = fila.alcaldia.find((x) => trae(x.nombre));
  return m ? (fila.aguas ? `${m.nombre} (en la Alcaldía)` : m.nombre) : nombreDe(fila);
};

const siNo = (v) => ({ S: "Sí", SI: "Sí", N: "No", NO: "No" }[String(v || "").trim().toUpperCase()] || v || "");
export const estadoDe = (fila) => {
  if (fila.aguas) return fila.alcaldia.length ? { texto: "Está en Aguas y en la Alcaldía", tono: "verde" } : { texto: "Está en Aguas y no en la Alcaldía", tono: "ocre" };
  return { texto: fila.loteConCuenta ? "Esta clave no tiene cuenta en Aguas; el lote sí" : "Está en la Alcaldía y no tiene cuenta en Aguas", tono: "ocre" };
};

const SIN = { aguas: "Sin cuenta", alcaldia: "Sin registro" };
export const comparacion = (fila) => {
  const a = fila.aguas, m = fila.alcaldia[0];
  const fila3 = (dato, deA, deM, mas = {}) => ({ dato, aguas: a ? deA : SIN.aguas, alcaldia: m ? deM : SIN.alcaldia, faltaA: !a, faltaM: !m, ...mas });
  const distinto = Boolean(a && m && titularDistinto(`${a.nombre} ${a.inquilino || ""}`, m.nombre));
  return [
    fila3(distinto ? "Titular distinto" : "Titular", a?.nombre || "Sin nombre", m?.nombre || "Sin nombre", { distinto }),
    ...(a?.inquilino ? [fila3("Inquilino", a.inquilino, "—")] : []),
    fila3("Barrio", a?.direccion || "—", m?.caserio || m?.direccion || "—"),
    fila3("Capital", montoTexto(a?.monto), montoTexto(m?.monto)),
    fila3("Intereses", montoTexto(a?.intereses), montoTexto(m?.intereses)),
    fila3("Saldo total", montoTexto(a?.total), montoTexto(m?.total), { total: true })
  ];
};

// Todo lo demás que trae la Alcaldía de un registro.
export const datosMunicipales = (m) => {
  const terreno = Number(m.terreno) || 0, edificacion = Number(m.edificacion) || 0;
  return [
    ["Dirección", m.direccion], ["Clave en la Alcaldía", m.clave], ["Último período pagado", m.periodo],
    ["Naturaleza", m.naturaleza], ["Habita el propietario", siNo(m.habita)], ["Identidad", m.identidad],
    ["Caserío", m.caserio], ["Código de caserío", m.codigoCaserio], ["Avalúo total", montoTexto(terreno + edificacion)],
    ["Avalúo del terreno", montoTexto(m.terreno)], ["Avalúo de edificación", montoTexto(m.edificacion)]
  ].map(([dato, valor]) => [dato, String(valor ?? "").trim() || "Sin dato"]);
};

const SERVICIOS = [["agua", "Agua"], ["alcantarillado", "Alcantarillado"], ["recoleccion", "Recolección"], ["barrido", "Barrido"], ["desechos_peligrosos", "Desechos peligrosos"]];
export const serviciosDe = (aguas) => SERVICIOS.filter(([k]) => aguas.servicios.includes(k)).map(([, t], i) => (i ? t.toLowerCase() : t)).join(", ") || "Ninguno activo";
export const facturaDe = (aguas) => textoFactura(aguas?.factura);

export const antecedentes = (expediente) => {
  if (!expediente) return "";
  const partes = [
    ...expediente.fichas.map((f) => `Ficha #${f.id} ${String(f.estado).toLowerCase()}`),
    ...expediente.banco.map((b) => `Banco #${b.id} ${String(b.estado).toLowerCase()}`),
    expediente.reclamos ? (expediente.abiertos ? cuantos(expediente.abiertos, "reclamo sin cerrar", "reclamos sin cerrar") : cuantos(expediente.reclamos, "reclamo cerrado", "reclamos cerrados")) : "",
    expediente.inspecciones ? cuantos(expediente.inspecciones, "inspección", "inspecciones") : "",
    expediente.reportes ? cuantos(expediente.reportes, "reporte técnico", "reportes técnicos") : ""
  ].filter(Boolean);
  return partes.join(" · ") || "Sin fichas, reclamos ni inspecciones";
};

const diaDe = (iso) => {
  if (!iso || !Number.isFinite(Date.parse(iso))) return "";
  return diaLargo(new Date(Date.parse(iso) - 6 * 3600000).toISOString());
};
export const fechasTexto = (fechas) => [["Aguas", fechas?.aguas], ["Alcaldía", fechas?.alcaldia]]
  .filter(([, f]) => diaDe(f)).map(([de, f]) => `${de} al ${diaDe(f)}`).join(" · ");

// Datos de una cuenta para abrir o llenar su ficha (con los nombres del padrón).
export const cuentaDelPadron = (fila) => ({
  clave_catastral: fila.clave, abonado: fila.aguas.abonado, nombre: fila.aguas.nombre, inquilino: fila.aguas.inquilino || "",
  barrio_colonia: fila.aguas.direccion || "", ...Object.fromEntries(SERVICIOS.map(([k]) => [k, fila.aguas.servicios.includes(k) ? "S" : "N"]))
});
export const fichaSinCuenta = (fila) => {
  const m = fila.alcaldia[0] || {};
  const barrio = m.caserio || m.direccion || "";
  return {
    clave_catastral: fila.clave, nombre_catastral: m.nombre || "", barrio_colonia: barrio, identidad: m.identidad || "",
    comentarios: "Clandestino", estado_padron: "clandestino", clave_alcaldia: m.clave || "", nombre_alcaldia: m.nombre || "", barrio_alcaldia: barrio
  };
};
