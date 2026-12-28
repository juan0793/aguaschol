import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import { responderCampo } from "./campoQa";
import ConsultaCuentas from "../modules/lookup/ConsultaCuentas";
import ReclamosWorkspace from "../modules/reclamos/ReclamosWorkspace";

// Banco de pruebas de Reclamos de entrega. Datos de mentira con la forma real de
// /api/entregas/reclamos; ningún nombre ni clave es del padrón. Abre `qa-reclamos.html`:
//   (sin parámetro) oficina · ?rol=tecnico técnico de campo · ?rol=vista "Ver como técnico" (solo lectura)
//   · ?rol=supervisor perfil Reclamos en su marco (&previa=1 "Probar como otro rol", solo lectura)
//   · ?vacio=1 sin reclamos · ?reclamos=N cuántos abiertos.
const parametros = new URLSearchParams(window.location.search);
// ?rol=supervisor: el perfil Reclamos dentro de su marco (campana y menú).
const supervisor = parametros.get("rol") === "supervisor";
const rol = supervisor ? "" : parametros.get("rol") || "";

const ahora = Date.now();
const hace = (dias) => new Date(ahora - dias * 86400000).toISOString();
const tecnicos = ["Técnica Prueba Uno", "Técnico Prueba Dos", "Técnico Prueba Tres", "Técnica Prueba Cuatro", "Técnico Prueba Cinco", "Técnica Prueba Seis"];
// ?reclamos=N cambia cuántos hay (15 por defecto, uno de cada tres archivado aparte).
const cuantos = parametros.get("vacio") ? 0 : Number(parametros.get("reclamos")) || 15;
const ESPERAS = [18, 13, 6, 6, 4, 2, 9, 9, 8, 6, 5, 3, 2, 1, 0];
const REGISTRAN = ["Oficina de prueba", "Ana Prueba de Atención al Público", "Supervisor de prueba"];
const previa = parametros.get("previa") === "1";
const SOLUCIONES = [{ codigo: "ENTREGADA", etiqueta: "Se entregó la factura" }, { codigo: "DIRECCION", etiqueta: "Se corrigió la dirección" }, { codigo: "NO_PROCEDIA", etiqueta: "No procedía", pide_nota: true }];
const DETALLES = ["quiere que le llegue la factura (texto de prueba).", "LE ESTAN DEJANDO LA FACTURA DE OTRA CLAVE. DICE QUE LA SUYA TIENE PORTON VERDE Y QUE NADIE PASA DESDE HACE DOS MESES POR ESA CALLE.", "", "Dice que la factura llegó a otra casa de la misma calle (texto de prueba)."];
const crear = (i) => {
  const respondido = i % 15 >= 6;
  const cerrado = i >= cuantos;
  const dias = ESPERAS[i % 15];
  const sinTecnico = i === 0;
  return {
    id: 100 + i,
    estado: cerrado ? "CERRADO" : respondido ? "RESPONDIDO" : "SIN_RESPUESTA",
    abonado_nombre: i === 4 ? "INVERSIONES Y SERVICIOS MULTIPLES DE PRUEBA DEL SUR SOCIEDAD ANONIMA" : `ABONADO DE PRUEBA ${i + 1}`,
    clave_catastral: sinTecnico ? "" : `99-0${(i % 9) + 1}-001-0${(i % 9) + 1}`,
    numero_abonado: String(20000 + i),
    barrio_nombre: sinTecnico ? "" : ["Col. Ficticia", "Bo. de Prueba Norte", "Bo. Ejemplo Sur"][i % 3],
    motivo_etiqueta: ["Otro", "No le llegó", "Llegó a otra casa"][i % 3],
    cantidad: i % 5 === 2 ? 3 : 1,
    tipo_documento: "FACTURA",
    detalle: DETALLES[i % 4],
    responsable: sinTecnico ? null : { id: 10 + (i % 6), nombre: tecnicos[i % 6], con_usuario: i % 6 !== 4 },
    responsable_origen: sinTecnico ? "SIN_ASIGNAR" : i % 2 ? "LOTE" : "REPARTO",
    lote: i % 2 ? { id: 40 + i, fecha: hace(dias + 3).slice(0, 10), estado: "CERRADO" } : null,
    respuesta: respondido || cerrado ? "La entregué el lunes en la casa del abonado; la recibió la hija y firmó el recibido (texto de prueba)." : "",
    respondido_por_nombre: respondido || cerrado ? tecnicos[i % 6] : "",
    respondido_en: respondido || cerrado ? hace(Math.max(0, dias - 2)) : null,
    cerrado_por_nombre: cerrado ? "Oficina de prueba" : "",
    cerrado_en: cerrado ? hace((i - cuantos) % 4) : null,
    solucion: cerrado && i % 5 ? SOLUCIONES[i % 3] : null, nota_cierre: cerrado && i % 3 === 2 ? "La cuenta tenía otra dirección (texto de prueba)." : "", avisado: cerrado && i % 2 === 0,
    devuelto: i === 3 ? { nota: "Pregunta en la casa de al lado (texto de prueba).", respuesta: "No había nadie.", por: "Oficina de prueba", en: hace(1) } : null, veces: i % 4 === 1 ? 3 : 1,
    created_at: hace(dias),
    created_by_nombre: REGISTRAN[i % 3]
  };
};
let reclamos = Array.from({ length: cuantos ? cuantos + 7 : 0 }, (_, i) => crear(i));

// Mismo filtro, orden y páginas que el servidor.
const listar = (params) => {
  const estado = params.get("estado") || "ABIERTOS";
  const pagina = Number(params.get("pagina")) || 1;
  const q = (params.get("q") || "").toLowerCase();
  const de = params.get("responsable") || "";
  const registro = params.get("registro") || "";
  const fecha = params.get("fecha") || "";
  const dia = (en) => new Date(en).toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" });
  const entro = (r) => dia(r.created_at).startsWith(fecha);
  const abiertos = reclamos.filter((r) => r.estado !== "CERRADO").sort((a, b) => a.created_at.localeCompare(b.created_at));
  const hoy = dia(new Date());
  const filas = Number(params.get("filas")) || 30;
  const esperan = (r) => Math.round((Date.parse(hoy) - Date.parse(dia(r.created_at))) / 86400000);
  const tramo = (r) => (r.estado === "RESPONDIDO" ? 1 : esperan(r) > 3 ? 0 : esperan(r) ? 2 : 3);
  const entra = (r) => (params.get("segun") === "cierre" ? dia(r.cerrado_en) : dia(r.created_at)).startsWith(fecha);
  const lista = (estado === "CERRADO" ? reclamos.filter((r) => r.estado === "CERRADO").sort((a, b) => b.cerrado_en.localeCompare(a.cerrado_en)) : estado === "TODOS" ? [...reclamos].sort((a, b) => a.created_at.localeCompare(b.created_at)) : abiertos)
    .filter((r) => entra(r) && (estado === "ABIERTOS" || estado === "TODOS" || r.estado === estado) && (!de || String(r.responsable?.id ?? "sin") === de) && (!registro || r.created_by_nombre === registro) && (!q || q.split(/\s+/).every((palabra) => `${r.abonado_nombre} ${r.clave_catastral} ${r.numero_abonado} ${r.barrio_nombre}`.toLowerCase().includes(palabra))) && (!params.get("atrasados") || (r.estado === "SIN_RESPUESTA" && esperan(r) > 3)))
    .sort((a, b) => params.get("orden") === "RECIENTES" && estado !== "CERRADO" ? b.created_at.localeCompare(a.created_at) : estado === "TODOS" || estado === "CERRADO" ? 0 : tramo(a) - tramo(b));
  const enTramo = (n) => lista.filter((r) => tramo(r) === n).length;
  const contar = (filas, valor) => filas.filter((r) => r.estado === valor).length;
  const dias = {};
  lista.filter((r) => r.cerrado_en).forEach((r) => { const cierre = dia(r.cerrado_en); dias[cierre] = (dias[cierre] || 0) + 1; });
  const archivados = reclamos.filter((r) => r.estado === "CERRADO");
  return {
    items: lista.slice((pagina - 1) * filas, pagina * filas), abiertos, total: lista.length, pagina, por_pagina: filas,
    cerrados_hoy: archivados.filter((r) => dia(r.cerrado_en) === hoy), soluciones: SOLUCIONES,
    cifras: { atrasados: abiertos.filter((r) => tramo(r) === 0).length, hoy: reclamos.filter((r) => dia(r.created_at) === hoy).length, archivados_hoy: 0, archivados_mes: archivados.filter((r) => dia(r.cerrado_en).startsWith(hoy.slice(0, 7))).length, archivados: archivados.length, dias_promedio: archivados.length ? 4.3 : null },
    tramos: ["TODOS", "CERRADO"].includes(estado) || params.get("orden") === "RECIENTES" ? null : { atrasados: enTramo(0), por_archivar: enTramo(1), a_tiempo: enTramo(2), hoy: enTramo(3) }, estado, agrupar: "dia",
    periodos: estado === "CERRADO" ? Object.entries(dias).map(([periodo, total]) => ({ periodo, total })) : null,
    resumen: { sin_respuesta: contar(reclamos, "SIN_RESPUESTA"), respondido: contar(reclamos, "RESPONDIDO"), cerrado_ciclo: contar(reclamos, "CERRADO"), mas_antiguo_sin_respuesta: abiertos.find((r) => r.estado === "SIN_RESPUESTA")?.created_at || null },
    ciclo_desde: hace(16).slice(0, 10),
    por_tecnico: [...new Map(reclamos.map((r) => [r.responsable?.id ?? null, r.responsable?.nombre || "Sin técnico"]))].map(([id, nombre]) => {
      const suyos = reclamos.filter((r) => (r.responsable?.id ?? null) === id);
      return { id, nombre, sin_respuesta: contar(suyos, "SIN_RESPUESTA"), respondido: contar(suyos, "RESPONDIDO"), cerrado: contar(suyos, "CERRADO") };
    }).sort((a, b) => (a.id == null) - (b.id == null) || b.sin_respuesta - a.sin_respuesta),
    conteos: Object.fromEntries(["SIN_RESPUESTA", "RESPONDIDO", "CERRADO"].map((valor) => [valor, contar(reclamos.filter(entro), valor)])), primero: hace(75),
    por_registro: REGISTRAN.map((nombre) => ({ nombre, total: reclamos.filter((r) => r.created_by_nombre === nombre).length })).filter((fila) => fila.total),
    motivos: [{ codigo: "NO_LLEGO", etiqueta: "No le llegó" }, { codigo: "OTRA_CASA", etiqueta: "Llegó a otra casa" }, { codigo: "LA_DE_OTRO", etiqueta: "Le llega la de otro" }, { codigo: "TARDE", etiqueta: "Llegó tarde" }, { codigo: "OTRO", etiqueta: "Otro" }],
    permisos: { registrar: !previa, responder: !previa, cerrar: !previa, archivo: true }
  };
};

// window.__registro guarda las consultas; window.__fallar = true simula que se cayó la señal.
window.__registro = [];
const json = (cuerpo) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta = "", opciones = {}) => {
  window.__registro.push(`${opciones.method || "GET"} ${ruta}`);
  await new Promise((resolve) => window.setTimeout(resolve, 150));
  if (window.__fallar) throw new TypeError("Failed to fetch");
  if (rol) return responderCampo(ruta, opciones);
  if (ruta === "/profile/avisos") return json([{ id: 1, body: "Técnico Prueba Dos respondió el reclamo #106 (texto de prueba).", created_at: hace(0), read_at: null, sender_name: "Técnico Prueba Dos", reclamo_id: 106 }, { id: 2, body: "Nuevo reclamo de entrega para Técnica Prueba Uno (texto de prueba).", created_at: hace(1), read_at: null, sender_name: "Oficina de prueba", reclamo_id: 114 }]);
  if (ruta === "/profile/push") return json({ disponible: true, clave_publica: "" });
  const [camino, consulta] = String(ruta).split("?");
  const params = new URLSearchParams(consulta);
  if (camino.endsWith("/ubicaciones")) return json({ ubicaciones: Object.fromEntries(params.get("claves").split(",").map((clave, i) => [clave, { lat: 13.3 + i * 0.002, lng: -87.19 + i * 0.001 }])) });
  if (camino.endsWith("/sobrantes")) return json({ sobrantes: { 101: { id: 7, lote_id: 41, fecha: hace(9).slice(0, 10), motivo: "Casa cerrada" } } });
  if (camino.endsWith("/conteo")) return json({ entrega: 15, servicio: 66 });
  if (camino.endsWith("/personal")) return json(tecnicos.map((nombre, i) => ({ id: 10 + i, nombre_completo: nombre, activo: true })));
  if (camino.endsWith("/buscar")) return json({ campo: "clave", consulta: params.get("q"), ciclo_desde: hace(16).slice(0, 10), total: 1, coincidencias: [{ clave_catastral: "99-08-001-08", numero_abonado: "20099", abonado_nombre: "ABONADO DE PRUEBA NUEVO", barrio_codigo: "99", entrega: { origen: "LOTE", barrio_nombre: "Col. Ficticia", responsable: { id: 11, nombre: tecnicos[1] }, reparto: { id: 11, nombre: tecnicos[1] }, lote: { id: 44, fecha: hace(5).slice(0, 10), estado: "CERRADO" } }, reclamos_abiertos: [], sobrante: null }] });
  if (camino.endsWith("/recordar")) return json({ recordados: 1, tecnicos: [tecnicos[1]], sin_usuario: [] });
  const [, id, accion] = camino.match(/\/reclamos\/(\d+)(?:\/(\w+))?$/) || [];
  const item = reclamos.find((r) => r.id === Number(id));
  if (accion === "historial") return json({ eventos: [
    { tipo: "registrado", en: item.created_at, quien: item.created_by_nombre, texto: "registró el reclamo.", extra: false },
    ...(item.devuelto ? [{ tipo: "devuelto", en: item.devuelto.en, quien: item.devuelto.por, texto: `lo devolvió al técnico: ${item.devuelto.nota}`, extra: true }] : [])
  ] });
  if (item && opciones.method === "DELETE") { reclamos = reclamos.filter((r) => r !== item); return json({ eliminado: item.id }); }
  if (item && opciones.method === "POST") {
    const en = new Date().toISOString();
    if (accion === "respuesta") Object.assign(item, { estado: "RESPONDIDO", respuesta: JSON.parse(opciones.body).respuesta, respondido_por_nombre: session.user.full_name, respondido_en: en });
    const datos = JSON.parse(opciones.body || "{}");
    if (accion === "cerrar") Object.assign(item, { estado: "CERRADO", cerrado_por_nombre: session.user.full_name, cerrado_en: en, solucion: SOLUCIONES.find((s) => s.codigo === datos.solucion), nota_cierre: datos.nota || "", avisado: Boolean(datos.avisado) });
    if (accion === "asignar") Object.assign(item, { responsable: datos.responsable_id ? { id: datos.responsable_id, nombre: tecnicos[datos.responsable_id - 10], con_usuario: true } : null, responsable_origen: "OFICINA" });
    if (accion === "devolver") Object.assign(item, { devuelto: { nota: datos.nota, respuesta: item.respuesta, por: session.user.full_name, en }, estado: "SIN_RESPUESTA", respuesta: "", respondido_en: null });
    if (accion === "avisado") item.avisado = true;
    if (accion === "reabrir") Object.assign(item, { estado: item.respuesta ? "RESPONDIDO" : "SIN_RESPUESTA", cerrado_en: null });
    return json({ ...item });
  }
  if (opciones.method === "POST") {
    const cuerpo = JSON.parse(opciones.body);
    const nuevo = { ...crear(1), ...cuerpo, id: 900, estado: "SIN_RESPUESTA", abonado_nombre: "ABONADO DE PRUEBA NUEVO", motivo_etiqueta: "No le llegó", devuelto: null, veces: 1, responsable: { id: 11, nombre: tecnicos[1] }, created_at: new Date().toISOString() };
    reclamos.push(nuevo);
    return json(nuevo);
  }
  return json(listar(params));
};
const session = { user: rol
  ? { id: 2, role: "operator", full_name: "Técnico Prueba Dos", preview: rol === "vista" }
  : supervisor ? { id: 3, role: "reclamos", full_name: "Supervisor de prueba", preview: previa ? { read_only: true } : undefined } : { id: 1, role: "admin", full_name: "Administración de prueba" } };
ReactDOM.createRoot(document.getElementById("root")).render(supervisor ? <ConsultaCuentas user={session.user} session={session} apiFetch={apiFetch} showAlert={(texto) => window.__registro.push(texto)} onPassword={() => {}} onLogout={() => {}} /> : <main className="reclamos-layout" style={{ padding: "0 16px" }}><ReclamosWorkspace apiFetch={apiFetch} session={session} showAlert={() => {}} /></main>);
