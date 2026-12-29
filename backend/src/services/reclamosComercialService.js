// Reclamos de Comercialización: una sola ventanilla para los de entrega (la factura no llegó,
// llegó la de otro…) y los de servicio (sin agua, basura…). Busca al abonado con todo lo que ya
// reclamó, registra y deja ver en qué quedó cada uno. Responder, archivar y resolver siguen
// siendo de la oficina de Reclamos. Las reglas y los avisos son los mismos de esas pantallas.
import { getPool } from "../config/db.js";
import { getMasterRecords } from "./claveLookupService.js";
import { etiquetaMotivo } from "./entregasReclamosRules.js";
import { buscarEntrega, conMovimientos, crearReclamo } from "./entregasReclamosService.js";
import { fail, toEntero } from "./entregasRules.js";
import { buscarPorNombre, etiquetaTipo } from "./serviciosReclamosRules.js";
import { crearServicio } from "./serviciosReclamosService.js";

const clean = (value) => String(value ?? "").trim();
const iso = (fecha) => (fecha ? new Date(fecha).toISOString() : null);
const POR_PAGINA = 12;
const POR_CUENTA = 5;
const MAX_PREVIOS = 80;

const assertVer = (user) => {
  if (!["admin", "comercializacion"].includes(user?.role)) throw fail("Tu perfil no usa los reclamos de Comercialización.", 403);
};

// Las dos tablas con las mismas columnas. Cada mitad trae solo lo que puede entrar en la
// página: así usa el índice y no junta todo para mostrar doce.
const ENTREGA = `SELECT 'entrega' AS clase, reclamo.id, reclamo.numero_abonado, reclamo.clave_catastral, reclamo.abonado_nombre, reclamo.barrio_nombre,
    reclamo.motivo AS que, reclamo.tipo_documento, reclamo.cantidad, reclamo.detalle, '' AS telefono, reclamo.estado, reclamo.respuesta,
    reclamo.respondido_por_nombre AS atendio, reclamo.respondido_en AS atendido_en, reclamo.cerrado_en, personal_campo.nombre_completo AS tecnico,
    reclamo.created_by_nombre, reclamo.created_at
  FROM entrega_reclamos AS reclamo LEFT JOIN personal_campo ON personal_campo.id = reclamo.responsable_id`;
const SERVICIO = `SELECT 'servicio' AS clase, reclamo.id, reclamo.numero_abonado, reclamo.clave_catastral, reclamo.abonado_nombre, reclamo.barrio_nombre,
    reclamo.tipo AS que, '' AS tipo_documento, reclamo.llamadas AS cantidad, reclamo.detalle, reclamo.telefono, reclamo.estado, reclamo.nota AS respuesta,
    reclamo.resuelto_por_nombre AS atendio, reclamo.atendido_en, reclamo.resuelto_en AS cerrado_en, NULL AS tecnico,
    reclamo.created_by_nombre, reclamo.created_at
  FROM servicio_reclamos AS reclamo`;
const CERRADO = { entrega: "reclamo.estado = 'CERRADO'", servicio: "reclamo.estado = 'RESUELTO'" };
const ABIERTO = { entrega: "reclamo.estado <> 'CERRADO'", servicio: "reclamo.estado <> 'RESUELTO'" };

const leer = async ({ entrega = null, servicio = null, params = [], limite, salto = 0 }) => {
  const mitad = (sql, donde) => `(${sql} ${donde ? `WHERE ${donde}` : ""} ORDER BY reclamo.created_at DESC, reclamo.id DESC LIMIT ${limite + salto})`;
  const mitades = [entrega == null ? null : mitad(ENTREGA, entrega), servicio == null ? null : mitad(SERVICIO, servicio)].filter(Boolean);
  const [filas] = await getPool().query(`${mitades.join(" UNION ALL ")} ORDER BY created_at DESC, id DESC LIMIT ${limite} OFFSET ${salto}`, params);
  const lista = filas.map((fila) => ({
    clase: fila.clase, id: toEntero(fila.id),
    numero_abonado: fila.numero_abonado, clave_catastral: fila.clave_catastral, abonado_nombre: fila.abonado_nombre, barrio_nombre: fila.barrio_nombre,
    que: fila.que, que_etiqueta: fila.clase === "entrega" ? etiquetaMotivo(fila.que) : etiquetaTipo(fila.que),
    tipo_documento: fila.tipo_documento, cantidad: toEntero(fila.cantidad) || 1,
    detalle: fila.detalle || "", telefono: fila.telefono, estado: fila.estado, respuesta: fila.respuesta || "",
    atendio: fila.atendio, atendido_en: iso(fila.atendido_en), cerrado_en: iso(fila.cerrado_en), tecnico: fila.tecnico || "",
    created_by_nombre: fila.created_by_nombre, created_at: iso(fila.created_at)
  }));
  // Cómo se archivó un reclamo de entrega solo está en su historial.
  const historial = new Map((await conMovimientos(lista.filter((item) => item.clase === "entrega" && item.estado === "CERRADO")))
    .map((item) => [item.id, { solucion: item.solucion?.etiqueta || "", nota_cierre: item.nota_cierre, avisado: item.avisado }]));
  return lista.map((item) => (item.clase === "entrega" ? { ...item, ...historial.get(item.id) } : item));
};

export const listComercial = async (query = {}, user) => {
  assertVer(user);
  const pagina = Math.max(toEntero(query.pagina), 1);
  const estado = ["CERRADOS", "TODOS"].includes(clean(query.estado)) ? clean(query.estado) : "ABIERTOS";
  const reclamo = toEntero(query.reclamo);
  // Un aviso de la campana abre ese reclamo de entrega.
  if (reclamo > 0) return { items: await leer({ entrega: "reclamo.id = ?", params: [reclamo], limite: 1 }) };
  const filtro = { ABIERTOS: ABIERTO, CERRADOS: CERRADO, TODOS: { entrega: "", servicio: "" } }[estado];
  const [items, [[cuenta]]] = await Promise.all([
    leer({ ...filtro, limite: POR_PAGINA, salto: (pagina - 1) * POR_PAGINA }),
    getPool().query(
      `SELECT (SELECT COUNT(*) FROM entrega_reclamos AS reclamo WHERE ${ABIERTO.entrega}) + (SELECT COUNT(*) FROM servicio_reclamos AS reclamo WHERE ${ABIERTO.servicio}) AS abiertos,
         (SELECT COUNT(*) FROM entrega_reclamos) + (SELECT COUNT(*) FROM servicio_reclamos) AS todos`
    )
  ]);
  const abiertos = toEntero(cuenta.abiertos);
  const todos = toEntero(cuenta.todos);
  const conteos = { ABIERTOS: abiertos, CERRADOS: todos - abiertos, TODOS: todos };
  return { items, estado, pagina, por_pagina: POR_PAGINA, total: conteos[estado], conteos };
};

export const buscarComercial = async (q, user) => {
  assertVer(user);
  const hallado = await buscarEntrega({ q: clean(q).slice(0, 80) }, user);
  const abonados = hallado.coincidencias.map((item) => item.numero_abonado).filter(Boolean);
  const claves = hallado.coincidencias.map((item) => item.clave_catastral).filter(Boolean);
  const donde = [abonados.length && "reclamo.numero_abonado IN (?)", claves.length && "reclamo.clave_catastral IN (?)"].filter(Boolean).join(" OR ");
  const valores = [abonados, claves].filter((lista) => lista.length);
  const previos = donde ? await leer({ entrega: donde, servicio: donde, params: [...valores, ...valores], limite: MAX_PREVIOS }) : [];
  // Una clave puede tener varias cuentas: manda el abonado y, si el reclamo no lo trae, la clave.
  const esDe = (item) => (reclamo) => (item.numero_abonado && reclamo.numero_abonado
    ? reclamo.numero_abonado === item.numero_abonado : reclamo.clave_catastral !== "" && reclamo.clave_catastral === item.clave_catastral);
  return {
    total: hallado.total,
    coincidencias: hallado.coincidencias.map(({ reclamos_abiertos: _, ...item }) => ({ ...item, reclamos: previos.filter(esDe(item)).slice(0, POR_CUENTA) }))
  };
};

export const prepararComercial = (user) => {
  assertVer(user);
  buscarPorNombre(getMasterRecords(), "preparar", 1); // aplana los nombres del padrón
};

// Los avisos a técnicos y supervisores, la auditoría y "ya lo había reclamado" salen de los
// servicios de siempre. Devuelve lo guardado como lo muestra la pantalla.
export const crearComercial = async (payload = {}, user) => {
  assertVer(user);
  const clase = clean(payload.clase);
  if (!["entrega", "servicio"].includes(clase)) throw fail("Elige si el reclamo es de factura o de servicio.");
  // Aquí el barrio y el técnico los decide el sistema, no la ventanilla.
  const { responsable_id: _, barrio_codigo: __, ...datos } = payload;
  const guardados = clase === "entrega" ? [await crearReclamo(datos, user)] : (await crearServicio(datos, user)).reclamos;
  const items = await leer({ [clase]: "reclamo.id IN (?)", params: [guardados.map((item) => item.id)], limite: guardados.length });
  const repetidos = new Set(guardados.filter((item) => item.repetido).map((item) => toEntero(item.id)));
  return { reclamos: items.map((item) => ({ ...item, repetido: repetidos.has(item.id) })) };
};
