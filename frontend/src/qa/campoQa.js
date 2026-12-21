// Datos de mentira del trabajo de campo para los bancos: "Mi día" y Reclamos del técnico
// comparten los mismos reclamos, así que responder uno en Reclamos se ve al volver.
// Ningún nombre ni clave es del padrón (claves 99-…). Parámetros de la página:
//   ?sin=1 sin nada pendiente · ?falla=inspecciones un área que no carga · ?lote=1 lote de ayer · ?pocos=1 ningún reclamo respondido
//   ?podio=1 otros ya terminaron sus barrios · ?podio=yo también quien mira · ?podio=camino solo uno terminó · ?sinsenal=1 abre sin red · ?suelto=1 usuario sin ficha de personal · ?previa=1 "Ver como técnico" · window.__sinSenal = true simula quedarse sin red.
const parametros = new URLSearchParams(window.location.search);
if (parametros.get("sinsenal")) window.__sinSenal = true;
const sin = parametros.get("sin") === "1" || parametros.get("vacio") === "1";
const previa = parametros.get("previa") === "1" || parametros.get("rol") === "vista";
const dia = (desfase = 0) => new Date(Date.now() - 6 * 3600000 + desfase * 86400000).toISOString().slice(0, 10);
const hace = (dias, horas = 2) => new Date(Date.now() - dias * 86400000 - horas * 60000).toISOString();
const YO = { id: 2, nombre: "Técnico Prueba Dos" };
const OTRA = { id: 3, nombre: "Técnica Prueba Tres" };

const fila = (id, nombre, responsable, dias, extra = {}) => ({
  id, estado: "SIN_RESPUESTA", abonado_nombre: nombre, clave_catastral: `99-0${id % 9}-001-0${id % 7}`, numero_abonado: String(20000 + id),
  barrio_nombre: ["Colonia Ficticia", "Barrio de Prueba Norte", "Barrio Ejemplo Sur"][id % 3], motivo_etiqueta: "No le llegó", cantidad: 1, tipo_documento: "FACTURA",
  detalle: "", responsable, responsable_origen: "LOTE", lote: { id: 40, fecha: dia(-dias - 2) }, created_at: hace(dias), created_by_nombre: "Oficina de prueba", mio: responsable.id === YO.id, ...extra
});
const respondido = (id, nombre, dias) => fila(id, nombre, YO, dias + 2, { estado: "RESPONDIDO", respuesta: "La dejé con un vecino. Casa de la par, portón verde (texto de prueba).", respondido_por_nombre: YO.nombre, respondido_en: hace(dias) });
const reclamos = sin ? [respondido(301, "ABONADO DE PRUEBA SIETE", 1)] : [
  fila(201, "ABONADA DE PRUEBA UNO", YO, 8, { detalle: "LE ESTÁ LLEGANDO LA FACTURA CADA DOS MESES. DICE QUE EL MES PASADO NO LE DEJARON NADA (TEXTO DE PRUEBA)." }),
  fila(202, "ABONADO DE PRUEBA DOS CON UN NOMBRE BASTANTE LARGO", YO, 2, { motivo_etiqueta: "Llegó a otra casa" }),
  fila(203, "ABONADA DE PRUEBA TRES", YO, 0, { cantidad: 2, tipo_documento: "NOTA_COBRO", detalle: "La nota llegó a nombre del dueño anterior (texto de prueba)." }),
  fila(204, "ABONADO DE PRUEBA CUATRO", OTRA, 5),
  fila(205, "ABONADA DE PRUEBA CINCO", OTRA, 1),
  ...(parametros.get("pocos") ? [] : [1, 2, 3, 5, 6, 7]).map((dias, indice) => respondido(301 + indice, `ABONADO DE PRUEBA ${["SIETE", "OCHO", "NUEVE", "DIEZ", "ONCE", "DOCE"][indice]}`, dias))
];
const pendientes = (mio) => reclamos.filter((item) => item.estado === "SIN_RESPUESTA" && (mio == null || item.mio === mio));
const dias = (iso) => Math.floor((Date.now() - new Date(iso)) / 86400000);
const VACIA = { pendientes: 0, items: [] };

const miDia = (tecnico) => {
  const mios = pendientes(true);
  const manana = dia(1);
  const datos = {
    hoy: dia(), tecnico: tecnico === "5" ? { id: 5, nombre: "Técnica Prueba Cinco", role: "operator" } : { id: YO.id, nombre: YO.nombre, role: "operator" },
    tecnicos: previa ? [{ id: 2, nombre: YO.nombre }, { id: 5, nombre: "Técnica Prueba Cinco" }] : null, vinculado: !parametros.get("suelto"), fallas: [],
    reclamos: { pendientes: mios.length, respondidos_ciclo: reclamos.filter((item) => item.mio && item.estado === "RESPONDIDO").length, equipo: pendientes(false).length, mas_antiguo_dias: mios.length ? dias(mios[0].created_at) : 0,
      items: mios.slice(0, 3).map((item) => ({ id: item.id, abonado_nombre: item.abonado_nombre, numero_abonado: item.numero_abonado, clave_catastral: item.clave_catastral, barrio: item.barrio_nombre, motivo: item.motivo_etiqueta, dias: dias(item.created_at) })) },
    entregas: sin ? { ...VACIA, documentos: 0, plan_hoy: [], plan_manana: { fecha: manana, barrios: [{ codigo: "98", nombre: "Barrio de Prueba Norte" }] }, barrios_reparto: 4 }
      : { pendientes: 1, documentos: 214, items: [{ id: 31, barrio: "Barrio Ejemplo Sur", documentos: 214, tipo: "FACTURA", fecha: dia(), dias: parametros.get("lote") ? 1 : 0 }], plan_hoy: [], plan_manana: { fecha: manana, barrios: [] }, barrios_reparto: 4 },
    inspecciones: sin ? { ...VACIA, asignadas: 0, en_proceso: 0, seguimiento: 0 } : { pendientes: 5, asignadas: 3, en_proceso: 1, seguimiento: 1, items: [
      { id: 8, numero: "INS-2026-0008", motivo: "Verificar conexión de agua", barrio: "Colonia Ficticia", clave_catastral: "99-01-001-04", estado: "EN_PROCESO", seguimiento: "", dias: 6 },
      { id: 12, numero: "INS-2026-0012", motivo: "Fuga en la acera", barrio: "Barrio de Prueba Norte", clave_catastral: "99-03-002-01", estado: "SEGUIMIENTO", seguimiento: dia(), dias: 2 },
      { id: 14, numero: "INS-2026-0014", motivo: "Solar sin construcción con servicio activo", barrio: "Barrio Ejemplo Sur", clave_catastral: "99-05-001-09", estado: "ASIGNADA", seguimiento: "", dias: 0 }] },
    clandestinos: sin ? { ...VACIA, total: 12, barrios_pendientes: 0 } : { pendientes: 11, total: 21, barrios_pendientes: 2, items: [{ barrio: "Colonia Ficticia", total: 8 }, { barrio: "Barrio de Prueba Norte", total: 3 }] },
    hecho: sin ? { reclamos: 1, inspecciones: 2, facturas: 180, puntos: 0, candidatos: 0 } : { reclamos: reclamos.filter((item) => item.hoy).length, inspecciones: 1, facturas: 0, puntos: 14, candidatos: 2 }
  };
  const podio = parametros.get("podio");
  if (podio) {
    const termino = (nombre, lugar, propio = false) => ({ nombre, lugar, barrios: 9 - lugar, completado_en: hace(5 - lugar), propio });
    const primeros = [termino("Técnica Prueba Tres", 1), podio === "yo" ? termino(YO.nombre, 2, true) : termino("Técnico Prueba Cuatro Con Nombre Largo", 2), termino("Técnica Prueba Cinco", 3)];
    if (podio === "camino") primeros.slice(1).forEach((fila, i) => Object.assign(fila, { completado_en: null, terminados: fila.barrios - 1 - i }));
    const nombres = ["Colonia Ficticia", "Barrio de Prueba Norte", "Barrio Ejemplo Sur", "Residencial de Prueba Las Palmas Segunda Etapa", "Colonia Muestra", "Barrio Simulado", "Col. Demo", "Bo. Ensayo"];
    primeros.forEach((fila, i) => {
      const filas = nombres.slice(0, fila.terminados ?? fila.barrios).map((nombre, n) => ({ nombre, jornadas: n ? 1 : 2, documentos: 320 - n * 34 - i * 7, minutos: i === 1 && n === 3 ? null : 290 - n * 31 + (n % 3) * 26 }));
      const [t, d] = [filas.reduce((s, f) => s + (f.minutos || 0), 0), filas.reduce((s, f) => s + f.documentos, 0)];
      fila.tiempos = { minutos: i === 1 ? null : t, documentos: d, efectividad: 97 - i, barrios: filas.map((f) => ({ ...f, parte_tiempo: f.minutos == null ? null : Math.round(f.minutos / t * 100), parte_documentos: Math.round(f.documentos / d * 100) })) };
    });
    datos.completados = { primeros, propio: primeros.find((fila) => fila.propio) || null };
  }
  const falla = parametros.get("falla");
  if (falla) { datos[falla] = null; datos.fallas = [falla]; }
  return datos;
};

const responde = (cuerpo, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json" } });

// Responde /mi-dia y /entregas/reclamos…; undefined para lo demás.
export const responderCampo = (ruta, init = {}) => {
  const [camino, consulta = ""] = String(ruta).split("?");
  if (!camino.startsWith("/mi-dia") && !camino.startsWith("/entregas/reclamos")) return undefined;
  if (window.__sinSenal) throw new TypeError("Failed to fetch");
  const query = new URLSearchParams(consulta);
  if (camino === "/mi-dia") return responde(miDia(query.get("tecnico")));
  if (camino.endsWith("/ubicaciones")) return responde({ ubicaciones: Object.fromEntries((query.get("claves") || "").split(",").map((clave) => [clave, { lat: 13.3, lng: -87.19 }])) });
  if (camino.endsWith("/sobrantes")) return responde({ sobrantes: {} });
  const respuesta = camino.match(/\/(\d+)\/respuesta$/);
  if (respuesta) {
    const item = reclamos.find((uno) => uno.id === Number(respuesta[1]));
    Object.assign(item, { estado: "RESPONDIDO", respuesta: JSON.parse(init.body).respuesta, respondido_por_nombre: YO.nombre, respondido_en: new Date().toISOString(), hoy: true });
    return responde(item);
  }
  const q = (query.get("q") || "").toLowerCase();
  const estado = query.get("estado") || "ABIERTOS";
  const items = reclamos.filter((item) => (estado === "ABIERTOS" || item.estado === estado) && (!q || JSON.stringify([item.abonado_nombre, item.clave_catastral, item.barrio_nombre]).toLowerCase().includes(q)));
  return responde({
    items, total: items.length, por_pagina: 30, tecnico: YO, motivos: [], por_tecnico: [], estado, ciclo_desde: dia(-16),
    mios: { pendientes: pendientes(true).length, respondidos: reclamos.filter((item) => item.mio && item.estado === "RESPONDIDO").length },
    resumen: { sin_respuesta: pendientes().length, respondido: reclamos.filter((item) => item.estado === "RESPONDIDO").length, cerrado_ciclo: 5, mas_antiguo_sin_respuesta: pendientes()[0]?.created_at || null },
    permisos: { registrar: false, responder: !previa, cerrar: false, archivo: false }
  });
};
