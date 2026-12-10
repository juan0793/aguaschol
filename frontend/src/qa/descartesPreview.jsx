import React from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import EntregasPage from "../modules/entregas/pages/EntregasPage";

// Banco de pruebas de Descartes en Control de entregas. Datos de mentira con la forma
// real de GET /api/entregas/descartes: ningún nombre, abonado ni clave es del padrón
// (claves 99-…). Abre `qa-descartes.html` (entra a #entregas/descartes).
// - ?documentos=1500 arma un ciclo grande (por defecto 260).
// - window.__registro cuenta las consultas a /entregas/descartes.
// - window.__redibujar() vuelve a dibujar la app con props nuevas, como hace App.
const parametros = new URLSearchParams(location.search);
const TOTAL = Number(parametros.get("documentos")) || 260;
const HOY = "2026-10-27";
const motivos = [
  ["CASA_CERRADA", "Casa cerrada"], ["DIRECCION_NO_ENCONTRADA", "Dirección no encontrada"], ["PREDIO_DESHABITADO", "Predio deshabitado"],
  ["ABONADO_NO_LOCALIZADO", "Abonado no localizado"], ["RECHAZO_RECEPCION", "Rechazo de recepción"], ["OTRO", "Otro"]
].map(([codigo, etiqueta]) => ({ codigo, etiqueta, requiere_observacion: codigo === "OTRO" }));
const tecnicos = ["Técnico Prueba Uno", "Técnica Prueba Dos", "Técnico Prueba Tres", "Técnica Prueba Cuatro", "Técnico Prueba Cinco", "Técnico Prueba Zaldaña"].map((nombre, i) => ({ id: 30 + i, nombre }));
const barrios = ["Bo. Ficticio Norte", "Bo. de Prueba", "Col. Ejemplo", "Res. Imaginaria", "Bo. Ensayo Sur", "Col. Muestra", "Bo. Simulado", "Col. Demostración con Nombre Largo", "Bo. Prototipo", "Col. Borrador", "Bo. Maqueta", "Col. Patrón", "Bo. Modelo", "Col. Boceto"].map((nombre, i) => ({ codigo: String(80 + i), nombre }));
const dias = ["2026-10-27", "2026-10-26", "2026-10-23", "2026-10-22", "2026-10-21", "2026-10-20", "2026-10-19", "2026-10-16", "2026-10-15", "2026-10-14", "2026-10-13", "2026-10-12"];
const estados = ["PENDIENTE", "PENDIENTE", "PENDIENTE", "REENTREGADA", "NO_LOCALIZADA"];
// Pseudoaleatorio fijo: el banco sale igual en cada recarga.
let semilla = 7;
const azar = (n) => { semilla = (semilla * 16807) % 2147483647; return semilla % n; };
const items = Array.from({ length: TOTAL }, (_, i) => {
  const tecnico = tecnicos[azar(tecnicos.length)];
  // Cada técnico reparte sobre todo sus dos o tres barrios.
  const propio = (tecnico.id - 30) * 2 + azar(3);
  const barrio = barrios[propio < barrios.length ? propio : azar(barrios.length)];
  const fecha = dias[azar(dias.length)];
  const repetido = azar(10) < 4;
  const clave = `99-${barrio.codigo}-0${i % 9}-${String(i % 97).padStart(2, "0")}`;
  const anteriores = repetido ? Array.from({ length: 1 + azar(4) }, (_, k) => ({
    id: 90000 + i * 10 + k, lote_id: 50 + k, fecha_lote: ["2026-09-21", "2026-09-21", "2026-08-28", "2026-07-30"][k], motivo: motivos[azar(motivos.length)].codigo,
    estado: "VENCIDA", numero_abonado: String(20000 + i), clave_catastral: clave
  })) : [];
  const sinResponsable = i % 41 === 0;
  return {
    id: 1000 + i,
    lote_id: 100 + dias.indexOf(fecha) * 6 + (tecnico.id - 30),
    numero_abonado: i % 23 === 0 ? "" : String(20000 + i),
    clave_catastral: clave,
    abonado_nombre: i % 31 === 0 ? "" : `ABONADO DE PRUEBA ${i + 1}${i % 5 === 0 ? " (COMERCIO FICTICIO)" : ""}`,
    motivo: motivos[azar(motivos.length)].codigo,
    observacion: i % 7 === 0 ? "Nota de prueba del técnico" : "",
    estado: estados[azar(estados.length)],
    fecha_lote: fecha,
    tipo_documento: i % 6 === 0 ? "NOTA_COBRO" : "FACTURA",
    barrio_codigo: barrio.codigo,
    barrio_nombre: barrio.nombre,
    responsable_id: sinResponsable ? null : tecnico.id,
    responsable_nombre: sinResponsable ? "" : tecnico.nombre,
    repetido,
    ciclos_anteriores: new Set(anteriores.map((anterior) => anterior.fecha_lote.slice(0, 7))).size,
    anteriores
  };
}).sort((a, b) => (a.fecha_lote === b.fecha_lote ? Number(b.repetido) - Number(a.repetido) || a.id - b.id : a.fecha_lote < b.fecha_lote ? 1 : -1));

const grupos = items.filter((item) => item.repetido).map((item) => ({
  llave: item.numero_abonado || `CLAVE:${item.clave_catastral}`,
  numero_abonado: item.numero_abonado, clave_catastral: item.clave_catastral, abonado_nombre: item.abonado_nombre,
  barrio_nombre: item.barrio_nombre, responsable_nombre: item.responsable_nombre, ultima_fecha: item.fecha_lote,
  ciclos_anteriores: item.ciclos_anteriores, ciclo_actual: [item], anteriores: item.anteriores
})).sort((a, b) => b.ciclos_anteriores - a.ciclos_anteriores);
const ciclo = { fecha_inicio: "2026-10-01", fecha_fin: HOY, corte_anterior: "2026-09-30", cerrado: false };

const descartes = (fecha) => {
  const delDia = items.filter((item) => item.fecha_lote === fecha);
  return {
    fecha, ciclo,
    resumen: { documentos: items.length, documentos_repetidos: grupos.length, abonados_repetidos: grupos.length, documentos_dia: delDia.length, repetidos_dia: delDia.filter((item) => item.repetido).length },
    dias: [], dia: { fecha, items: delDia }, items, repetidos: grupos
  };
};
const config = {
  tipos_documento: ["FACTURA", "NOTA_COBRO"], jornada: { fecha: HOY }, estados_lote: ["ABIERTO", "CERRADO"], estados_no_entregada: ["PENDIENTE", "REENTREGADA", "NO_LOCALIZADA", "CANCELADA", "VENCIDA"],
  estados_en_seguimiento: ["PENDIENTE"], resultados_intento: [], tipos_personal: [], motivos, barrios: barrios.map((barrio) => ({ codigo: barrio.codigo, nombre: barrio.nombre })),
  semana_actual: { fecha_inicio: "2026-10-26", fecha_fin: "2026-11-01" }, ciclo: { ...ciclo, dias_abierto: 27 }, personal_vinculado: null, barrios_por_responsable: {}, plantillas_aviso: [],
  permissions: { can_manage_personal: true, can_create_lote: true, can_edit_lote: true, can_close_own_lote: true, can_force_close: true, can_reopen_lote: true, can_delete_lote: true, can_close_ciclo: true, can_view_descartes: true, can_manage_exclusiones: true, can_manage_seguimiento: true, can_generate_report: true, can_manage_reparto: true, can_correct_report: true, can_view_all: true, can_view_saldo: new URLSearchParams(window.location.search).has("saldo"), can_send_aviso: false }
};

// Exclusiones en memoria (el banco no guarda nada): alta en lote y baja por id.
let exclusiones = [
  { id: 1, tipo: "ABONADO", valor: "20045", llave: "20045", nota: "Grandes clientes", created_by_nombre: "Administración de prueba", created_at: "2026-10-20T15:00:00Z" },
  { id: 2, tipo: "CLAVE", valor: "99-10-02-07", llave: "99100207", nota: "", created_by_nombre: "Administración de prueba", created_at: "2026-10-21T15:00:00Z" },
  ...[10134, 10234, 1094, 1178, 12419, 12980, 13332].map((valor, indice) => ({ id: indice + 3, tipo: "ABONADO", valor: String(valor), llave: String(valor), nota: "", created_by_nombre: "admin", created_at: "2026-10-29T15:00:00Z" }))
];
let siguienteExclusion = 10;
// Detalle ficticio de cada exclusión, como lo arma el servidor (detallarExclusiones):
// cuenta del padrón, saldo y entrega del ciclo, repartidos por id para ver cada estado.
const ESTADOS_FICTICIOS = ["ENTREGADA", "SOBRANTE", "REENTREGADA", "SIN_LOTE", "LOTE_ABIERTO", "SIN_BARRIO"];
const TECNICOS_FICTICIOS = ["Elmer Gómez", "Sayma Lorena", "Oscar Álvarez"];
const conDetalle = (lista) => lista.map((item) => {
  const estado = ESTADOS_FICTICIOS[(item.id - 1) % ESTADOS_FICTICIOS.length];
  const sinPadron = estado === "SIN_BARRIO";
  const capital = 8000 + item.id * 1375.5;
  const mora = 2500 + item.id * 611.25;
  return {
    ...item,
    cuentas: sinPadron ? [] : [{ abonado: item.tipo === "ABONADO" ? item.valor : String(20000 + item.id), clave_catastral: item.tipo === "CLAVE" ? item.valor : `99-${String(10 + item.id).padStart(2, "0")}-01-83`, nombre: `ESCUELA DE PRUEBA ${item.id}`, barrio: "BO. DE PRUEBA" }],
    barrio_codigo: sinPadron ? "" : "99",
    ...(config.permissions.can_view_saldo && !sinPadron ? { saldo: { capital, mora, total: capital + mora } } : {}),
    entrega: sinPadron ? { estado } : { estado, tecnico: TECNICOS_FICTICIOS[item.id % 3], fecha: "2026-10-20", fecha_entrega_final: "2026-10-23", documento_estado: "PENDIENTE", lote_id: 140 + item.id },
    sin_entregar_antes: item.id % 4 === 0 ? 2 : 0
  };
});
const llaveDe = (tipo, valor) => (tipo === "CLAVE" ? String(valor).replace(/\D/g, "") : String(valor).replace(/\s+/g, "").replace(/^0+(?=.)/, ""));
const exclusionesApi = (metodo, camino, cuerpo) => {
  if (metodo === "DELETE") {
    exclusiones = exclusiones.filter((item) => item.id !== Number(camino.split("/").pop()));
    return { exclusiones: conDetalle(exclusiones), ciclo: CICLO_EXCLUSIONES };
  }
  if (metodo === "POST") {
    const { tipo, valores, nota } = JSON.parse(cuerpo || "{}");
    const invalidos = [];
    let agregadas = 0;
    let repetidas = 0;
    String(valores).split(/[\n,;\t ]+/).filter(Boolean).forEach((valor) => {
      const llave = llaveDe(tipo, valor);
      if (tipo === "CLAVE" ? llave.length < 6 : !llave) { invalidos.push(valor); return; }
      if (exclusiones.some((item) => item.tipo === tipo && item.llave === llave)) { repetidas += 1; return; }
      exclusiones = [...exclusiones, { id: siguienteExclusion++, tipo, valor, llave, nota: nota || "", created_by_nombre: "Administración de prueba", created_at: new Date().toISOString() }];
      agregadas += 1;
    });
    return { agregadas, repetidas, invalidos, exclusiones: conDetalle(exclusiones), ciclo: CICLO_EXCLUSIONES };
  }
  return { exclusiones: conDetalle(exclusiones), ciclo: CICLO_EXCLUSIONES };
};
const CICLO_EXCLUSIONES = { desde: "2026-10-03", hasta: HOY, declarado: true };

// Solares baldíos (#entregas/solares): 46 solares ficticios con la forma de
// GET /api/entregas/solares (claves 99-…, saldo solo con ?saldo=1).
const FUENTES_SOLAR = [["motivo"], ["texto"], ["motivo", "campo"], ["texto"], ["campo"], ["manual"], ["motivo", "texto"], ["texto"]];
// Franja de los últimos 6 ciclos (jul–dic): los sin entregar al final, el resto entregado
// o sin lote, y diciembre en curso.
const MESES_FRANJA = ["jul", "ago", "sep", "oct", "nov", "dic"];
const franjaMock = (i, sinEntregar, tecnico) => MESES_FRANJA.map((mes, k) => {
  const desdeFin = MESES_FRANJA.length - 1 - k;
  const estado = k === 5 && i % 4 === 0 ? "en_reparto"
    : desdeFin < sinEntregar + (i % 3 === 0 ? 1 : 0) && (desdeFin % 2 === 0 || i % 2) ? "sin_entregar"
      : (i + k) % 5 === 0 ? "sin_lote" : "entregada";
  return { mes, etiqueta: `${mes} 2026${k === 5 ? " (en curso)" : ""}`, estado, en_curso: k === 5, tecnico: estado === "sin_lote" ? "" : tecnico, fecha: `2026-${String(7 + k).padStart(2, "0")}-1${k}`, como_solar: estado === "sin_entregar" };
});
let solaresMock = Array.from({ length: 46 }, (_, i) => {
  const barrio = barrios[azar(6)];
  const detectado_por = FUENTES_SOLAR[azar(FUENTES_SOLAR.length)];
  const enPadron = azar(9) > 0;
  const capital = enPadron ? [0, 320, 1450, 4800, 12600, 26400][azar(6)] : 0;
  const mora = Math.round(capital * (azar(60) / 100) * 100) / 100;
  const clave = `99-${barrio.codigo}-${String(10 + azar(40)).padStart(2, "0")}-${String(1 + i).padStart(2, "0")}`;
  const tecnico = tecnicos[azar(tecnicos.length)].nombre;
  const entregas = detectado_por.some((f) => f === "motivo" || f === "texto") ? Array.from({ length: 1 + azar(3) }, (_, k) => ({
    id: items[(i * 3 + k) % items.length].id, lote_id: 50 + k, fecha: dias[k * 2 % dias.length], tecnico,
    motivo: detectado_por.includes("motivo") ? "SOLAR_BALDIO" : "PREDIO_DESHABITADO", observacion: detectado_por.includes("texto") ? "Es un solar, no hay casa construida" : "", estado: "PENDIENTE", detecta: true
  })) : [];
  const servicios = { agua: enPadron && azar(3) === 0, alcantarillado: enPadron && azar(4) === 0, recoleccion: enPadron && azar(2) === 0, barrido: enPadron && azar(2) === 0 };
  const inspeccion = !servicios.agua || i % 3 ? null : i % 2
    ? { id: 500 + i, numero: `INS-2026-0${500 + i}`, estado: "EN_PROCESO", abierta: true, fecha: "2026-12-02", tecnico, hallazgo: "", total: 1 }
    : { id: 500 + i, numero: `INS-2026-0${500 + i}`, estado: "FINALIZADA", abierta: false, fecha: "2026-11-24", tecnico, hallazgo: "No hay casa; la llave está cerrada y el medidor no gira.", total: 1 };
  // Uno de cada cuatro con nombre y barrio largos, como en el padrón real.
  const largo = i % 4 === 0;
  const nombre = largo ? `PROPIETARIO DE PRUEBA CON APELLIDOS MUY LARGOS ${i + 1}` : `Propietario de prueba ${i + 1}`;
  return {
    llave: clave.replace(/\D/g, ""), clave, abonado: enPadron ? String(40000 + i * 37) : "", nombre: enPadron ? nombre : "", barrio: largo ? "RESIDENCIAL DE DEMOSTRACIÓN 1 Y 2 ETAPA" : barrio.nombre, barrio_codigo: barrio.codigo,
    cuentas: enPadron ? [{ abonado: String(40000 + i * 37), clave_catastral: clave, nombre, servicios }] : [],
    saldo: config.permissions.can_view_saldo ? { capital, mora, total: Math.round((capital + mora) * 100) / 100 } : undefined,
    servicios, inspeccion,
    certeza: detectado_por.length === 1 && detectado_por[0] === "texto" ? "por_revisar" : "confirmado", detectado_por,
    manual: detectado_por.includes("manual") ? { id: 700 + i, quien: "Administración de prueba", fecha: "2026-11-30", nota: "Recorrido de prueba" } : null,
    entregas, campo: detectado_por.includes("campo") ? [{ id: 900 + i, fecha: "2026-10-14", comentario: "Lote baldío con monte", latitude: 13.3 + i / 1000, longitude: -87.19 - i / 1000 }] : [],
    veces_sin_entregar: entregas.length, ultima_vez: entregas[0]?.fecha || "", tecnicos: entregas.length ? [tecnico] : [],
    franja: franjaMock(i, entregas.length, tecnico)
  };
});
let solaresDescartados = [{ id: 801, tipo: "CLAVE", valor: "99-81-20-05", nota: "Ya construyeron", quien: "Administración de prueba", fecha: "2026-11-20" }];
// Lo descartado se aparta para que "Deshacer" lo devuelva tal como estaba.
const solaresApartados = new Map();
let siguienteIdSolar = 900;
const solaresApi = (metodo, camino, cuerpo) => {
  const datos = () => ({ solares: solaresMock, descartados: solaresDescartados, generado: new Date().toISOString() });
  const body = cuerpo ? JSON.parse(cuerpo) : {};
  if (metodo === "POST" && camino.endsWith("/descartar")) {
    solaresMock.filter((solar) => solar.clave === body.valor || solar.abonado === body.valor).forEach((solar) => solaresApartados.set(body.valor, solar));
    solaresMock = solaresMock.filter((solar) => solar.clave !== body.valor && solar.abonado !== body.valor);
    solaresDescartados = [{ id: siguienteIdSolar++, tipo: body.tipo, valor: body.valor, nota: body.nota || "", quien: "Administración de prueba", fecha: HOY }, ...solaresDescartados];
    return datos();
  }
  if (metodo === "DELETE") {
    const id = Number(camino.split("/").pop());
    const descartado = solaresDescartados.find((item) => item.id === id);
    if (descartado) {
      solaresDescartados = solaresDescartados.filter((item) => item.id !== id);
      const apartado = solaresApartados.get(descartado.valor);
      if (apartado) { solaresMock = [apartado, ...solaresMock]; solaresApartados.delete(descartado.valor); }
      return datos();
    }
    solaresMock = solaresMock.filter((solar) => solar.manual?.id !== id || solar.detectado_por.length > 1).map((solar) => {
      if (solar.manual?.id !== id) return solar;
      const detectado_por = solar.detectado_por.filter((fuente) => fuente !== "manual");
      return { ...solar, manual: null, detectado_por, certeza: detectado_por.some((fuente) => fuente !== "texto") ? "confirmado" : "por_revisar" };
    });
    return datos();
  }
  if (metodo === "POST") {
    const valores = String(body.valores || "").split(/[\s,;]+/).map((v) => v.trim()).filter(Boolean);
    const existentes = valores.filter((valor) => solaresMock.some((solar) => (solar.clave === valor || solar.abonado === valor) && !solar.manual));
    solaresMock = solaresMock.map((solar) => (existentes.includes(solar.clave) || existentes.includes(solar.abonado)
      ? { ...solar, certeza: "confirmado", detectado_por: [...solar.detectado_por, "manual"], manual: { id: siguienteIdSolar++, quien: "Administración de prueba", fecha: HOY, nota: body.nota || "" } }
      : solar));
    const nuevos = valores.filter((valor) => !solaresMock.some((solar) => solar.clave === valor || solar.abonado === valor));
    solaresMock = [...nuevos.map((valor) => ({ llave: valor.replace(/\D/g, ""), clave: body.tipo === "CLAVE" ? valor : "", abonado: body.tipo === "ABONADO" ? valor : "", nombre: "", barrio: "", barrio_codigo: valor.split("-")[0],
      cuentas: [], saldo: { capital: 0, mora: 0, total: 0 }, servicios: {}, certeza: "confirmado", detectado_por: ["manual"], manual: { id: siguienteIdSolar++, quien: "Administración de prueba", fecha: HOY, nota: body.nota || "" },
      entregas: [], campo: [], veces_sin_entregar: 0, ultima_vez: "", tecnicos: [], franja: [] })), ...solaresMock];
    return { agregadas: nuevos.length + existentes.length, repetidas: valores.length - nuevos.length - existentes.length, invalidos: [], ...datos() };
  }
  return datos();
};

// Ficha de un solar (GET /entregas/solares/ficha?llave=): diez ciclos mensuales con la
// factura del reporte de entregas y la deuda del padrón de cada ciclo, que crece mes a mes.
const fichaSolarMock = (llave) => {
  const solar = solaresMock.find((item) => item.llave === llave);
  if (!solar) return { error: "Ese solar ya no está en la lista." };
  const meses = ["2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
  const nombres = ["mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];
  const total = Number(solar.saldo?.total || 0);
  const capitalHoy = Number(solar.saldo?.capital || 0);
  const tecnico = solar.tecnicos[0] || tecnicos[0].nombre;
  let anterior = null;
  const ciclos = meses.map((mes, k) => {
    const enCurso = k === meses.length - 1;
    const factor = (k + 3) / (meses.length + 2);
    const deuda = !solar.cuentas.length ? null : enCurso ? { ...solar.saldo } : k === 2 ? null : { capital: Math.round(capitalHoy * factor * 100) / 100, mora: Math.round((total - capitalHoy) * factor * factor * 100) / 100, total: 0 };
    if (deuda && !enCurso) deuda.total = Math.round((deuda.capital + deuda.mora) * 100) / 100;
    const sinEntregar = k >= 4 && k % 2 === 0 || enCurso;
    const comoSolar = sinEntregar && k >= 6;
    const fecha = `${mes}-${enCurso ? "09" : "18"}`;
    const fila = {
      clave: mes, etiqueta: `${nombres[k]} 2026${enCurso ? " (en curso)" : ""}`, inicio: `${mes}-01`, fin: fecha, en_curso: enCurso,
      estado: sinEntregar ? "SOBRANTE" : k === 1 ? "SIN_LOTE" : "ENTREGADA", tecnico: k === 1 ? "" : k < 6 ? "Técnico anterior de prueba" : tecnico, fecha: k === 1 ? "" : fecha, lote_id: k === 1 ? null : 60 + k,
      documentos: sinEntregar ? [{ id: 9900 + k, fecha, tecnico: k < 6 ? "Técnico anterior de prueba" : tecnico, motivo: comoSolar ? "SOLAR_BALDIO" : "CASA_CERRADA", observacion: comoSolar ? "Solar baldío, no hay casa" : "", estado: "PENDIENTE", detecta: comoSolar ? "motivo" : "", lote_id: 60 + k }] : [],
      deuda, padron: enCurso ? "vigente" : deuda ? `${mes}-02` : "", aumento: deuda && anterior ? Math.round((deuda.total - anterior.total) * 100) / 100 : null
    };
    if (deuda) anterior = deuda;
    return fila;
  });
  const sin = ciclos.filter((ciclo) => ciclo.estado === "SOBRANTE");
  const conDeuda = ciclos.filter((ciclo) => ciclo.deuda);
  const punto = solar.campo[0];
  return {
    solar, ciclos,
    resumen: { ciclos: ciclos.length, sin_entregar: sin.length, como_solar: ciclos.filter((c) => c.documentos.some((d) => d.detecta)).length, tecnicos: [...new Set(sin.map((c) => c.tecnico))],
      deuda_inicial: conDeuda[0]?.deuda || null, deuda_final: conDeuda.at(-1)?.deuda || null, crecimiento: conDeuda.length > 1 ? Math.round((conDeuda.at(-1).deuda.total - conDeuda[0].deuda.total) * 100) / 100 : null },
    ubicacion: punto ? { lat: punto.latitude, lng: punto.longitude, fuente: "campo", aproximada: false } : { lat: 13.3021, lng: -87.1893, fuente: "sig_lote", aproximada: true, predio: solar.clave.split("-").slice(0, 3).join("-") },
    padron: { copias: 9, primera: "2026-03-02", sin_copia: 1 }, generado: new Date().toISOString()
  };
};

window.__registro = { descartes: 0, otras: [] };
const respuesta = (cuerpo) => new Response(JSON.stringify(cuerpo), { status: 200, headers: { "Content-Type": "application/json" } });
const apiFetch = async (ruta = "", opciones = {}) => {
  await new Promise((resolve) => window.setTimeout(resolve, 120));
  const [camino, consulta = ""] = String(ruta).split("?");
  if (camino === "/entregas/config") return respuesta({ ...config, exclusiones });
  if (camino === "/entregas/solares/ficha") {
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    return respuesta(fichaSolarMock(new URLSearchParams(consulta).get("llave")));
  }
  if (camino.startsWith("/entregas/solares")) return respuesta(solaresApi(opciones.method || "GET", camino, opciones.body));
  if (camino.startsWith("/entregas/exclusiones")) return respuesta(exclusionesApi(opciones.method || "GET", camino, opciones.body));
  if (camino === "/entregas/descartes") {
    window.__registro.descartes += 1;
    return respuesta(descartes(new URLSearchParams(consulta).get("fecha") || HOY));
  }
  window.__registro.otras.push(camino);
  if (camino === "/entregas/resumen") return respuesta({ periodo: { fecha_inicio: "2026-10-26", fecha_fin: "2026-11-01" }, por_dia: [], totales: {} });
  if (camino === "/entregas/personal") return respuesta([]);
  // Detalle de un lote cerrado con sus sobrantes, para probar el acta impresa:
  // abre `qa-descartes.html#entregas/lotes?lote=141`.
  const lote = camino.match(/^\/entregas\/lotes\/(\d+)$/);
  if (lote) {
    const delLote = items.slice(0, 18).map((item) => ({ ...item, lote_id: Number(lote[1]), saldo: { encontrado: true, total: 1520.5, capital: 980, mora: 540.5 } }));
    return respuesta({
      id: Number(lote[1]), estado: "CERRADO", fecha: "2026-10-27", tipo_documento: "FACTURA", barrio_nombre: "Bo. de Prueba", responsable_nombre: "Técnico Prueba Uno",
      total_asignadas: 240, total_entregadas: 222, total_sobrantes: delLote.length, closed_by_nombre: "Técnico Prueba Uno", closed_at: "2026-10-27T22:10:00Z",
      no_entregadas: delLote, saldo_sobrantes: { total: 27369, capital: 17640, mora: 9729, total_pendiente: 27369, con_saldo: 18, cuentas: 18, sin_padron: 0 }
    });
  }
  const documento = camino.match(/^\/entregas\/no-entregadas\/(\d+)$/);
  if (documento) return respuesta({ ...items.find((item) => item.id === Number(documento[1])), intentos: [], avisos: [] });
  return respuesta({ items: [], total: 0 });
};

if (!location.hash) location.hash = "#entregas/descartes";
const raiz = ReactDOM.createRoot(document.getElementById("root"));
const dibujar = () => raiz.render(<EntregasPage apiFetch={apiFetch} session={{ user: { id: 1, role: "admin", full_name: "Administración de prueba" } }} showAlert={(mensaje) => console.log("[aviso]", mensaje)} navigate={(vista, datos) => { window.__navegacion = { vista, datos }; }} />);
window.__redibujar = dibujar;
dibujar();
