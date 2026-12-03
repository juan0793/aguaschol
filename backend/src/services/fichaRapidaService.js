// Ficha rápida (2026-12-03): administración recibe en papel una lista de claves o
// abonados (20, 30 a la vez) y necesita las fichas y los avisos sin abrir el
// formulario de cada una. Se pega la lista, el servidor verifica cada renglón
// contra los padrones (la misma regla del banco: clandestino es lo que no está en
// Aguas) y, con la confirmación, crea las fichas que faltan en un solo paso. Las
// fichas que ya existían se devuelven también, para sumarlas al lote de avisos.

import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { createAuditLog } from "./auditService.js";
import { getAlcaldiaRecords, getMasterRecords } from "./claveLookupService.js";
import { buildPadronIndex, dictaminarCandidato } from "./bancoClandestinosService.js";
import { createInmueble, getByClave, getById } from "./inmuebleService.js";
import { claveCanonica, loteDeClave } from "../utils/claveCanonica.js";
import { assertOperationalWrite } from "../utils/permissions.js";

export const FICHA_RAPIDA_MAX = 100;
export const ETAPAS_FICHA_RAPIDA = ["pending", "confirmed"];

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const clean = (value) => String(value ?? "").trim();
const sinCeros = (valor) => clean(valor).replace(/\s+/g, "").replace(/^0+(?=.)/, "");

// Una clave lleva separadores ("25-11-08-03", "25.11.08.03"); también vale escrita
// con espacios si el renglón no trae nada más ("25 11 08 03"). Un número suelto es
// el abonado. Lo demás del renglón queda como nota ("casa verde, portón negro").
const CLAVE_CON_SEPARADOR = /\b\d{1,3}(?:\s*[-./]\s*\d{1,3}){2,3}\b/;
const SOLO_BLOQUES = /^\d{1,3}(?:\s+\d{1,3}){2,3}$/;

export const leerRenglon = (texto = "") => {
  const original = clean(texto).replace(/\s+/g, " ");
  let resto = original;
  let clave = "";
  const conSeparador = resto.match(CLAVE_CON_SEPARADOR);
  if (conSeparador) {
    clave = claveCanonica(conSeparador[0]);
    if (clave) resto = resto.replace(conSeparador[0], " ");
  } else if (SOLO_BLOQUES.test(resto)) {
    clave = claveCanonica(resto);
    if (clave) resto = "";
  }
  let abonado = "";
  const numero = resto.match(/(?:^|[\s,;:#])(?:ab(?:onado)?\.?\s*)?(\d{1,10})(?=$|[\s,;:])/i);
  if (numero) {
    abonado = sinCeros(numero[1]);
    resto = resto.replace(numero[0], " ");
  }
  const nota = resto.replace(/^[\s,;:\-–—|]+|[\s,;:\-–—|]+$/g, "").replace(/\s+/g, " ").slice(0, 200);
  return { texto: original, clave, abonado, nota };
};

// Renglones con algo escrito; cada uno conserva su número para que la pantalla diga
// "renglón 7" igual que en el papel.
export const leerLista = (texto = "") => {
  const renglones = String(texto ?? "").split(/\r?\n/)
    .map((linea, index) => ({ linea: index + 1, ...leerRenglon(linea) }))
    .filter((item) => item.texto);
  if (!renglones.length) throw fail("Pega o escribe al menos una clave catastral o un número de abonado.");
  if (renglones.length > FICHA_RAPIDA_MAX) throw fail(`La ficha rápida admite hasta ${FICHA_RAPIDA_MAX} renglones por vez.`);
  return renglones;
};

const indiceAbonados = (aguasRows = []) => {
  const mapa = new Map();
  for (const row of aguasRows) {
    const llave = sinCeros(row?.abonado);
    if (llave && !mapa.has(llave)) mapa.set(llave, row);
  }
  return mapa;
};

// Qué pasa con cada renglón. Estados:
//   nueva       se puede crear la ficha (incluida por defecto salvo que esté en Aguas)
//   existente   ya hay una ficha activa con esa clave (va al lote de avisos)
//   repetida    la misma clave ya salió en un renglón anterior
//   sin_clave   no se reconoció una clave o el abonado no está en el padrón
const fechaIso = (valor) => {
  if (!valor) return null;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(fecha.getTime()) ? null : fecha.toISOString();
};
const fechaDia = (valor) => {
  if (!valor) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor.toISOString().slice(0, 10);
  return String(valor).slice(0, 10) || null;
};

// Lo que administración necesita ver de una ficha que ya existe (doble clic en la
// revisión): en qué etapa va y si la ficha y el aviso ya se imprimieron, con fecha.
export const resumenFicha = (ficha = {}) => ({
  id: Number(ficha.id),
  etapa: ficha.estado_operativo || "pending",
  creada: fechaIso(ficha.created_at),
  actualizada: fechaIso(ficha.updated_at),
  ficha_impresa: fechaIso(ficha.printed_at),
  aviso_impreso: fechaIso(ficha.aviso_impreso_at),
  fecha_aviso: fechaDia(ficha.fecha_aviso),
  fecha_limite_aviso: fechaDia(ficha.fecha_limite_aviso),
  barrio: String(ficha.barrio_colonia || "").trim(),
  nombre: String(ficha.nombre_catastral || ficha.inquilino || "").trim(),
  comentarios: String(ficha.comentarios || "").trim().slice(0, 240)
});

export const resolverLista = (renglones = [], { index, abonados, fichaDe = () => null } = {}) => {
  const vistas = new Map();
  return renglones.map((renglon) => {
    let clave = renglon.clave;
    let porAbonado = null;
    if (renglon.abonado) porAbonado = abonados.get(renglon.abonado) || null;
    if (!clave && porAbonado) clave = claveCanonica(porAbonado.clave_catastral);
    const base = { ...renglon, clave, origen: renglon.clave ? "clave" : renglon.abonado ? "abonado" : "" };
    if (!clave) {
      return {
        ...base,
        estado: "sin_clave",
        incluir: false,
        motivo: renglon.abonado
          ? porAbonado ? `El abonado ${renglon.abonado} está en el padrón sin clave catastral.` : `El abonado ${renglon.abonado} no aparece en el padrón de Aguas; escribe la clave.`
          : "No se reconoció una clave (3 o 4 bloques, ej. 25-11-08) ni un número de abonado."
      };
    }
    if (vistas.has(clave)) return { ...base, estado: "repetida", incluir: false, motivo: `Repite el renglón ${vistas.get(clave)}.` };
    vistas.set(clave, renglon.linea);

    const dictamen = dictaminarCandidato({ clave_catastral: clave, abonado_campo: renglon.clave ? renglon.abonado : "" }, index);
    const aguas = index.aguasExacta.get(clave) || (porAbonado && claveCanonica(porAbonado.clave_catastral) === clave ? porAbonado : null);
    const alcaldia = index.alcaldiaExacta.get(clave) || index.alcaldiaLote.get(loteDeClave(clave)) || null;
    const datos = {
      ...base,
      abonado: clean(aguas?.abonado) || renglon.abonado,
      nombre: clean(alcaldia?.nombre) || clean(aguas?.nombre) || clean(aguas?.inquilino),
      inquilino: clean(aguas?.inquilino),
      barrio: clean(aguas?.barrio_colonia) || clean(alcaldia?.caserio),
      dictamen: dictamen.dictamen,
      motivo: dictamen.motivo_dictamen,
      en_aguas: Boolean(aguas),
      en_alcaldia: Boolean(alcaldia)
    };
    const ficha = fichaDe(clave);
    if (ficha) {
      const avisoImpreso = fechaIso(ficha.aviso_impreso_at);
      return {
        ...datos,
        estado: "existente",
        incluir: true,
        ficha_id: ficha.id,
        ficha_etapa: ficha.estado_operativo || "pending",
        ficha: resumenFicha(ficha),
        motivo: avisoImpreso
          ? `Ya tiene ficha (#${ficha.id}); su aviso ya se imprimió. Si la dejas marcada, se imprime otra vez.`
          : `Ya tiene ficha (#${ficha.id}); se suma al lote de avisos.`
      };
    }
    // Lo escrito por abonado ya se sabe que tiene cuenta: quien lo anotó en papel lo
    // quiere en ficha (p. ej. tiene agua y no alcantarillado). Una clave registrada en
    // Aguas, en cambio, sale desmarcada para revisarla.
    const incluir = dictamen.dictamen !== "registrado" || base.origen === "abonado";
    return { ...datos, estado: "nueva", incluir };
  });
};

export const resumirLista = (filas = []) => filas.reduce((acc, fila) => {
  acc[fila.estado] = (acc[fila.estado] || 0) + 1;
  if (fila.estado === "nueva" && fila.dictamen) acc.dictamenes[fila.dictamen] = (acc.dictamenes[fila.dictamen] || 0) + 1;
  return acc;
}, { total: filas.length, nueva: 0, existente: 0, repetida: 0, sin_clave: 0, dictamenes: {} });

const fichaPayload = (fila, { responsable, notaGeneral }, aguas, alcaldia) => {
  const comentarios = [
    "Ficha rápida: lista recibida en papel.",
    fila.nota && `Anotado en la lista: ${fila.nota}`,
    notaGeneral && `Nota del lote: ${notaGeneral}`,
    fila.motivo && `Dictamen de padrones: ${fila.motivo}`
  ].filter(Boolean).join("\n");
  const servicio = (valor) => (clean(valor).toUpperCase() === "S" ? "Si" : "No");
  return {
    clave_catastral: fila.clave,
    abonado: fila.abonado,
    nombre_catastral: fila.nombre,
    inquilino: fila.inquilino,
    barrio_colonia: clean(aguas?.barrio_colonia),
    identidad: clean(alcaldia?.identificador),
    estado_padron: aguas ? "varios_padrones" : "clandestino",
    clave_alcaldia: clean(alcaldia?.clave_catastral),
    nombre_alcaldia: clean(alcaldia?.nombre),
    barrio_alcaldia: clean(alcaldia?.caserio || alcaldia?.direccion),
    conexion_agua: aguas ? servicio(aguas.agua) : "",
    conexion_alcantarillado: aguas ? servicio(aguas.alcantarillado) : "",
    recoleccion_desechos: aguas ? servicio(aguas.recoleccion) : "",
    comentarios,
    levantamiento_datos: responsable
  };
};

const pasarAConfirmada = async (ficha, user) => {
  if (env.useMemoryDb) {
    ficha.estado_operativo = "confirmed";
    return ficha;
  }
  const pool = getPool();
  await pool.query("UPDATE inmuebles_clandestinos SET estado_operativo = 'confirmed' WHERE id = ? AND archived_at IS NULL", [ficha.id]);
  await pool.query(
    "INSERT INTO historial_estados (entidad_tipo, entidad_id, estado_anterior, estado_nuevo, motivo, usuario_id) VALUES ('ficha', ?, 'pending', 'confirmed', ?, ?)",
    [ficha.id, "Ficha rápida: confirmada en la lista en papel", user?.id || null]
  );
  return { ...ficha, estado_operativo: "confirmed" };
};

// Una sola llamada para revisar (crear = false) y para crear (crear = true). Al
// crear, `claves` dice cuáles marcó administración en la revisión: el servidor
// vuelve a verificar y solo crea las que siguen siendo nuevas.
export const fichaRapida = async (payload = {}, user) => {
  if (user?.role !== "admin" || user?.preview) throw fail("La ficha rápida es solo para administración.", 403);
  const renglones = leerLista(payload.texto);
  const aguasRows = getMasterRecords();
  const index = buildPadronIndex(aguasRows, getAlcaldiaRecords());
  const abonados = indiceAbonados(aguasRows);
  const fichas = new Map();
  for (const renglon of renglones) {
    let clave = renglon.clave;
    if (!clave && renglon.abonado) clave = claveCanonica(abonados.get(renglon.abonado)?.clave_catastral);
    if (clave && !fichas.has(clave)) fichas.set(clave, await getByClave(clave));
  }
  const filas = resolverLista(renglones, { index, abonados, fichaDe: (clave) => fichas.get(clave) || null });
  if (!payload.crear) return { filas, resumen: resumirLista(filas) };

  assertOperationalWrite(user);
  const etapa = ETAPAS_FICHA_RAPIDA.includes(payload.etapa) ? payload.etapa : "pending";
  const elegidas = new Set((Array.isArray(payload.claves) ? payload.claves : []).map((clave) => claveCanonica(clave)).filter(Boolean));
  const responsable = clean(payload.responsable || user?.full_name || user?.username).slice(0, 180);
  const notaGeneral = clean(payload.nota).slice(0, 300);

  const creadas = [];
  const errores = [];
  for (const fila of filas.filter((item) => item.estado === "nueva" && elegidas.has(item.clave))) {
    try {
      const aguas = index.aguasExacta.get(fila.clave) || null;
      const alcaldia = index.alcaldiaExacta.get(fila.clave) || index.alcaldiaLote.get(loteDeClave(fila.clave)) || null;
      let ficha = await createInmueble(fichaPayload(fila, { responsable, notaGeneral }, aguas, alcaldia), { actorUserId: user?.id });
      if (etapa === "confirmed") ficha = await pasarAConfirmada(ficha, user);
      creadas.push(ficha);
    } catch (error) {
      errores.push({ linea: fila.linea, clave: fila.clave, motivo: error.message });
    }
  }
  const existentes = (await Promise.all(filas.filter((item) => item.estado === "existente" && elegidas.has(item.clave)).map((item) => getById(item.ficha_id, { includeArchived: false })))).filter(Boolean);
  if (creadas.length && !env.useMemoryDb) {
    await createAuditLog({
      actorUserId: user?.id,
      action: "inmueble.ficha_rapida",
      entityType: "inmueble",
      entityId: "",
      summary: `Ficha rápida: ${creadas.length} ${creadas.length === 1 ? "ficha creada" : "fichas creadas"}${etapa === "confirmed" ? " (aviso pendiente)" : ""}`,
      details: { ids: creadas.map((ficha) => ficha.id), claves: creadas.map((ficha) => ficha.clave_catastral), etapa, nota: notaGeneral }
    }).catch(() => {});
  }
  return { filas, resumen: resumirLista(filas), creadas, existentes, errores, etapa };
};
