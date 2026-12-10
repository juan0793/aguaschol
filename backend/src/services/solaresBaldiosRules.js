// Solares baldíos (2026-12-03). Reglas puras: de dónde sale cada solar, cómo se
// agrupa por lote y qué se sabe de él. Tres orígenes:
//   entregas  facturas que el técnico no entregó con el motivo "Solar baldío" o con
//             una observación que lo dice ("solar", "baldío", "terreno vacío"…)
//   campo     puntos del banco de clandestinos marcados como lote baldío en QField
//   manual    claves o abonados que agregó administración
// Administración también puede decir "no es solar": esa clave sale de la lista aunque
// algún origen la vuelva a detectar.

import { llaveExclusion } from "./entregasExclusionesRules.js";

export const TIPOS_SOLAR = ["CLAVE", "ABONADO"];
export const MOTIVO_SOLAR = "SOLAR_BALDIO";
export const MAX_SOLARES_POR_ENVIO = 500;
const MAX_NOTA = 200;

// Lo que suele escribir el técnico. "Solar" y "baldío" bastan; "terreno" y "lote" solo
// con una palabra que diga que está vacío, para no tomar "lote 5" o "terreno de al lado".
export const TEXTO_SOLAR = /\bsolar\b|bald[ií]o|(terreno|lote|predio)\s+(vac[ií]o|sin\s+constru|abandonado|monte)|sin\s+construcci[oó]n|no\s+hay\s+casa|\bmontarral\b/i;
// Prefiltro de MySQL: amplio a propósito; el texto se vuelve a revisar con TEXTO_SOLAR.
export const SQL_TEXTO_SOLAR = "solar|bald|vac|constru|no hay casa|montarral";

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const redondear = (valor) => Number(Number(valor || 0).toFixed(2));
const clean = (valor) => String(valor ?? "").trim();

export const esTextoSolar = (texto) => TEXTO_SOLAR.test(String(texto ?? ""));

export const llaveSolar = llaveExclusion;

// Un solar es un lote: se identifica por las cifras de su clave. Si solo se conoce el
// abonado, se busca su clave en el padrón; si no está, queda con el abonado ("A…").
export const identidadSolar = ({ clave = "", abonado = "" } = {}, indice) => {
  const abonadoLlave = llaveSolar("ABONADO", abonado);
  let claveTexto = clean(clave);
  let claveLlave = llaveSolar("CLAVE", claveTexto);
  let cuentas = claveLlave ? indice?.porClave?.get(claveLlave) || [] : [];
  if (!claveLlave && abonadoLlave) {
    cuentas = indice?.porAbonado?.get(abonadoLlave) || [];
    claveTexto = clean(cuentas[0]?.clave_catastral);
    claveLlave = llaveSolar("CLAVE", claveTexto);
    if (claveLlave) cuentas = indice?.porClave?.get(claveLlave) || cuentas;
  }
  if (claveLlave.length < 6) claveLlave = "";
  return {
    llave: claveLlave || (abonadoLlave ? `A${abonadoLlave}` : ""),
    clave: claveLlave ? claveTexto : "",
    abonado: abonadoLlave,
    cuentas
  };
};

// Altas de administración: tipo, valores pegados (uno por línea o separados por coma,
// punto y coma o espacio) y una nota que se repite en todos.
export const normalizarEnvioSolares = (payload = {}) => {
  const tipo = clean(payload.tipo).toUpperCase();
  if (!TIPOS_SOLAR.includes(tipo)) throw fail("Elige si agregas claves catastrales o números de abonado.");
  const crudos = Array.isArray(payload.valores) ? payload.valores : String(payload.valores ?? payload.valor ?? "").split(/[\n,;\t ]+/);
  const nota = clean(payload.nota).replace(/\s+/g, " ");
  if (nota.length > MAX_NOTA) throw fail(`La nota admite hasta ${MAX_NOTA} caracteres.`);
  const vistos = new Set();
  const items = [];
  const invalidos = [];
  crudos.map((valor) => clean(valor).replace(/\s+/g, "")).filter(Boolean).forEach((valor) => {
    const llave = llaveSolar(tipo, valor);
    const valido = tipo === "CLAVE" ? llave.length >= 6 && /[1-9]/.test(llave) : llave.length > 0 && llave.length <= 30;
    if (!valido) { invalidos.push(valor); return; }
    if (vistos.has(llave)) return;
    vistos.add(llave);
    items.push({ tipo, valor, llave, nota: nota || null });
  });
  if (!items.length) {
    throw fail(invalidos.length
      ? `No se reconoció ${tipo === "CLAVE" ? "ninguna clave catastral" : "ningún número de abonado"}: ${invalidos.slice(0, 3).join(", ")}${invalidos.length > 3 ? "…" : ""}.`
      : `Escribe al menos ${tipo === "CLAVE" ? "una clave catastral" : "un número de abonado"}.`);
  }
  if (items.length > MAX_SOLARES_POR_ENVIO) throw fail(`Se pueden agregar hasta ${MAX_SOLARES_POR_ENVIO} por vez.`);
  return { tipo, items, invalidos };
};

const servicio = (valor) => (clean(valor).toUpperCase() === "S" ? 1 : 0);
const cuentaVisible = (registro, conSaldo) => ({
  abonado: clean(registro.abonado),
  clave_catastral: clean(registro.clave_catastral),
  nombre: clean(registro.inquilino || registro.nombre),
  barrio: clean(registro.barrio_colonia),
  servicios: {
    agua: servicio(registro.agua),
    alcantarillado: servicio(registro.alcantarillado),
    recoleccion: servicio(registro.recoleccion),
    barrido: servicio(registro.barrido)
  },
  ...(conSaldo ? {
    capital: redondear(registro.valor),
    mora: redondear(registro.intereses),
    total: redondear(registro.total ?? Number(registro.valor || 0) + Number(registro.intereses || 0))
  } : {})
});

const fecha = (valor) => {
  if (!valor) return "";
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? "" : valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10);
};

// Junta todo por lote. `manuales`: filas de solares_baldios. `documentos`: facturas no
// entregadas (con `fecha` del lote y `tecnico`), tanto las que lo detectan como el resto
// del historial de esas cuentas. `campo`: puntos del banco con lote_baldio.
export const armarSolares = ({ manuales = [], documentos = [], campo = [], indice, conSaldo = false } = {}) => {
  const descartadas = new Map();
  const solares = new Map();
  const entrada = (identidad) => {
    if (!identidad.llave || descartadas.has(identidad.llave)) return null;
    if (!solares.has(identidad.llave)) {
      solares.set(identidad.llave, { ...identidad, manual: null, entregas: [], campo: [], detectado_por: new Set() });
    }
    const actual = solares.get(identidad.llave);
    if (!actual.clave && identidad.clave) actual.clave = identidad.clave;
    if (!actual.abonado && identidad.abonado) actual.abonado = identidad.abonado;
    if (!actual.cuentas.length && identidad.cuentas.length) actual.cuentas = identidad.cuentas;
    return actual;
  };

  for (const fila of manuales) {
    const identidad = identidadSolar(fila.tipo === "CLAVE" ? { clave: fila.valor } : { abonado: fila.valor }, indice);
    if (fila.estado === "DESCARTADO") descartadas.set(identidad.llave, fila);
  }
  for (const fila of manuales.filter((item) => item.estado !== "DESCARTADO")) {
    const solar = entrada(identidadSolar(fila.tipo === "CLAVE" ? { clave: fila.valor } : { abonado: fila.valor }, indice));
    if (!solar) continue;
    solar.manual = { id: Number(fila.id), tipo: fila.tipo, valor: fila.valor, nota: fila.nota || "", quien: fila.created_by_nombre || "", fecha: fecha(fila.created_at) };
    solar.detectado_por.add("manual");
  }
  const vistos = new Set();
  for (const punto of campo) {
    const solar = entrada(identidadSolar({ clave: punto.clave_catastral, abonado: punto.aguas_abonado }, indice));
    if (!solar) continue;
    solar.campo.push({
      id: Number(punto.id),
      fecha: fecha(punto.created_at),
      comentario: clean(punto.comentario_campo),
      barrio: clean(punto.barrio_colonia),
      latitude: punto.latitude == null ? null : Number(punto.latitude),
      longitude: punto.longitude == null ? null : Number(punto.longitude),
      estado: clean(punto.estado),
      origen: clean(punto.origen)
    });
    solar.detectado_por.add("campo");
  }
  // Primero lo que lo detecta (abre la entrada); luego el resto del historial de las
  // cuentas que ya están en la lista.
  const detecta = (documento) => documento.motivo === MOTIVO_SOLAR || esTextoSolar(documento.observacion);
  const ordenados = [...documentos].sort((a, b) => Number(detecta(b)) - Number(detecta(a)));
  for (const documento of ordenados) {
    if (vistos.has(documento.id)) continue;
    const identidad = identidadSolar({ clave: documento.clave_catastral, abonado: documento.numero_abonado }, indice);
    const lo = detecta(documento);
    const solar = lo ? entrada(identidad) : solares.get(identidad.llave) || null;
    if (!solar) continue;
    vistos.add(documento.id);
    solar.entregas.push({
      id: Number(documento.id),
      lote_id: documento.lote_id == null ? null : Number(documento.lote_id),
      fecha: fecha(documento.fecha),
      tecnico: clean(documento.tecnico),
      tipo_documento: clean(documento.tipo_documento),
      motivo: clean(documento.motivo),
      observacion: clean(documento.observacion),
      estado: clean(documento.estado),
      detecta: lo ? (documento.motivo === MOTIVO_SOLAR ? "motivo" : "texto") : ""
    });
    if (lo) solar.detectado_por.add(documento.motivo === MOTIVO_SOLAR ? "motivo" : "texto");
  }

  return [...solares.values()].map((solar) => {
    const cuentas = solar.cuentas.map((registro) => cuentaVisible(registro, conSaldo));
    const entregas = solar.entregas.sort((a, b) => b.fecha.localeCompare(a.fecha) || b.id - a.id);
    const deteccion = [...solar.detectado_por];
    const saldo = conSaldo ? cuentas.reduce((suma, cuenta) => ({
      capital: redondear(suma.capital + cuenta.capital),
      mora: redondear(suma.mora + cuenta.mora),
      total: redondear(suma.total + cuenta.total)
    }), { capital: 0, mora: 0, total: 0 }) : null;
    const servicios = { agua: 0, alcantarillado: 0, recoleccion: 0, barrido: 0 };
    cuentas.forEach((cuenta) => Object.keys(servicios).forEach((clave) => { servicios[clave] = Math.max(servicios[clave], cuenta.servicios[clave]); }));
    const tecnicos = [...new Set(entregas.filter((item) => item.detecta).map((item) => item.tecnico).filter(Boolean))];
    const primera = cuentas[0];
    return {
      llave: solar.llave,
      clave: solar.clave || primera?.clave_catastral || "",
      abonado: solar.abonado || primera?.abonado || "",
      nombre: primera?.nombre || "",
      barrio: primera?.barrio || solar.campo[0]?.barrio || "",
      barrio_codigo: (solar.clave || primera?.clave_catastral || "").includes("-") ? (solar.clave || primera.clave_catastral).split("-")[0].replace(/\D/g, "") : "",
      cuentas,
      ...(saldo ? { saldo } : {}),
      servicios,
      // Confirmado: lo dijo administración, el técnico eligió el motivo o se marcó en
      // campo. Solo por el texto de una observación queda "por revisar".
      certeza: deteccion.some((origen) => ["manual", "motivo", "campo"].includes(origen)) ? "confirmado" : "por_revisar",
      detectado_por: deteccion,
      manual: solar.manual,
      entregas,
      campo: solar.campo,
      veces_sin_entregar: entregas.filter((item) => item.detecta).length,
      ultima_vez: [entregas[0]?.fecha, ...solar.campo.map((punto) => punto.fecha), solar.manual?.fecha].filter(Boolean).sort().pop() || "",
      tecnicos
    };
  });
};

// Inspección de cada solar, por las cifras de la clave: la abierta más reciente o, si no
// hay, la última cerrada con lo que encontró el técnico. `filas`: inspecciones con `tecnico`.
export const inspeccionesPorClave = (filas = []) => {
  const grupos = new Map();
  for (const fila of filas) {
    const llave = llaveSolar("CLAVE", fila.clave_catastral);
    if (!llave) continue;
    if (!grupos.has(llave)) grupos.set(llave, []);
    grupos.get(llave).push(fila);
  }
  return new Map([...grupos].map(([llave, lista]) => {
    const abierta = (fila) => fila.estado !== "FINALIZADA";
    const cuando = (fila) => fecha(fila.fecha_finalizacion || fila.fecha_asignacion);
    const [primera] = [...lista].sort((a, b) => Number(abierta(b)) - Number(abierta(a)) || cuando(b).localeCompare(cuando(a)) || Number(b.id) - Number(a.id));
    return [llave, {
      id: Number(primera.id),
      numero: clean(primera.numero_inspeccion),
      estado: clean(primera.estado),
      abierta: abierta(primera),
      fecha: cuando(primera),
      tecnico: clean(primera.tecnico),
      hallazgo: clean(primera.informacion_encontrada).slice(0, 240),
      total: lista.length
    }];
  }));
};
