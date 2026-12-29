import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import ConsultaCuentas from "../modules/lookup/ConsultaCuentas";
import { configurarImpresion } from "../modules/impresion/ajustes";

// Banco de "Buscar clave" (marco de consulta). Cuentas, nombres y claves ficticios (99-…).
// Abre `qa-buscar.html`. ?rol=reclamos para el supervisor. ?lento=1 tarda 600 ms en responder.
// Claves: 99-01-01-01 entregada · 99-01-02 sobrante · 99-01-03 reentregada · 99-02-01 en reparto
// · 99-03-01 sin lote · 99-04-01 otro departamento · 99-05-01 al día · 99-06 solo lote municipal
// Constancias: 99-07-01 sin cuenta · 99-01-01 con cuenta · 99-90-01 en ningún padrón. ?previa=1 solo lectura. window.__fallar = true
// · "Prueba" (nombre) varias coincidencias · 99-07 solo Alcaldía · 99-08 sin datos de factura.
const parametros = new URLSearchParams(location.search);
const rol = parametros.get("rol") || "comercializacion";
const lento = parametros.get("lento") === "1";
window.__registro = [];

const ciclo = { desde: "2026-12-01", hasta: "2026-12-18" };
const cuenta = (abonado, clave, nombre, direccion, monto, intereses, servicios, factura) => ({
  abonado, clave, nombre, direccion, monto, intereses, total: monto == null ? null : Math.round((monto + intereses) * 100) / 100, servicios,
  factura: factura === undefined ? null : factura && { ...factura, ...ciclo }
});
const muni = (clave, nombre, direccion, periodo, total) => ({ clave, nombre, direccion, periodo, monto: total, intereses: 0, total });
const fila = (aguas, alcaldia = [], soloLote = false) => ({ aguas, alcaldia, soloLote });

const CUENTAS = [
  fila(cuenta("4096", "99-01-01-01", "María Prueba Ficticia Rodríguez", "Barrio Ficticio Uno", 1333.2, 19.8, ["agua", "alcantarillado", "recoleccion"], { estado: "ENTREGADA", fecha: "2026-12-03", tecnico: "Luis Prueba Herrera" }),
    [muni("99-01-01", "María Prueba Ficticia Rodríguez", "Barrio Ficticio Uno", "2025", 2410.5)]),
  fila(cuenta("22351", "99-01-02-01", "Comercial Prueba S. de R.L.", "Barrio Ficticio Uno", 18450.75, 6320.4, ["agua", "alcantarillado", "barrido", "recoleccion"], { estado: "SOBRANTE", fecha: "2026-12-03", motivo: "Casa cerrada", tecnico: "Luis Prueba Herrera" }),
    [muni("99-01-02", "Comercial Prueba", "Barrio Ficticio Uno", "2024", null)]),
  fila(cuenta("3105", "99-01-03-01", "José Ficticio Prueba", "Barrio Ficticio Uno", 412, 88.5, ["agua"], { estado: "REENTREGADA", fecha: "2026-12-03", fecha_entrega_final: "2026-12-09", tecnico: "Karen Prueba Maradiaga" })),
  fila(cuenta("880", "99-02-01-01", "Ana Prueba Zelaya", "Colonia Ficticia Dos", 260, 0, ["agua", "recoleccion"], { estado: "LOTE_ABIERTO", fecha: "2026-12-18", tecnico: "Oscar Prueba Álvarez" }),
    [muni("99-02-01", "Ana Prueba Zelaya", "Colonia Ficticia Dos", "2026", 0)]),
  fila(cuenta("15020", "99-03-01-01", "Pedro Prueba Ficticio", "Residencial Ficticia Tres", 975.25, 312.1, ["agua", "alcantarillado"], { estado: "SIN_LOTE" })),
  fila(cuenta("2945", "99-04-01-01", "Escuela Ficticia Prueba", "Barrio Ficticio Cuatro", 125840.6, 41200.15, ["agua", "alcantarillado", "barrido"], { estado: "OTRO_DEPARTAMENTO", nota: "Centros educativos, los entrega Gerencia" })),
  fila(cuenta("771", "99-05-01-01", "Lucía Prueba al Día", "Barrio Ficticio Cinco", 0, 0, ["agua"], { estado: "ENTREGADA", fecha: "2026-12-05", tecnico: "Sindy Prueba" })),
  fila(cuenta("1200", "99-06-01-02", "Carlos Prueba (apartamento)", "Barrio Ficticio Seis", -40, 0, ["agua"], { estado: "SIN_LOTE" }),
    [muni("99-06-01", "Inversiones Prueba", "Barrio Ficticio Seis", "2023", 15200), muni("99-06-01", "Otro Titular Prueba", "Barrio Ficticio Seis", null, null)], true),
  fila(cuenta("1300", "99-08-01-01", "Sin Reparto Prueba", "Barrio Ficticio Ocho", 500, 50, [], undefined))
];
// 99-09-01: lote con siete abonados, dos de ellos sin servicios ni saldo. El 999 no trae clave.
["Rosa", "Julio", "Elena", "Marvin", "Teresa", "Óscar", "Inmobiliaria y Bienes Raíces del Sur"].forEach((quien, i) => CUENTAS.push(
  fila(cuenta(String(5001 + i), `99-09-01-0${i + 1}`, `${quien} Prueba Ficticia`, "Barrio Ficticio Nueve", i > 4 ? 0 : 150 * (i + 1), 0, i > 4 ? [] : ["agua", "alcantarillado", "barrido", "recoleccion"].slice(0, i + 1), undefined))));
CUENTAS.push(fila(cuenta("999", "", "Sin Clave Prueba", "Barrio Ficticio", 0, 0, [], undefined)));
// Con sello de tercera edad: monto normal, muy largo, al día y a favor.
const MAYORES = ["4096", "2945", "771", "1200", "5003"];
const SOLO_ALCALDIA = fila(null, [muni("99-07-01", "Predio Prueba sin Aguas", "Aldea Ficticia", "2022", 880)]);

const responder = (cuerpo, estado = 200) => new Promise((ok) => setTimeout(() => ok({ ok: estado < 400, status: estado, json: async () => cuerpo }), lento ? 600 : 40));
// 40 constancias ficticias, una cada tres días; ?constancias=0 para la primera vez.
const constancias = Array.from({ length: Number(parametros.get("constancias") ?? 40) }, (_, i, n = Number(parametros.get("constancias") ?? 40)) => ({
  id: n - i, tipo: ["PERMISO", "DOMINIO_PLENO", "SIN_AGUA"][i % 3], clave: i % 7 === 3 ? "99-01-01-01" : `99-07-${String(n - i + 1).padStart(2, "0")}`,
  nombre: i % 5 === 2 ? "INMOBILIARIA Y BIENES RAÍCES DE PRUEBA DEL SUR S. DE R.L." : `PROPIETARIO DE PRUEBA ${n - i}`, barrio: "RESIDENCIAL FICTICIA",
  fecha: new Date(Date.UTC(2026, 11, 24 - i * 3)).toISOString().slice(0, 10), creada_por: "Encargada de prueba" }));
const apiConstancias = (url, opciones, q) => {
  if (window.__fallar) return Promise.reject(new Error("Sin conexión (prueba)."));
  if (opciones.method === "POST") {
    const datos = JSON.parse(opciones.body);
    window.__constancia = datos;
    const nueva = { id: Math.max(0, ...constancias.map((item) => item.id)) + 1, ...datos, nombre: datos.nombre.toUpperCase(), barrio: datos.barrio.toUpperCase(), creada_por: "Usuario de prueba" };
    constancias.unshift(nueva);
    return responder(nueva, 201);
  }
  if (opciones.method === "DELETE") {
    const donde = constancias.findIndex((item) => item.id === Number(url.pathname.split("/").pop()));
    return donde < 0 ? responder({ message: "Esta constancia ya no está en la lista." }, 404) : responder({ id: constancias.splice(donde, 1)[0].id });
  }
  if (url.pathname === "/constancias") {
    const pedido = new URLSearchParams(opciones.headers["X-Consulta"]);
    const texto = (pedido.get("q") || "").toLowerCase(), pagina = Number(pedido.get("pagina") || 1);
    const [, d, m, a] = /^(\d+)[/-](\d+)[/-](\d{4})$/.exec(texto) || [];
    const delAbonado = CUENTAS.find((f) => f.aguas.abonado === texto)?.aguas.clave;
    const items = constancias.filter((item) => item.fecha.startsWith(pedido.get("fecha") || "") && (a ? item.fecha === `${a}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`
      : delAbonado ? item.clave === delAbonado : `${item.clave} ${item.nombre} ${item.barrio}`.toLowerCase().includes(texto)))
      .sort((x, y) => (y.fecha.localeCompare(x.fecha) || y.id - x.id) * (pedido.get("orden") === "ANTIGUAS" ? -1 : 1));
    return responder({ items: items.slice((pagina - 1) * 15, pagina * 15), total: items.length, pagina, por_pagina: 15, paginas: Math.max(Math.ceil(items.length / 15), 1),
      ultima: [...constancias].sort((x, y) => y.id - x.id)[0] || null, primero: constancias.map((item) => item.fecha).sort()[0] || null });
  }
  const clave = q.trim().split(/\D+/).map((parte) => parte.padStart(2, "0")).join("-");
  const filas = CUENTAS.filter((f) => f.aguas.clave.startsWith(clave));
  const solo = clave === "99-07-01";
  const anterior = constancias.find((item) => item.clave === clave) || null;
  const nombres = [anterior && { nombre: anterior.nombre, origen: "constancia" }, solo && { nombre: "PREDIO PRUEBA SIN AGUAS", origen: "alcaldia" }, filas[0] && { nombre: filas[0].aguas.nombre.toUpperCase(), origen: "aguas" }]
    .filter(Boolean).filter((item, i, todos) => todos.findIndex((otro) => otro.nombre === item.nombre) === i);
  return responder({ clave, nombre: nombres[0]?.nombre || "", nombres, lote: "", barrio: anterior?.barrio ? anterior.barrio : solo || filas.length ? "RESIDENCIAL FICTICIA" : "", en_padron: solo || filas.length > 0, padron_disponible: true,
    abonados: filas.map(({ aguas }) => ({ ...aguas, impide: aguas.servicios.length > 0 || aguas.total > 0 })),
    cuentas: filas.map((f) => f.aguas).filter((c) => c.servicios.length || c.total > 0), anterior });
};
// Reclamos de Comercialización, ficticios. ?reclamos=0 para la primera vez; ?reclamo=901 abre uno desde un aviso.
const MOTIVOS = { NO_LLEGO: "No le llegó", LA_DE_OTRO: "Le llega la de otro", OTRA_CASA: "La dejaron en otra casa", TARDE: "Le llegó tarde", DANADA: "Llegó dañada o mojada", OTRO: "Otro" };
const TIPOS = { AGUA: "No llega el agua", ALCANTARILLADO: "Alcantarillado roto o tapado", BASURA: "No pasa la recolección de basura", FUGA: "Fuga o tubería rota", CALIDAD: "Agua sucia o con poca presión", BARRIDO: "Barrido o calle dañada", OTRO: "Otro problema" };
const conAguas = CUENTAS.map((f) => f.aguas).filter((c) => c.clave);
const nuevoReclamo = (id, c, clase, que, resto) => ({ clase, id, numero_abonado: c.abonado, clave_catastral: c.clave, abonado_nombre: c.nombre.toUpperCase(), barrio_nombre: c.direccion, que, que_etiqueta: (clase === "entrega" ? MOTIVOS : TIPOS)[que],
  tipo_documento: clase === "entrega" ? "FACTURA" : "", cantidad: 1, detalle: "", telefono: "", estado: clase === "entrega" ? "SIN_RESPUESTA" : "PENDIENTE", respuesta: "", atendio: null, atendido_en: null, cerrado_en: null,
  tecnico: clase === "entrega" ? "Luis Prueba Herrera" : "", created_by_nombre: "Usuario de prueba", created_at: new Date().toISOString(), ...resto });
const reclamos = Array.from({ length: Number(parametros.get("reclamos") ?? 31) }, (_, i) => {
  const c = conAguas[i % conAguas.length], cuando = new Date(Date.UTC(2026, 11, 28 - i, 15)).toISOString();
  const comun = { created_at: cuando, detalle: i % 4 === 0 ? "LLAMÓ LA HIJA. DICE QUE TIENE DOS MESES SIN RECIBIRLA Y QUE EL VECINO SÍ LA RECIBE." : "" };
  if (i % 3 === 1) return nuevoReclamo(500 + i, c, "servicio", Object.keys(TIPOS)[i % 7], { ...comun, telefono: "9999-0000", cantidad: 1 + (i % 2), estado: ["PENDIENTE", "EN_ATENCION", "RESUELTO"][i % 4 % 3], atendido_en: cuando, cerrado_en: cuando, respuesta: i % 4 === 2 ? "Se reparó. Cambiaron la válvula." : "" });
  const estado = ["SIN_RESPUESTA", "RESPONDIDO", "CERRADO"][i % 5 % 3];
  return nuevoReclamo(901 - i, c, "entrega", Object.keys(MOTIVOS)[i % 6], { ...comun, estado, ...(estado === "SIN_RESPUESTA" ? {} : { respuesta: "Se la entregué a la señora de la casa", atendio: "Luis Prueba Herrera", atendido_en: cuando }), ...(estado === "CERRADO" ? { cerrado_en: cuando, solucion: "Se entregó la factura", nota_cierre: "", avisado: true } : {}) });
});
const cerrado = (item) => ["CERRADO", "RESUELTO"].includes(item.estado);
const apiReclamos = (url, opciones, pedido) => {
  if (opciones.method === "POST") {
    if (window.__fallar) return Promise.reject(new TypeError("Failed to fetch"));
    const datos = JSON.parse(opciones.body);
    window.__reclamo = datos;
    const c = conAguas.find((item) => item.abonado === datos.numero_abonado) || { abonado: "", clave: datos.clave_catastral, nombre: "", direccion: "Barrio Ficticio" };
    const guardados = (datos.clase === "entrega" ? [datos.motivo] : datos.tipos).map((que, i) => {
      const previo = datos.clase === "servicio" && reclamos.find((item) => item.clase === "servicio" && item.que === que && item.numero_abonado === c.abonado && !cerrado(item));
      if (previo) { previo.cantidad += 1; return { ...previo, repetido: true }; }
      const nuevo = nuevoReclamo(Date.now() + i, c, datos.clase, que, { detalle: datos.detalle, telefono: datos.telefono || "", cantidad: datos.cantidad || 1, ...(datos.clase === "entrega" ? { tipo_documento: datos.tipo_documento } : {}) });
      reclamos.unshift(nuevo);
      return { ...nuevo, repetido: false };
    });
    return responder({ reclamos: guardados }, 201);
  }
  if (url.pathname.endsWith("/buscar")) {
    const q = decodeURIComponent(pedido.startsWith("q=") ? pedido.slice(2) : url.searchParams.get("q") || "").trim(), digitos = q.replace(/\D/g, "");
    const hallados = conAguas.filter((c) => (/\p{L}{3}/u.test(q) ? c.nombre.toLowerCase().includes(q.toLowerCase()) : c.abonado === digitos || digitos.length >= 6 && c.clave.replace(/\D/g, "").startsWith(digitos)));
    const luis = { id: 1, nombre: "Luis Prueba Herrera", activo: true };
    const coincidencias = hallados.slice(0, 8).map((c, i) => ({ clave_catastral: c.clave, numero_abonado: c.abonado, abonado_nombre: c.nombre.toUpperCase(), barrio_colonia: c.direccion, barrio_codigo: "99",
      entrega: c.clave.startsWith("99-03") ? { origen: "NINGUNO", responsable: null, lote: null, barrio_nombre: c.direccion } : { origen: i % 2 ? "REPARTO" : "LOTE", responsable: luis, lote: i % 2 ? null : { id: 141, fecha: "2026-12-03", estado: c.factura?.estado === "LOTE_ABIERTO" ? "ABIERTO" : "CERRADO" }, barrio_nombre: c.direccion },
      sobrante: c.factura?.estado === "SOBRANTE" ? { id: 1, lote_id: 141, fecha: "2026-12-03", motivo: "Casa cerrada", estado: "PENDIENTE" } : null,
      reclamos: reclamos.filter((item) => item.numero_abonado === c.abonado).slice(0, 5) }));
    if (!hallados.length && /^\d+-\d+-\d+/.test(q)) coincidencias.push({ clave_catastral: q, numero_abonado: "", abonado_nombre: "", barrio_colonia: "", barrio_codigo: "99", sin_padron: true, entrega: { origen: "NINGUNO", responsable: null, lote: null, barrio_nombre: "Barrio Ficticio" }, sobrante: null, reclamos: [] });
    return responder({ total: hallados.length || coincidencias.length, coincidencias });
  }
  const datos = new URLSearchParams(pedido);
  if (datos.get("reclamo")) return responder({ items: reclamos.filter((item) => item.clase === "entrega" && item.id === Number(datos.get("reclamo"))) });
  const estado = datos.get("estado"), pagina = Number(datos.get("pagina")), abiertos = reclamos.filter((item) => !cerrado(item)).length;
  const items = reclamos.filter((item) => estado === "TODOS" || cerrado(item) === (estado === "CERRADOS"));
  return responder({ items: items.slice((pagina - 1) * 12, pagina * 12), estado, pagina, por_pagina: 12, total: items.length, conteos: { ABIERTOS: abiertos, CERRADOS: reclamos.length - abiertos, TODOS: reclamos.length } });
};
const apiFetch = (ruta, opciones = {}) => {
  const cabecera = opciones.headers?.["X-Consulta"];
  window.__registro.push(cabecera ? `${ruta} [${cabecera}]` : ruta);
  const url = new URL(ruta, "http://qa");
  if (url.pathname === "/profile/avisos") return responder([]);
  // ?firma=1: administración cambió a quien firma.
  if (url.pathname === "/impresion/ajustes") return responder({ ajustes: parametros.get("firma") ? { firma: { nombre: "Lic. Persona Ficticia", cargo: "ENCARGADA DE FACTURACION" } } : {} });
  if (url.pathname.startsWith("/reclamos-comercial")) return cabecera === "preparar" ? responder(null, 204) : apiReclamos(url, opciones, cabecera || "");
  if (url.pathname.startsWith("/constancias")) return cabecera === "preparar" ? responder(null, 204) : apiConstancias(url, opciones, cabecera?.startsWith("q=") ? decodeURIComponent(cabecera.slice(2)) : url.searchParams.get("q") || "");
  if (url.pathname !== "/claves/consulta") return responder({ items: [], total_pages: 1 });
  if (cabecera === "preparar") return responder(null, 204);
  const q = (cabecera ? decodeURIComponent(cabecera.slice(2)) : url.searchParams.get("q") || "").trim();
  const digitos = q.replace(/\D/g, "");
  const porNombre = /\p{L}{3}/u.test(q);
  let resultados;
  if (porNombre) resultados = [...CUENTAS, SOLO_ALCALDIA].filter((f) => (f.aguas?.nombre || f.alcaldia[0].nombre).toLowerCase().includes(q.toLowerCase())).map((f) => ({ ...f, alcaldia: f.alcaldia.length ? f.alcaldia : [muni(f.aguas.clave.slice(0, 8), f.aguas.nombre, f.aguas.direccion, "2025", null)] }));
  else if (digitos.startsWith("9907")) resultados = [SOLO_ALCALDIA];
  else resultados = CUENTAS.filter((f) => f.aguas.abonado === digitos || f.aguas.clave.replace(/\D/g, "").startsWith(digitos) && digitos.length >= 6);
  // Como el servidor: la marca es solo de Comercialización.
  if (rol === "comercializacion") resultados = resultados.map((f) => (MAYORES.includes(f.aguas?.abonado) ? { ...f, aguas: { ...f.aguas, terceraEdad: true } } : f));
  return responder({ porNombre, hayMas: false, corteTerceraEdad: rol === "comercializacion" ? "2026-12-04" : undefined, resultados, ciclo, aguas: { disponible: true, fecha: "2026-12-16T12:00:00Z" }, alcaldia: { disponible: true, fecha: "2026-11-04T12:00:00Z" } });
};

const user = { id: 9, role: rol, username: "qa", full_name: "Usuario de prueba", preview: parametros.get("previa") ? { role: rol } : undefined };
configurarImpresion({ rol: user.role, apiFetch });
ReactDOM.createRoot(document.getElementById("root")).render(
  <ConsultaCuentas user={user} session={{ user }} apiFetch={apiFetch} showAlert={() => {}} onPassword={() => {}} onLogout={() => {}} />
);
