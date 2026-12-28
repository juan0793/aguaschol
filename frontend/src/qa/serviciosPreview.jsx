import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import ConsultaCuentas from "../modules/lookup/ConsultaCuentas";
import ServiciosWorkspace from "../modules/servicios/ServiciosWorkspace";

// Banco de Reclamos de servicio con datos de mentira. `qa-servicios.html`:
//   (sin parámetro) administración · ?rol=supervisor perfil Reclamos en su marco (&previa=1 solo lectura)
//   · ?vacio=1 · ?barrios=N agrega barrios. window.__otraPersona() anota uno como si fuera otra computadora.
//   window.__registro guarda las consultas y avisos; window.__fallar = true simula falta de señal.
const parametros = new URLSearchParams(window.location.search);
const supervisor = parametros.get("rol") === "supervisor";
const previa = parametros.get("previa") === "1";
const TIPOS = [
  ["AGUA", "No llega el agua", "Sin agua"], ["ALCANTARILLADO", "Alcantarillado roto o tapado", "Alcantarillado"], ["BASURA", "No pasa la recolección de basura", "Basura"], ["FUGA", "Fuga o tubería rota", "Fugas"],
  ["CALIDAD", "Agua sucia o con poca presión", "Sucia o sin presión"], ["BARRIDO", "Barrido o calle dañada", "Barrido y calles"], ["OTRO", "Otro problema", "Otros"]
].map(([codigo, etiqueta, corto]) => ({ codigo, etiqueta, corto }));
const SOLUCIONES = [{ codigo: "VOLVIO", etiqueta: "Volvió el servicio" }, { codigo: "REPARADO", etiqueta: "Se reparó" }, { codigo: "NO_PROCEDIA", etiqueta: "No procedía", pide_nota: true }];
const BARRIOS = [["901", "Col. Ficticia"], ["902", "Bo. de Prueba Norte"], ["903", "Residencial Ejemplo de Nombre Muy Largo Segunda Etapa"], ["904", "Bo. Ejemplo Sur"], ["905", "Col. Muestra"], ["906", "Col. Inventada"],
  ...Array.from({ length: Number(parametros.get("barrios")) || 0 }, (_, i) => [String(907 + i), `Bo. Ficticio ${i + 1}`])];
const hace = (dias) => new Date(Date.now() - dias * 86400000).toISOString();
let serie = 1;
const crear = (barrio, tipo, dias, extra = {}) => {
  const id = serie++;
  return { id, tipo, tipo_etiqueta: TIPOS.find((item) => item.codigo === tipo).etiqueta, barrio_codigo: barrio, barrio_nombre: BARRIOS.find(([codigo]) => codigo === barrio)[1], numero_abonado: String(30000 + id), clave_catastral: `99-0${id % 9}-001-0${id % 7}`,
    abonado_nombre: `ABONADA DE PRUEBA ${id}`, telefono: id % 3 ? "" : "0000-0000", detalle: id % 4 === 1 ? "DESDE EL LUNES NO CAE NADA EN TODA LA CALLE (TEXTO DE PRUEBA)." : "", estado: "PENDIENTE", llamadas: id % 5 === 2 ? 3 : 1, ultima_llamada: hace(0), nota: "", atendido_en: null, resuelto_en: null,
    created_by_nombre: id % 2 ? "Encargada de prueba" : "Supervisor de prueba", created_at: hace(dias), ...extra };
};
const varios = (n, barrio, tipo, desde) => Array.from({ length: n }, (_, i) => crear(barrio, tipo, Math.max(0, desde - i)));
let reclamos = parametros.get("vacio") ? [] : [
  ...varios(34, "901", "AGUA", 12), ...varios(3, "901", "BASURA", 4), ...varios(6, "902", "BASURA", 6), ...varios(4, "902", "AGUA", 3), ...varios(1, "902", "ALCANTARILLADO", 21), ...varios(5, "903", "ALCANTARILLADO", 9), ...varios(2, "903", "FUGA", 2),
  ...varios(2, "904", "CALIDAD", 5), ...varios(1, "904", "BARRIDO", 1), crear("905", "OTRO", 0, { numero_abonado: "", clave_catastral: "", abonado_nombre: "" }), crear("906", "FUGA", 5, { estado: "EN_ATENCION", atendido_en: hace(2) }),
  ...BARRIOS.slice(6).flatMap(([codigo], i) => varios(1 + (i % 9), codigo, TIPOS[i % 6].codigo, i % 12)),
  ...Array.from({ length: 9 + 2 * (Number(parametros.get("barrios")) || 0) }, (_, i) => crear(BARRIOS[i % 4][0], TIPOS[i % 3].codigo, 20 + i, { estado: "RESUELTO", resuelto_en: hace(20 + i - (i % 5)), nota: i % 2 ? "Se cambió la bomba (texto de prueba)" : "" }))
];
// Personas con varios problemas de la misma llamada; de una, el agua ya volvió.
[["901", ["AGUA", "BASURA", "CALIDAD"], 6], ["902", ["ALCANTARILLADO", "FUGA"], 3], ["904", ["AGUA", "BARRIDO"], 2]].forEach(([barrio, tipos, dias], n) => {
  if (parametros.get("vacio")) return;
  const comun = { numero_abonado: String(39001 + n), clave_catastral: `99-09-00${n + 1}-01`, abonado_nombre: `VECINO CON VARIOS ${n + 1}`, telefono: "0000-0000", created_at: hace(dias) };
  tipos.forEach((tipo, i) => reclamos.push(crear(barrio, tipo, dias, { ...comun, ...(n === 2 && !i ? { estado: "RESUELTO", resuelto_en: hace(1), nota: "Volvió el servicio.", resuelto_por_nombre: "Encargada de prueba" } : {}) })));
});
const PADRON = Array.from({ length: 12 }, (_, i) => ({ clave_catastral: `99-01-010-${String(i + 1).padStart(2, "0")}`, numero_abonado: String(40001 + i), abonado_nombre: `MARIA DE PRUEBA ${i + 1}`, barrio_codigo: BARRIOS[i % 6][0], barrio_nombre: BARRIOS[i % 6][1] }));

const listar = (p) => {
  const fecha = p.get("fecha") || "", q = (p.get("q") || "").toLowerCase(), estado = p.get("estado") || "ABIERTOS";
  const comunes = reclamos.filter((r) => new Date(r.created_at).toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" }).startsWith(fecha) && `${r.abonado_nombre} ${r.clave_catastral} ${r.numero_abonado} ${r.barrio_nombre}`.toLowerCase().includes(q));
  const vieja = (r) => r.estado !== "RESUELTO" && r.created_at < hace(8);
  const tabla = comunes.filter((r) => estado === "ATRASADOS" ? vieja(r) : estado === "TODOS" || (r.estado === "RESUELTO") === (estado === "RESUELTO"));
  const lista = tabla.filter((r) => (!p.get("tipo") || r.tipo === p.get("tipo")) && (!p.get("barrio") || r.barrio_codigo === p.get("barrio"))).sort((a, b) => (estado === "RESUELTO" ? b.resuelto_en.localeCompare(a.resuelto_en) : a.created_at.localeCompare(b.created_at)));
  const pagina = Number(p.get("pagina")) || 1, filas = Number(p.get("filas")) || 30;
  const grupos = Object.values(Object.groupBy(tabla, (r) => `${r.barrio_codigo}|${r.tipo}`));
  const resueltos = comunes.filter((r) => r.estado === "RESUELTO");
  return {
    items: lista.slice((pagina - 1) * filas, pagina * filas), total: lista.length, pagina, por_pagina: filas, estado, version: String(cambios),
    por_barrio: grupos.map((g) => { const abiertos = g.filter((r) => r.estado !== "RESUELTO"); return { barrio_codigo: g[0].barrio_codigo, barrio_nombre: g[0].barrio_nombre, tipo: g[0].tipo, total: g.length, abiertos: abiertos.length, en_atencion: g.filter((r) => r.estado === "EN_ATENCION").length, mas_antiguo: abiertos.map((r) => r.created_at).sort()[0] || null, hasta_id: Math.max(...g.map((r) => r.id)) }; }),
    personas: new Set(tabla.map((r) => r.numero_abonado || r.id)).size, atrasados: comunes.filter(vieja).length, conteos: Object.fromEntries(["PENDIENTE", "EN_ATENCION", "RESUELTO"].map((valor) => [valor, comunes.filter((r) => r.estado === valor).length])),
    tiempos: TIPOS.map((tipo) => resueltos.filter((r) => r.tipo === tipo.codigo)).filter((g) => g.length).map((g) => ({ tipo: g[0].tipo, resueltos: g.length, dias: g.reduce((s, r) => s + (Date.parse(r.resuelto_en) - Date.parse(r.created_at)) / 86400000, 0) / g.length })),
    por_dia: reclamos.filter((r) => estado === "TODOS" || (r.estado === "RESUELTO") === (estado === "RESUELTO")).reduce((dias, r) => { const dia = new Date(r.created_at).toLocaleDateString("en-CA", { timeZone: "America/Tegucigalpa" }); return { ...dias, [dia]: (dias[dia] || 0) + 1 }; }, {}),
    primero: hace(75), tipos: TIPOS, soluciones: SOLUCIONES, permisos: { anotar: !previa }
  };
};

window.__registro = [];
let cambios = 0;
window.__otraPersona = () => { reclamos.push(crear("902", "FUGA", 0)); cambios += 1; };
const json = (cuerpo) => new Response(JSON.stringify(cuerpo), { headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta = "", opciones = {}) => {
  window.__registro.push(`${opciones.method || "GET"} ${ruta}${opciones.body ? ` ${opciones.body}` : ""}`);
  await new Promise((resolve) => window.setTimeout(resolve, 120));
  if (window.__fallar) throw new TypeError("Failed to fetch");
  if (ruta === "/profile/avisos") return json([{ id: 1, body: "10 reclamos llevan más de 7 días sin resolver en 3 barrios. El más antiguo: Alcantarillado roto o tapado, Bo. de Prueba Norte, 21 días.", created_at: hace(0), read_at: null, sender_name: null, servicio_alerta: 1 }]);
  if (!ruta.startsWith("/reclamos-servicio")) return json(ruta === "/profile/push" ? { disponible: false } : []);
  const [camino, consulta] = ruta.split("?");
  const p = new URLSearchParams(consulta || opciones.headers?.["X-Consulta"] || "");
  if (camino.endsWith("/version")) return json({ version: String(cambios) });
  if (opciones.method) cambios += 1;
  if (camino.endsWith("/barrios")) return json(BARRIOS.map(([codigo, nombre]) => ({ codigo, nombre })));
  if (camino.endsWith("/buscar")) {
    const q = p.get("q").toLowerCase();
    const hallados = PADRON.filter((r) => `${r.abonado_nombre} ${r.numero_abonado} ${r.clave_catastral}`.toLowerCase().includes(q));
    return json({ total: hallados.length, coincidencias: hallados.slice(0, 8).map((r) => ({ ...r, abiertos: reclamos.filter((x) => x.estado !== "RESUELTO" && x.numero_abonado === r.numero_abonado) })) });
  }
  if (opciones.method === "DELETE") { const id = Number(camino.split("/").at(-1)); reclamos = reclamos.filter((r) => r.id !== id); return json({ eliminado: id }); }
  const cuerpo = opciones.body ? JSON.parse(opciones.body) : null;
  if (camino.endsWith("/estado")) {
    const { grupo, id, estado, deshacer } = cuerpo;
    const ids = cuerpo.ids || [id];
    const nota = [SOLUCIONES.find((item) => item.codigo === cuerpo.solucion)?.etiqueta, cuerpo.nota].filter(Boolean).join(". ");
    const suyos = reclamos.filter((r) => (grupo ? r.barrio_codigo === grupo.barrio_codigo && r.tipo === grupo.tipo && r.id <= grupo.hasta_id && r.estado !== "RESUELTO" : ids.includes(r.id)) && r.estado !== estado);
    reclamos = reclamos.map((r) => (!suyos.includes(r) ? r : estado === "PENDIENTE" ? { ...r, estado: deshacer && r.atendido_en ? "EN_ATENCION" : estado, nota: "", atendido_en: deshacer ? r.atendido_en : null, resuelto_en: null, resuelto_por_nombre: "" }
      : { ...r, estado, nota: nota || r.nota, atendido_en: estado === "EN_ATENCION" ? hace(0) : r.atendido_en, resuelto_en: estado === "RESUELTO" ? hace(0) : null, resuelto_por_nombre: estado === "RESUELTO" ? "Usuario de prueba" : "" }));
    return json({ cambiados: suyos.length, ids: suyos.map((r) => r.id) });
  }
  if (opciones.method === "POST") {
    const cuenta = PADRON.find((r) => r.numero_abonado === cuerpo.numero_abonado);
    const ahora = hace(0);
    const guardados = cuerpo.tipos.map((tipo) => {
      let item = cuenta && reclamos.find((r) => r.numero_abonado === cuenta.numero_abonado && r.tipo === tipo && r.estado !== "RESUELTO");
      const repetido = Boolean(item);
      if (item) item.llamadas += 1;
      else { item = crear(cuenta?.barrio_codigo || cuerpo.barrio_codigo, tipo, 0, { numero_abonado: "", clave_catastral: "", abonado_nombre: cuerpo.abonado_nombre || "", ...cuenta, telefono: cuerpo.telefono, detalle: cuerpo.detalle, llamadas: 1, created_at: ahora }); reclamos.push(item); }
      return { ...item, repetido, van: reclamos.filter((r) => r.barrio_codigo === item.barrio_codigo && r.tipo === item.tipo && r.estado !== "RESUELTO").length };
    });
    return json({ ...guardados[0], reclamos: guardados });
  }
  return json(listar(p));
};
const avisar = (texto) => window.__registro.push(texto);
const user = supervisor ? { id: 3, role: "reclamos", full_name: "Encargada de prueba", preview: previa ? { read_only: true } : undefined } : { id: 1, role: "admin", full_name: "Administración de prueba" };
ReactDOM.createRoot(document.getElementById("root")).render(supervisor
  ? <ConsultaCuentas user={user} session={{ user }} apiFetch={apiFetch} showAlert={avisar} onPassword={() => {}} onLogout={() => {}} />
  : <main className="reclamos-layout" style={{ padding: "0 16px" }}><ServiciosWorkspace apiFetch={apiFetch} session={{ user }} showAlert={avisar} /></main>);
