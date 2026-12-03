// Reglas y calculos puros del modulo Control de Entregas.
// Este archivo NO toca la base de datos ni Express: solo transforma datos.
// Sirve como fuente unica de verdad para validaciones, KPIs y construccion del
// snapshot semanal, y es lo que cubren las pruebas de `entregasRules.test.mjs`.

export const TIPOS_DOCUMENTO = ["FACTURA", "NOTA_COBRO"];
export const ESTADOS_LOTE = ["ABIERTO", "CERRADO", "REVISADO"];
export const ESTADOS_NO_ENTREGADA = ["PENDIENTE", "REENTREGADA", "NO_LOCALIZADA", "CANCELADA", "VENCIDA"];
export const RESULTADOS_INTENTO = ["SIN_RESPUESTA", "CASA_CERRADA", "NO_LOCALIZADO", "ENTREGADO", "OTRO"];
export const TIPOS_PERSONAL = ["TECNICO", "COBRADOR", "ENTREGA_FACTURAS", "OTRO"];
export const ESTADOS_REPORTE = ["GENERADO", "CORREGIDO", "ANULADO"];

// Estados que siguen "ocupando" un documento del lote. Una fila CANCELADA se
// descarta al comparar el detalle contra el total de sobrantes.
// Dos conjuntos distintos que antes se confundian en uno solo:
// - ACTIVOS: cuenta como no entregada del lote. Es la foto de ese dia y no puede
//   cambiar al cerrar un ciclo, o las cifras historicas de lotes ya cerrados se
//   reescribirian solas (recalcularTotalSobrantes usa este conjunto).
// - EN_SEGUIMIENTO: sigue en la cola de trabajo. Es lo unico que el cierre de
//   ciclo saca de circulacion cuando la factura nueva reemplaza a la vieja.
export const ESTADOS_NO_ENTREGADA_ACTIVOS = ["PENDIENTE", "REENTREGADA", "NO_LOCALIZADA", "VENCIDA"];
export const ESTADOS_EN_SEGUIMIENTO = ["PENDIENTE"];

export const MOTIVOS_BASE = [
  { codigo: "CASA_CERRADA", etiqueta: "Casa cerrada", requiere_observacion: false, orden: 1 },
  { codigo: "DIRECCION_NO_ENCONTRADA", etiqueta: "Dirección no encontrada", requiere_observacion: false, orden: 2 },
  { codigo: "PREDIO_DESHABITADO", etiqueta: "Predio deshabitado", requiere_observacion: false, orden: 3 },
  { codigo: "ABONADO_NO_LOCALIZADO", etiqueta: "Abonado no localizado", requiere_observacion: false, orden: 4 },
  { codigo: "DATOS_INCONSISTENTES", etiqueta: "Datos inconsistentes", requiere_observacion: false, orden: 5 },
  { codigo: "RECHAZO_RECEPCION", etiqueta: "Rechazo de recepción", requiere_observacion: false, orden: 6 },
  { codigo: "SOLAR_BALDIO", etiqueta: "Solar baldío", requiere_observacion: false, orden: 7 },
  { codigo: "OTRO", etiqueta: "Otro", requiere_observacion: true, orden: 8 }
];

export const UMBRAL_PENDIENTE_ATENCION = 3;
export const UMBRAL_PENDIENTE_CRITICO = 7;
export const UMBRAL_EFECTIVIDAD_BAJA = 85;
export const LIMITE_PENDIENTES_PRIORITARIOS = 25;

export const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const MESES = [
  "enero", "febrero", "marzo", "abril", "mayo", "junio",
  "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"
];

/* -------------------------------------------------------------------------- */
/* Fechas                                                                      */
/* -------------------------------------------------------------------------- */

// Trabajamos siempre con fechas "planas" YYYY-MM-DD para evitar corrimientos de
// zona horaria entre el navegador (America/Tegucigalpa) y MySQL.
export const toIsoDate = (value) => {
  if (!value) return "";
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  const text = String(value).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  const parsed = new Date(text);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
};

const dateFromIso = (value) => {
  const iso = toIsoDate(value);
  if (!iso) return null;
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
};

export const addDays = (value, days) => {
  const date = dateFromIso(value);
  if (!date) return "";
  date.setUTCDate(date.getUTCDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
};

export const diffInDays = (from, to) => {
  const start = dateFromIso(from);
  const end = dateFromIso(to);
  if (!start || !end) return 0;
  return Math.round((end.getTime() - start.getTime()) / 86400000);
};

// Semana operativa por defecto: lunes a viernes de la semana que contiene `reference`.
export const semanaPorDefecto = (reference = new Date()) => {
  const iso = toIsoDate(reference) || new Date().toISOString().slice(0, 10);
  const date = dateFromIso(iso);
  const weekday = date.getUTCDay(); // 0=domingo
  const offsetToMonday = weekday === 0 ? -6 : 1 - weekday;
  const inicio = addDays(iso, offsetToMonday);
  return { fecha_inicio: inicio, fecha_fin: addDays(inicio, 4) };
};

export const listarDiasDelRango = (fechaInicio, fechaFin) => {
  const inicio = toIsoDate(fechaInicio);
  const fin = toIsoDate(fechaFin);
  if (!inicio || !fin) return [];
  const total = diffInDays(inicio, fin);
  if (total < 0 || total > 366) return [];
  return Array.from({ length: total + 1 }, (_unused, index) => addDays(inicio, index));
};

export const describirSemana = (fechaInicio, fechaFin) => {
  const inicio = dateFromIso(fechaInicio);
  const fin = dateFromIso(fechaFin);
  if (!inicio || !fin) return "";
  const mesInicio = MESES[inicio.getUTCMonth()];
  const mesFin = MESES[fin.getUTCMonth()];
  const anioInicio = inicio.getUTCFullYear();
  const anioFin = fin.getUTCFullYear();

  if (anioInicio !== anioFin) {
    return `Semana del ${inicio.getUTCDate()} de ${mesInicio} de ${anioInicio} al ${fin.getUTCDate()} de ${mesFin} de ${anioFin}`;
  }
  if (mesInicio !== mesFin) {
    return `Semana del ${inicio.getUTCDate()} de ${mesInicio} al ${fin.getUTCDate()} de ${mesFin} de ${anioFin}`;
  }
  return `Semana del ${inicio.getUTCDate()} al ${fin.getUTCDate()} de ${mesFin} de ${anioFin}`;
};

/* -------------------------------------------------------------------------- */
/* Calculos base                                                               */
/* -------------------------------------------------------------------------- */

export const toEntero = (value) => {
  const numero = Number(value);
  return Number.isFinite(numero) ? Math.trunc(numero) : 0;
};

export const calcularEntregadas = ({ total_asignadas = 0, total_sobrantes = 0, estado } = {}) =>
  estado === "ABIERTO" ? 0 : Math.max(toEntero(total_asignadas) - toEntero(total_sobrantes), 0);

// efectividad = entregadas / asignadas * 100, protegida contra division entre cero.
export const calcularEfectividad = (entregadas = 0, asignadas = 0) => {
  const base = toEntero(asignadas);
  if (base <= 0) return 0;
  return Math.round((toEntero(entregadas) / base) * 10000) / 100;
};

/* -------------------------------------------------------------------------- */
/* Validaciones de lote                                                        */
/* -------------------------------------------------------------------------- */

export const validarTotalAsignado = (value) => {
  const total = Number(value);
  if (typeof value === "boolean" || !Number.isSafeInteger(total) || total <= 0 || total > 4294967295) throw fail("El total asignado debe ser un número entero mayor que cero.");
  return total;
};

export const validarSobrantes = (sobrantes, asignadas) => {
  const total = Number(sobrantes);
  const base = toEntero(asignadas);
  if (!Number.isFinite(Number(sobrantes)) || String(sobrantes ?? "").trim() === "") {
    throw fail("Debes registrar el total de sobrantes para cerrar el lote.");
  }
  if (typeof sobrantes === "boolean" || !Number.isSafeInteger(total)) throw fail("Los sobrantes deben ser un número entero.");
  if (total < 0) throw fail("Los sobrantes no pueden ser negativos.");
  if (total > base) throw fail(`Los sobrantes (${total}) no pueden superar las asignadas (${base}).`);
  return total;
};

export const contarNoEntregadasActivas = (detalle = []) =>
  detalle.filter((item) => ESTADOS_NO_ENTREGADA_ACTIVOS.includes(String(item?.estado || "PENDIENTE"))).length;

// Regla critica: el detalle identificado debe cuadrar con el total de sobrantes.
export const validarConsistenciaDetalle = ({ total_sobrantes = 0, detalle = [] } = {}) => {
  const sobrantes = toEntero(total_sobrantes);
  const identificadas = contarNoEntregadasActivas(detalle);
  const diferencia = sobrantes - identificadas;

  if (diferencia !== 0) {
    throw fail(
      diferencia > 0
        ? `Faltan ${diferencia} documento(s) por identificar: declaraste ${sobrantes} sobrantes y registraste ${identificadas}.`
        : `Identificaste ${identificadas} documentos pero solo declaraste ${sobrantes} sobrantes. Corrige la diferencia de ${Math.abs(diferencia)}.`
    );
  }

  return { sobrantes, identificadas, diferencia };
};

// Regla critica: solo se capturan documentos no entregados mientras el lote esta
// ABIERTO. Cerrado o revisado, la unica via es una correccion explicita de admin
// (que el llamador debe ademas re-cuadrar contra total_sobrantes tras insertar).
export const assertPuedeAgregarNoEntregadas = ({ estadoLote, esCorreccionAdmin = false } = {}) => {
  if (estadoLote === "ABIERTO" || esCorreccionAdmin) return;
  if (estadoLote === "REVISADO") {
    throw fail("El lote ya fue revisado y no admite cambios. Solo un administrador puede registrar una corrección explícita.");
  }
  throw fail("El lote ya fue cerrado. Solo un administrador puede registrar una corrección explícita.");
};

// Solo los lotes CERRADOS del rango consolidado pasan a REVISADO al generar (o
// corregir) un informe semanal. Uno ABIERTO se queda asi: sigue pendiente de
// cierre y aparecera en el proximo informe.
export const lotesParaRevisar = (lotes = []) =>
  lotes.filter((lote) => lote.estado === "CERRADO").map((lote) => lote.id);

export const detectarDuplicadosEnLote = (detalle = []) => {
  const vistos = new Map();
  const duplicados = [];

  detalle.forEach((item) => {
    const abonado = String(item?.numero_abonado || "").trim().toUpperCase();
    const clave = String(item?.clave_catastral || "").trim().toUpperCase();
    const llave = `${abonado}|${clave}`;
    if (!abonado && !clave) return;
    if (vistos.has(llave)) {
      duplicados.push({ numero_abonado: abonado, clave_catastral: clave });
      return;
    }
    vistos.set(llave, true);
  });

  return duplicados;
};

export const requiereObservacion = (motivo, catalogo = MOTIVOS_BASE) => {
  const encontrado = catalogo.find((item) => item.codigo === String(motivo || "").trim().toUpperCase());
  return Boolean(encontrado?.requiere_observacion);
};

export const validarMotivo = ({ motivo, observacion = "", catalogo = MOTIVOS_BASE } = {}) => {
  const codigo = String(motivo || "").trim().toUpperCase();
  const encontrado = catalogo.find((item) => item.codigo === codigo && item.activo !== 0 && item.activo !== false);
  if (!encontrado) throw fail("El motivo de no entrega no es válido.");
  if (encontrado.requiere_observacion && !String(observacion || "").trim()) {
    throw fail(`El motivo "${encontrado.etiqueta}" exige una observación.`);
  }
  return codigo;
};

/* -------------------------------------------------------------------------- */
/* Parseo de pegado masivo                                                     */
/* -------------------------------------------------------------------------- */

// Acepta filas separadas por tabulador, punto y coma, coma o 2+ espacios:
//   10245    10-20-03-04    Casa cerrada
export const parsearPegadoNoEntregadas = (texto = "", catalogo = MOTIVOS_BASE) => {
  const etiquetaANormalizada = new Map(
    catalogo.map((item) => [normalizarTexto(item.etiqueta), item.codigo])
  );
  const codigos = new Set(catalogo.map((item) => item.codigo));

  return String(texto || "")
    .split(/\r?\n/)
    .map((linea) => linea.trim())
    .filter(Boolean)
    .map((linea, index) => {
      const partes = linea.split(/\t+|\s{2,}|;|,/).map((parte) => parte.trim()).filter(Boolean);
      const [abonado = "", clave = "", motivoTexto = "", ...resto] = partes;
      const motivoDirecto = motivoTexto.toUpperCase().replace(/\s+/g, "_");
      const motivo = codigos.has(motivoDirecto)
        ? motivoDirecto
        : etiquetaANormalizada.get(normalizarTexto(motivoTexto)) || "";

      return {
        linea: index + 1,
        numero_abonado: abonado,
        clave_catastral: clave,
        motivo,
        observacion: resto.join(" ").trim()
      };
    });
};

export const normalizarTexto = (value = "") =>
  String(value)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

/* -------------------------------------------------------------------------- */
/* Agregaciones del informe                                                    */
/* -------------------------------------------------------------------------- */

const acumular = (mapa, llave, base) => {
  if (!mapa.has(llave)) mapa.set(llave, { ...base });
  return mapa.get(llave);
};

const conEfectividad = (fila) => ({
  ...fila,
  efectividad: calcularEfectividad(fila.entregadas, fila.asignadas)
});

export const agruparPorResponsable = (lotes = [], noEntregadas = []) => {
  const mapa = new Map();

  lotes.forEach((lote) => {
    const fila = acumular(mapa, String(lote.responsable_id), {
      responsable_id: lote.responsable_id,
      responsable_nombre: lote.responsable_nombre || "",
      tipo_personal: lote.tipo_personal || "",
      tipo_predominante: "",
      lotes: 0,
      asignadas: 0,
      entregadas: 0,
      sobrantes: 0,
      no_entregadas: 0,
      reentregadas: 0,
      pendientes: 0,
      _tipos: {}
    });
    fila.lotes += 1;
    fila.asignadas += toEntero(lote.total_asignadas);
    fila.sobrantes += toEntero(lote.total_sobrantes);
    fila.entregadas += calcularEntregadas(lote);
    fila._tipos[lote.tipo_documento] = (fila._tipos[lote.tipo_documento] || 0) + 1;
  });

  noEntregadas.forEach((item) => {
    const fila = mapa.get(String(item.responsable_id));
    if (!fila) return;
    fila.no_entregadas += 1;
    if (item.estado === "REENTREGADA") fila.reentregadas += 1;
    if (item.estado === "PENDIENTE") fila.pendientes += 1;
  });

  return [...mapa.values()]
    .map(({ _tipos, ...fila }) => ({
      ...conEfectividad(fila),
      tipo_predominante:
        Object.entries(_tipos).sort((left, right) => right[1] - left[1])[0]?.[0] || ""
    }))
    .sort((left, right) => right.asignadas - left.asignadas);
};

export const agruparPorBarrio = (lotes = [], noEntregadas = []) => {
  const mapa = new Map();

  lotes.forEach((lote) => {
    const llave = String(lote.barrio_codigo || lote.barrio_nombre || "");
    const fila = acumular(mapa, llave, {
      barrio_codigo: lote.barrio_codigo || "",
      barrio_nombre: lote.barrio_nombre || "Sin barrio",
      lotes: 0,
      asignadas: 0,
      entregadas: 0,
      no_entregadas: 0,
      reentregadas: 0,
      pendientes: 0
    });
    fila.lotes += 1;
    fila.asignadas += toEntero(lote.total_asignadas);
    fila.entregadas += calcularEntregadas(lote);
  });

  noEntregadas.forEach((item) => {
    const llave = String(item.barrio_codigo || item.barrio_nombre || "");
    const fila = mapa.get(llave);
    if (!fila) return;
    fila.no_entregadas += 1;
    if (item.estado === "REENTREGADA") fila.reentregadas += 1;
    if (item.estado === "PENDIENTE") fila.pendientes += 1;
  });

  return [...mapa.values()].map(conEfectividad).sort((left, right) => right.asignadas - left.asignadas);
};

export const agruparPorTipoDocumento = (lotes = [], noEntregadas = []) => {
  const mapa = new Map(
    TIPOS_DOCUMENTO.map((tipo) => [
      tipo,
      { tipo_documento: tipo, lotes: 0, asignadas: 0, entregadas: 0, no_entregadas: 0, reentregadas: 0, pendientes: 0 }
    ])
  );

  lotes.forEach((lote) => {
    const fila = mapa.get(lote.tipo_documento);
    if (!fila) return;
    fila.lotes += 1;
    fila.asignadas += toEntero(lote.total_asignadas);
    fila.entregadas += calcularEntregadas(lote);
  });

  noEntregadas.forEach((item) => {
    const fila = mapa.get(item.tipo_documento);
    if (!fila) return;
    fila.no_entregadas += 1;
    if (item.estado === "REENTREGADA") fila.reentregadas += 1;
    if (item.estado === "PENDIENTE") fila.pendientes += 1;
  });

  return [...mapa.values()].filter((fila) => fila.lotes > 0).map(conEfectividad);
};

export const agruparPorMotivo = (noEntregadas = [], catalogo = MOTIVOS_BASE) => {
  const etiquetas = new Map(catalogo.map((item) => [item.codigo, item.etiqueta]));
  const mapa = new Map();

  noEntregadas.forEach((item) => {
    const codigo = String(item.motivo || "OTRO");
    const fila = acumular(mapa, codigo, {
      motivo: codigo,
      motivo_etiqueta: etiquetas.get(codigo) || codigo,
      total: 0
    });
    fila.total += 1;
  });

  const total = noEntregadas.length;
  return [...mapa.values()]
    .map((fila) => ({ ...fila, porcentaje: total ? Math.round((fila.total / total) * 1000) / 10 : 0 }))
    .sort((left, right) => right.total - left.total);
};

export const agruparPorDia = (lotes = [], noEntregadas = [], fechaInicio, fechaFin) => {
  const dias = listarDiasDelRango(fechaInicio, fechaFin);
  const mapa = new Map(
    dias.map((fecha) => [fecha, { fecha, asignadas: 0, entregadas: 0, no_entregadas: 0, lotes: 0 }])
  );

  lotes.forEach((lote) => {
    const fila = mapa.get(toIsoDate(lote.fecha));
    if (!fila) return;
    fila.lotes += 1;
    fila.asignadas += toEntero(lote.total_asignadas);
    fila.entregadas += calcularEntregadas(lote);
  });

  noEntregadas.forEach((item) => {
    const fila = mapa.get(toIsoDate(item.fecha_lote));
    if (!fila) return;
    fila.no_entregadas += 1;
  });

  return [...mapa.values()].map(conEfectividad);
};

export const recolectarObservaciones = (lotes = []) =>
  lotes
    .filter((lote) => String(lote.observacion_responsable || "").trim())
    .map((lote) => ({
      lote_id: lote.id,
      fecha: toIsoDate(lote.fecha),
      responsable_id: lote.responsable_id,
      responsable_nombre: lote.responsable_nombre || "",
      barrio_nombre: lote.barrio_nombre || "",
      tipo_documento: lote.tipo_documento,
      texto: String(lote.observacion_responsable).trim()
    }))
    .sort((left, right) => (left.fecha < right.fecha ? -1 : left.fecha > right.fecha ? 1 : 0));

export const calcularPendientesPrioritarios = (noEntregadas = [], fechaCorte, catalogo = MOTIVOS_BASE) => {
  const etiquetas = new Map(catalogo.map((item) => [item.codigo, item.etiqueta]));

  return noEntregadas
    .filter((item) => item.estado === "PENDIENTE")
    .map((item) => ({
      id: item.id,
      numero_abonado: item.numero_abonado || "",
      clave_catastral: item.clave_catastral || "",
      barrio_nombre: item.barrio_nombre || "",
      responsable_nombre: item.responsable_nombre || "",
      tipo_documento: item.tipo_documento || "",
      motivo: item.motivo || "",
      motivo_etiqueta: etiquetas.get(item.motivo) || item.motivo || "",
      dias_pendiente: Math.max(diffInDays(item.fecha_lote, fechaCorte), 0),
      intentos: toEntero(item.intentos)
    }))
    .filter((item) => item.dias_pendiente >= UMBRAL_PENDIENTE_ATENCION || item.intentos >= 2)
    .sort((left, right) => right.dias_pendiente - left.dias_pendiente || right.intentos - left.intentos);
};

export const calcularIndicadoresAtencion = ({
  lotes = [],
  noEntregadas = [],
  porBarrio = [],
  fechaCorte
} = {}) => {
  const pendientes = noEntregadas.filter((item) => item.estado === "PENDIENTE");
  const conDias = pendientes.map((item) => Math.max(diffInDays(item.fecha_lote, fechaCorte), 0));

  return [
    {
      codigo: "PENDIENTES_MAS_3_DIAS",
      etiqueta: `Pendientes con más de ${UMBRAL_PENDIENTE_ATENCION} días`,
      total: conDias.filter((dias) => dias > UMBRAL_PENDIENTE_ATENCION).length,
      tono: "warning"
    },
    {
      codigo: "PENDIENTES_MAS_7_DIAS",
      etiqueta: `Pendientes con más de ${UMBRAL_PENDIENTE_CRITICO} días`,
      total: conDias.filter((dias) => dias > UMBRAL_PENDIENTE_CRITICO).length,
      tono: "danger"
    },
    {
      codigo: "MULTIPLES_INTENTOS",
      etiqueta: "Abonados con múltiples intentos",
      total: pendientes.filter((item) => toEntero(item.intentos) >= 2).length,
      tono: "warning"
    },
    {
      codigo: "LOTES_ABIERTOS",
      etiqueta: "Lotes sin cerrar en la semana",
      total: lotes.filter((lote) => lote.estado === "ABIERTO").length,
      tono: "info"
    },
    {
      codigo: "BARRIOS_EFECTIVIDAD_BAJA",
      etiqueta: `Barrios con efectividad menor a ${UMBRAL_EFECTIVIDAD_BAJA}%`,
      total: porBarrio.filter((fila) => fila.asignadas > 0 && fila.efectividad < UMBRAL_EFECTIVIDAD_BAJA).length,
      tono: "danger"
    }
  ];
};

export const calcularTotales = (lotes = [], noEntregadas = []) => {
  const asignadas = lotes.reduce((total, lote) => total + toEntero(lote.total_asignadas), 0);
  const sobrantes = lotes.reduce((total, lote) => total + toEntero(lote.total_sobrantes), 0);
  const entregadas = lotes.reduce((total, lote) => total + calcularEntregadas(lote), 0);

  return {
    lotes: lotes.length,
    lotes_abiertos: lotes.filter((lote) => lote.estado === "ABIERTO").length,
    lotes_cerrados: lotes.filter((lote) => lote.estado !== "ABIERTO").length,
    asignadas,
    entregadas,
    sobrantes,
    no_entregadas: noEntregadas.length,
    reentregadas: noEntregadas.filter((item) => item.estado === "REENTREGADA").length,
    pendientes: noEntregadas.filter((item) => item.estado === "PENDIENTE").length,
    no_localizadas: noEntregadas.filter((item) => item.estado === "NO_LOCALIZADA").length,
    canceladas: noEntregadas.filter((item) => item.estado === "CANCELADA").length,
    efectividad: calcularEfectividad(entregadas, asignadas)
  };
};

// Contra qué período se compara el informe. Un informe semanal de lunes a
// viernes debe medirse contra el mismo lunes a viernes de la semana pasada, no
// contra los cinco días calendario anteriores: eso caería sobre el fin de
// semana, donde no hay reparto, y haría ver cualquier semana como un salto.
// Para rangos más largos (una quincena, un mes) sí se corre el largo del rango.
export const periodoAnterior = ({ fecha_inicio, fecha_fin } = {}) => {
  const inicio = toIsoDate(fecha_inicio);
  const fin = toIsoDate(fecha_fin);
  if (!inicio || !fin) return null;
  const dias = diffInDays(inicio, fin) + 1;
  const corrimiento = dias <= 7 ? 7 : dias;
  return { fecha_inicio: addDays(inicio, -corrimiento), fecha_fin: addDays(fin, -corrimiento) };
};

/* -------------------------------------------------------------------------- */
/* Comparativo y destacados del informe                                        */
/* -------------------------------------------------------------------------- */

// Que significa "mejorar" en cada indicador: subir las entregas es bueno, subir
// los pendientes no. El informe lo usa para pintar la flecha del lado correcto.
const METRICAS_COMPARADAS = [
  { clave: "asignadas", etiqueta: "Asignadas", subirEsBueno: null, unidad: "documentos" },
  { clave: "entregadas", etiqueta: "Entregadas", subirEsBueno: true, unidad: "documentos" },
  { clave: "no_entregadas", etiqueta: "No entregadas", subirEsBueno: false, unidad: "documentos" },
  { clave: "pendientes", etiqueta: "Pendientes", subirEsBueno: false, unidad: "documentos" },
  { clave: "efectividad", etiqueta: "Efectividad", subirEsBueno: true, unidad: "puntos" }
];

const redondearUno = (valor) => Math.round((Number(valor) || 0) * 10) / 10;

// Variacion de un indicador frente al mismo indicador del periodo anterior.
// La efectividad se compara en puntos porcentuales (no en % de un %), que es
// como se lee un informe: "subio 5.2 puntos", no "subio 7.6%".
export const compararIndicador = (clave, actual, anterior) => {
  const meta = METRICAS_COMPARADAS.find((item) => item.clave === clave) || { clave, subirEsBueno: null, unidad: "documentos" };
  const valorActual = redondearUno(actual);
  const valorAnterior = redondearUno(anterior);
  const diferencia = redondearUno(valorActual - valorAnterior);
  const direccion = diferencia > 0 ? "sube" : diferencia < 0 ? "baja" : "igual";
  const variacion = meta.unidad === "puntos" || !valorAnterior
    ? null
    : redondearUno(((valorActual - valorAnterior) / valorAnterior) * 100);

  return {
    clave,
    etiqueta: meta.etiqueta || clave,
    unidad: meta.unidad,
    actual: valorActual,
    anterior: valorAnterior,
    diferencia,
    variacion,
    direccion,
    // null cuando el indicador no es "bueno" ni "malo" por si solo (asignadas).
    mejora: meta.subirEsBueno === null || diferencia === 0 ? null : diferencia > 0 === meta.subirEsBueno
  };
};

// Sin datos del periodo anterior devuelve null: el informe simplemente no dibuja
// la comparacion, en vez de inventar un cero como punto de partida.
export const compararPeriodos = ({ totales, totalesAnteriores, periodoAnterior } = {}) => {
  if (!totales || !totalesAnteriores) return null;
  return {
    periodo: {
      fecha_inicio: toIsoDate(periodoAnterior?.fecha_inicio),
      fecha_fin: toIsoDate(periodoAnterior?.fecha_fin)
    },
    con_datos: toEntero(totalesAnteriores.asignadas) > 0 || toEntero(totalesAnteriores.lotes) > 0,
    totales: totalesAnteriores,
    indicadores: METRICAS_COMPARADAS.map((meta) =>
      compararIndicador(meta.clave, totales[meta.clave], totalesAnteriores[meta.clave])
    )
  };
};

// Lecturas que un jefe busca primero y que hoy habia que deducir leyendo tablas:
// quien rindio mejor, quien necesita apoyo, que barrio se atoro y como se movio
// la semana dia a dia. Todo sale de las agrupaciones ya calculadas.
export const calcularDestacados = ({ por_responsable = [], por_barrio = [], por_dia = [], totales = {} } = {}) => {
  const responsables = por_responsable.filter((fila) => toEntero(fila.asignadas) > 0);
  const barrios = por_barrio.filter((fila) => toEntero(fila.asignadas) > 0);
  const dias = por_dia.filter((fila) => toEntero(fila.asignadas) > 0);
  const porEfectividad = (lista) => [...lista].sort((left, right) => right.efectividad - left.efectividad);

  const responsablesOrdenados = porEfectividad(responsables);
  const diasOrdenados = porEfectividad(dias);
  const barriosPorPendiente = [...barrios].sort(
    (left, right) => right.pendientes - left.pendientes || left.efectividad - right.efectividad
  );
  const pendientesTotales = toEntero(totales.pendientes);
  const barrioConcentrado = barriosPorPendiente[0];

  return {
    mejor_responsable: responsablesOrdenados[0] || null,
    responsable_a_reforzar: responsablesOrdenados.length > 1 ? responsablesOrdenados[responsablesOrdenados.length - 1] : null,
    mejor_dia: diasOrdenados[0] || null,
    dia_mas_bajo: diasOrdenados.length > 1 ? diasOrdenados[diasOrdenados.length - 1] : null,
    barrio_critico: barrios.length
      ? [...barrios].sort((left, right) => left.efectividad - right.efectividad)[0]
      : null,
    concentracion_pendientes:
      barrioConcentrado && pendientesTotales > 0 && toEntero(barrioConcentrado.pendientes) > 0
        ? {
          barrio_nombre: barrioConcentrado.barrio_nombre,
          pendientes: toEntero(barrioConcentrado.pendientes),
          porcentaje: redondearUno((toEntero(barrioConcentrado.pendientes) / pendientesTotales) * 100)
        }
        : null,
    barrios_bajo_umbral: barrios.filter((fila) => fila.efectividad < UMBRAL_EFECTIVIDAD_BAJA).length,
    dias_trabajados: dias.length
  };
};

// Un lote ABIERTO todavia puede recibir documentos, asi que sus sobrantes no
// son definitivos. CERRADO ya cuadro contra total_sobrantes, y REVISADO es un
// CERRADO que ademas entro en un informe: los dos cuentan como lote cerrado.
export const ESTADOS_LOTE_CERRADO = ["CERRADO", "REVISADO"];

export const esLoteCerrado = (estado = "") => ESTADOS_LOTE_CERRADO.includes(String(estado || "").toUpperCase());

// Los sobrantes de los lotes cerrados del periodo, uno por documento, con el
// nombre de la persona al frente: es la lista que se anexa al informe y la que
// arma el acta consolidada.
export const listarSobrantesDeLotesCerrados = (noEntregadas = [], catalogoMotivos = MOTIVOS_BASE) => {
  const etiqueta = new Map((catalogoMotivos || []).map((item) => [item.codigo, item.etiqueta]));
  return (noEntregadas || [])
    .filter((item) => esLoteCerrado(item?.lote_estado))
    .map((item) => ({
      id: item.id,
      lote_id: item.lote_id,
      fecha_lote: toIsoDate(item.fecha_lote),
      abonado_nombre: item.abonado_nombre || "",
      numero_abonado: item.numero_abonado || "",
      clave_catastral: item.clave_catastral || "",
      motivo: item.motivo || "",
      motivo_etiqueta: etiqueta.get(item.motivo) || String(item.motivo || "").replaceAll("_", " "),
      estado: item.estado || "PENDIENTE",
      observacion: item.observacion || "",
      tipo_documento: item.tipo_documento || "",
      barrio_codigo: item.barrio_codigo || "",
      barrio_nombre: item.barrio_nombre || "",
      responsable_id: item.responsable_id ?? null,
      responsable_nombre: item.responsable_nombre || "",
      intentos: toEntero(item.intentos)
    }))
    .sort((a, b) =>
      String(a.fecha_lote).localeCompare(String(b.fecha_lote)) ||
      toEntero(a.lote_id) - toEntero(b.lote_id) ||
      // Un documento sin nombre capturado va al final de su lote: arriba se
      // leen las personas identificadas, que son las que se buscan en el acta.
      (a.abonado_nombre ? 0 : 1) - (b.abonado_nombre ? 0 : 1) ||
      a.abonado_nombre.localeCompare(b.abonado_nombre, "es") ||
      toEntero(a.id) - toEntero(b.id)
    );
};

// El acta se lee lote por lote, con su responsable y su barrio en la cabecera.
export const agruparSobrantesPorLote = (sobrantes = [], lotes = []) => {
  const datosLote = new Map((lotes || []).map((lote) => [toEntero(lote.id), lote]));
  const grupos = new Map();
  for (const doc of sobrantes) {
    const clave = toEntero(doc.lote_id);
    if (!grupos.has(clave)) {
      const lote = datosLote.get(clave) || {};
      grupos.set(clave, {
        lote_id: clave,
        fecha: doc.fecha_lote,
        estado: lote.estado || "CERRADO",
        tipo_documento: doc.tipo_documento || lote.tipo_documento || "",
        barrio_codigo: doc.barrio_codigo || lote.barrio_codigo || "",
        barrio_nombre: doc.barrio_nombre || lote.barrio_nombre || "",
        responsable_nombre: doc.responsable_nombre || lote.responsable_nombre || "",
        total_sobrantes_declarados: toEntero(lote.total_sobrantes),
        documentos: []
      });
    }
    grupos.get(clave).documentos.push(doc);
  }
  return [...grupos.values()].sort((a, b) =>
    String(a.fecha).localeCompare(String(b.fecha)) || a.lote_id - b.lote_id
  );
};

/* -------------------------------------------------------------------------- */
/* Snapshot semanal                                                            */
/* -------------------------------------------------------------------------- */

// v2 agrega `comparativo` (periodo anterior de igual longitud) y `destacados`.
// Los informes archivados con v1 no los traen: quien los lea debe tolerar su
// ausencia en vez de recalcularlos, porque un snapshot no se reescribe.
export const SNAPSHOT_VERSION = 2;

// Construye la "foto cerrada" de la semana. Guarda nombres ademas de IDs para que
// un cambio posterior de responsable o barrio no altere el historico.
export const construirSnapshotSemanal = ({
  fecha_inicio,
  fecha_fin,
  tipo_documento = "",
  lotes = [],
  noEntregadas = [],
  catalogoMotivos = MOTIVOS_BASE,
  generado_por = null,
  generado_por_nombre = "",
  generado_en = "",
  incluir_anexo_pendientes = false,
  incluir_anexo_sobrantes = false,
  lotes_anteriores = null,
  no_entregadas_anteriores = null,
  periodo_anterior = null
} = {}) => {
  const fechaCorte = toIsoDate(fecha_fin);
  const totales = calcularTotales(lotes, noEntregadas);
  const por_barrio = agruparPorBarrio(lotes, noEntregadas);
  const por_responsable = agruparPorResponsable(lotes, noEntregadas);
  const por_dia = agruparPorDia(lotes, noEntregadas, fecha_inicio, fecha_fin);
  const pendientesPrioritarios = calcularPendientesPrioritarios(noEntregadas, fechaCorte, catalogoMotivos);
  const sobrantesCerrados = listarSobrantesDeLotesCerrados(noEntregadas, catalogoMotivos);
  const comparativo = Array.isArray(lotes_anteriores)
    ? compararPeriodos({
      totales,
      totalesAnteriores: calcularTotales(lotes_anteriores, no_entregadas_anteriores || []),
      periodoAnterior: periodo_anterior
    })
    : null;

  return {
    snapshot_version: SNAPSHOT_VERSION,
    periodo: {
      fecha_inicio: toIsoDate(fecha_inicio),
      fecha_fin: fechaCorte,
      etiqueta: describirSemana(fecha_inicio, fecha_fin),
      tipo_documento: tipo_documento || "TODOS"
    },
    generacion: {
      generado_por,
      generado_por_nombre,
      generado_en: generado_en || new Date().toISOString()
    },
    totales,
    comparativo,
    destacados: calcularDestacados({ por_responsable, por_barrio, por_dia, totales }),
    por_tipo_documento: agruparPorTipoDocumento(lotes, noEntregadas),
    por_responsable,
    por_barrio,
    por_motivo: agruparPorMotivo(noEntregadas, catalogoMotivos),
    por_dia,
    observaciones: recolectarObservaciones(lotes),
    indicadores_atencion: calcularIndicadoresAtencion({
      lotes,
      noEntregadas,
      porBarrio: por_barrio,
      fechaCorte
    }),
    pendientes_prioritarios: pendientesPrioritarios.slice(0, LIMITE_PENDIENTES_PRIORITARIOS),
    anexo_pendientes: incluir_anexo_pendientes ? pendientesPrioritarios : [],
    pendientes_prioritarios_omitidos: Math.max(pendientesPrioritarios.length - LIMITE_PENDIENTES_PRIORITARIOS, 0),
    // El resumen viaja siempre (es barato y el informe cita el total aunque no
    // se anexe el detalle); la lista completa solo si la pidieron.
    sobrantes_resumen: {
      documentos: sobrantesCerrados.length,
      lotes: new Set(sobrantesCerrados.map((item) => item.lote_id)).size,
      personas: new Set(sobrantesCerrados.map((item) => item.numero_abonado || item.clave_catastral || `#${item.id}`)).size
    },
    anexo_sobrantes: incluir_anexo_sobrantes ? sobrantesCerrados : []
  };
};

// Una correccion nunca sobrescribe: crea una version nueva encadenada al original.
export const construirCorreccion = (reporteOrigen = {}) => {
  if (!reporteOrigen?.id) throw fail("No se encontró el informe original.", 404);
  if (reporteOrigen.estado === "ANULADO") throw fail("Un informe anulado no puede corregirse.");

  return {
    version: toEntero(reporteOrigen.version || 1) + 1,
    reporte_origen_id: toEntero(reporteOrigen.reporte_origen_id) || toEntero(reporteOrigen.id),
    estado: "CORREGIDO"
  };
};

export const etiquetarVersion = (reporte = {}) =>
  toEntero(reporte.version) > 1 ? `Versión ${reporte.version} - corregida` : "Versión 1";

/* -------------------------------------------------------------------------- */
/* Control de descartes                                                        */
/* -------------------------------------------------------------------------- */

const cortesOrdenados = (cortes = []) => [...new Set(cortes.map(toIsoDate).filter(Boolean))].sort();

// Ciclo de facturacion al que pertenece una fecha de lote. El corte cubre hasta
// su fecha inclusive, asi que un lote del mismo dia del corte es del ciclo viejo.
export const cicloDeFecha = (fecha, cortes = [], hoy = fecha) => {
  const ordenados = cortesOrdenados(cortes);
  const previos = ordenados.filter((corte) => corte < fecha);
  const corteAnterior = previos[previos.length - 1] || "";
  const corteSiguiente = ordenados.find((corte) => corte >= fecha) || "";
  return {
    fecha_inicio: corteAnterior ? addDays(corteAnterior, 1) : "",
    fecha_fin: corteSiguiente || hoy,
    corte_anterior: corteAnterior,
    cerrado: Boolean(corteSiguiente)
  };
};

const llaveAbonado = (valor) => String(valor || "").trim().toUpperCase();
const masReciente = (a, b) => (a.fecha_lote === b.fecha_lote ? toEntero(b.id) - toEntero(a.id) : a.fecha_lote < b.fecha_lote ? 1 : -1);

const resumirDescarte = (item) => ({
  id: toEntero(item.id),
  lote_id: toEntero(item.lote_id),
  numero_abonado: item.numero_abonado || "",
  clave_catastral: item.clave_catastral || "",
  abonado_nombre: item.abonado_nombre || "",
  motivo: item.motivo,
  observacion: item.observacion || "",
  estado: item.estado,
  fecha_lote: toIsoDate(item.fecha_lote),
  tipo_documento: item.tipo_documento,
  barrio_codigo: item.barrio_codigo || "",
  barrio_nombre: item.barrio_nombre || "",
  responsable_id: toEntero(item.responsable_id) || null,
  responsable_nombre: item.responsable_nombre || ""
});

// Arma la vista del administrador: lo que quedo sin entregar cada dia del ciclo y
// los abonados "repetidos", que ya habian quedado sin entregar en un ciclo de
// facturacion anterior. Un documento anterior coincide por numero de abonado o
// por clave catastral; los CANCELADOS (registrados por error) no deben llegar aqui.
export const armarControlDescartes = ({ fecha, ciclo, cortes = [], documentos = [], anteriores = [] } = {}) => {
  const ordenados = cortesOrdenados(cortes);
  const numeroDeCiclo = (dia) => ordenados.filter((corte) => corte < dia).length;
  const porNumero = new Map();
  const porClave = new Map();
  const indexar = (mapa, llave, item) => {
    if (!llave) return;
    if (!mapa.has(llave)) mapa.set(llave, []);
    mapa.get(llave).push(item);
  };
  anteriores.map(resumirDescarte).forEach((item) => {
    indexar(porNumero, llaveAbonado(item.numero_abonado), item);
    indexar(porClave, llaveAbonado(item.clave_catastral), item);
  });
  const anterioresDe = (documento) => {
    const unicos = new Map();
    [...(porNumero.get(llaveAbonado(documento.numero_abonado)) || []), ...(porClave.get(llaveAbonado(documento.clave_catastral)) || [])]
      .forEach((item) => unicos.set(item.id, item));
    return [...unicos.values()].sort(masReciente);
  };
  const contarCiclos = (lista) => new Set(lista.map((item) => numeroDeCiclo(item.fecha_lote))).size;

  const items = documentos.map(resumirDescarte).map((documento) => {
    const previos = anterioresDe(documento);
    return { ...documento, repetido: previos.length > 0, ciclos_anteriores: contarCiclos(previos), anteriores: previos };
  });

  const porDia = new Map();
  items.forEach((item) => {
    const dia = porDia.get(item.fecha_lote) || { fecha: item.fecha_lote, documentos: 0, repetidos: 0, lotes: new Set() };
    dia.documentos += 1;
    dia.repetidos += item.repetido ? 1 : 0;
    dia.lotes.add(item.lote_id);
    porDia.set(item.fecha_lote, dia);
  });
  const dias = [...porDia.values()]
    .map((dia) => ({ ...dia, lotes: dia.lotes.size }))
    .sort((a, b) => (a.fecha < b.fecha ? 1 : -1));

  const grupos = new Map();
  items.filter((item) => item.repetido).forEach((item) => {
    const llave = llaveAbonado(item.numero_abonado) || `CLAVE:${llaveAbonado(item.clave_catastral)}`;
    const grupo = grupos.get(llave) || { llave, ciclo_actual: [], anteriores: new Map() };
    grupo.ciclo_actual.push(item);
    item.anteriores.forEach((previo) => grupo.anteriores.set(previo.id, previo));
    grupos.set(llave, grupo);
  });
  const repetidos = [...grupos.values()].map((grupo) => {
    const actuales = grupo.ciclo_actual.sort(masReciente);
    const previos = [...grupo.anteriores.values()].sort(masReciente);
    const ultimo = actuales[0];
    return {
      llave: grupo.llave,
      numero_abonado: ultimo.numero_abonado,
      clave_catastral: ultimo.clave_catastral || previos.find((item) => item.clave_catastral)?.clave_catastral || "",
      abonado_nombre: ultimo.abonado_nombre || previos.find((item) => item.abonado_nombre)?.abonado_nombre || "",
      barrio_nombre: ultimo.barrio_nombre,
      responsable_nombre: ultimo.responsable_nombre,
      ultima_fecha: ultimo.fecha_lote,
      ciclos_anteriores: contarCiclos(previos),
      ciclo_actual: actuales.map(({ anteriores: _omitido, ...resto }) => resto),
      anteriores: previos
    };
  }).sort((a, b) =>
    b.ciclos_anteriores - a.ciclos_anteriores
    || (b.anteriores.length + b.ciclo_actual.length) - (a.anteriores.length + a.ciclo_actual.length)
    || (a.ultima_fecha < b.ultima_fecha ? 1 : a.ultima_fecha > b.ultima_fecha ? -1 : 0));

  // Del dia mas reciente al mas viejo y, dentro de cada dia, los repetidos primero.
  const repetidosPrimero = (a, b) => Number(b.repetido) - Number(a.repetido) || toEntero(a.id) - toEntero(b.id);
  const delCiclo = [...items].sort((a, b) => (a.fecha_lote === b.fecha_lote ? repetidosPrimero(a, b) : a.fecha_lote < b.fecha_lote ? 1 : -1));
  const delDia = delCiclo.filter((item) => item.fecha_lote === fecha);

  return {
    fecha,
    ciclo,
    resumen: {
      documentos: items.length,
      documentos_repetidos: items.filter((item) => item.repetido).length,
      abonados_repetidos: repetidos.length,
      documentos_dia: delDia.length,
      repetidos_dia: delDia.filter((item) => item.repetido).length
    },
    dias,
    dia: { fecha, items: delDia },
    // Todo lo del ciclo: la pantalla filtra por dia, barrio, tecnico y abonado sin
    // volver a pedirlo.
    items: delCiclo,
    repetidos
  };
};

/* -------------------------------------------------------------------------- */
/* Avance del mes por barrio                                                   */
/* -------------------------------------------------------------------------- */

// Ciclo al que pertenece una fecha: el primer corte en o después de ella. Antes del
// primer corte (o sin cortes, o si el corte queda a más de 45 días) cuenta el mes
// calendario. `cortes` llega ordenado de forma ascendente.
const claveDeCiclo = (fecha, cortes) => {
  const indice = cortes.findIndex((corte) => corte >= fecha);
  if (indice >= 0 && (indice > 0 || diffInDays(fecha, cortes[indice]) <= 45)) return cortes[indice];
  return fecha.slice(0, 7);
};

export const CICLOS_DE_CARGA = 3;

// Carga histórica por barrio: documentos asignados en cada ciclo anterior (el más
// reciente primero) y su promedio en los últimos CICLOS_DE_CARGA ciclos con entrega.
// `historial` son filas { barrio_codigo, fecha, documentos } (una por barrio y día).
export const armarCargaHistorica = ({ historial = [], cortes = [] } = {}) => {
  const ordenados = cortes.map(toIsoDate).filter(Boolean).sort();
  const porBarrio = new Map();
  for (const fila of historial) {
    const codigo = String(fila.barrio_codigo || "").trim();
    const fecha = toIsoDate(fila.fecha);
    if (!codigo || !fecha || toEntero(fila.documentos) <= 0) continue;
    const ciclos = porBarrio.get(codigo) || new Map();
    const clave = claveDeCiclo(fecha, ordenados);
    const ciclo = ciclos.get(clave) || { documentos: 0, jornadas: new Set() };
    ciclo.documentos += toEntero(fila.documentos);
    ciclo.jornadas.add(fecha);
    ciclos.set(clave, ciclo);
    porBarrio.set(codigo, ciclos);
  }
  const carga = new Map();
  for (const [codigo, ciclos] of porBarrio) {
    const recientes = [...ciclos.entries()]
      .sort(([a], [b]) => b.localeCompare(a))
      .slice(0, CICLOS_DE_CARGA)
      .map(([, ciclo]) => ciclo);
    if (!recientes.length) continue;
    const promedio = (campo) => recientes.reduce((suma, ciclo) => suma + campo(ciclo), 0) / recientes.length;
    carga.set(codigo, {
      documentos: Math.round(promedio((ciclo) => ciclo.documentos)),
      ultimo: recientes[0].documentos,
      ciclos: recientes.length,
      jornadas: Math.round(promedio((ciclo) => ciclo.jornadas.size) * 10) / 10,
      fuente: "historial"
    });
  }
  return carga;
};

// Ritmo de cada técnico: documentos que reparte en una jornada de trabajo (sumando
// todos sus lotes cerrados del día). `jornadas` son filas { responsable_id, fecha,
// documentos, barrios }.
export const armarRitmoTecnicos = (jornadas = []) => {
  const porTecnico = new Map();
  for (const fila of jornadas) {
    const id = toEntero(fila.responsable_id);
    const documentos = toEntero(fila.documentos);
    if (!id || documentos <= 0) continue;
    const lista = porTecnico.get(id) || [];
    lista.push({ documentos, barrios: toEntero(fila.barrios) });
    porTecnico.set(id, lista);
  }
  return [...porTecnico.entries()].map(([id, lista]) => ({
    responsable_id: id,
    jornadas: lista.length,
    documentos_por_jornada: Math.round(lista.reduce((suma, dia) => suma + dia.documentos, 0) / lista.length),
    maximo_jornada: Math.max(...lista.map((dia) => dia.documentos)),
    barrios_por_jornada: Math.round((lista.reduce((suma, dia) => suma + dia.barrios, 0) / lista.length) * 10) / 10
  }));
};

// Plan del día siguiente: al cerrar un lote, el técnico anota qué barrios trabajará
// en la próxima jornada. El domingo no se reparte, así que el sábado apunta al lunes.
export const MAX_BARRIOS_PLAN = 8;
export const proximaJornada = (hoy) => {
  const siguiente = addDays(hoy, 1);
  const fecha = dateFromIso(siguiente);
  return fecha && fecha.getUTCDay() === 0 ? addDays(siguiente, 1) : siguiente;
};

// Valida lo que llega para guardar un plan: fecha entre hoy y una semana adelante y
// barrios del reparto del responsable, sin repetir.
export const normalizarPlan = ({ fecha, barrios } = {}, { hoy, permitidos = [] } = {}) => {
  const dia = toIsoDate(fecha) || proximaJornada(hoy);
  if (dia < hoy || diffInDays(hoy, dia) > 7) throw fail("El plan es para hoy o para los próximos 7 días.");
  const lista = [...new Set((Array.isArray(barrios) ? barrios : []).map((codigo) => String(codigo ?? "").trim()).filter(Boolean))];
  if (lista.length > MAX_BARRIOS_PLAN) throw fail(`Se pueden anotar hasta ${MAX_BARRIOS_PLAN} barrios por día.`);
  const validos = new Set(permitidos.map(String));
  const ajeno = lista.find((codigo) => !validos.has(codigo));
  if (ajeno) throw fail(`El barrio ${ajeno} no está en el reparto de esta persona.`);
  return { fecha: dia, barrios: lista };
};

// El plan más próximo de cada barrio (hoy o después): { codigo: { fecha, anotado_por_nombre } }.
export const planesPorBarrio = (planes = [], hoy = "") => {
  const porBarrio = new Map();
  for (const fila of planes) {
    const codigo = String(fila.barrio_codigo || "").trim();
    const fecha = toIsoDate(fila.fecha);
    if (!codigo || !fecha || fecha < hoy) continue;
    const previo = porBarrio.get(codigo);
    if (!previo || fecha < previo.fecha) {
      porBarrio.set(codigo, { fecha, responsable_id: toEntero(fila.responsable_id), anotado_por_nombre: fila.anotado_por_nombre || "" });
    }
  }
  return porBarrio;
};

// Avance del ciclo sobre los barrios del reparto. Un barrio queda "entregado" cuando
// tiene al menos un lote cerrado en el ciclo y ninguno abierto; "en_curso" si tiene
// un lote abierto; "pendiente" si todavía no tiene lotes. `lotes` llega agrupado por
// barrio y estado: { barrio_codigo, estado, lotes, asignadas, entregadas, ids }.
export const armarAvanceMes = ({ barrios = [], lotes = [], personal = [], desde = "", hasta = "", carga = new Map(), ritmo = [], planes = new Map() } = {}) => {
  const porBarrio = new Map();
  for (const fila of lotes) {
    const codigo = String(fila.barrio_codigo || "").trim();
    if (!codigo) continue;
    const entrada = porBarrio.get(codigo) || { abiertos: 0, cerrados: 0, asignadas: 0, entregadas: 0, ids_abiertos: [], ids_cerrados: [] };
    const ids = String(fila.ids || "").split(",").map(toEntero).filter((id) => id > 0);
    if (fila.estado === "ABIERTO") { entrada.abiertos += toEntero(fila.lotes); entrada.ids_abiertos.push(...ids); }
    else { entrada.cerrados += toEntero(fila.lotes); entrada.ids_cerrados.push(...ids); }
    entrada.asignadas += toEntero(fila.asignadas);
    entrada.entregadas += toEntero(fila.entregadas);
    porBarrio.set(codigo, entrada);
  }
  const nombres = new Map(personal.map((persona) => [toEntero(persona.id), persona.nombre_completo || ""]));
  const filas = barrios
    .filter((barrio) => barrio.responsable_id != null)
    .map((barrio) => {
      const lote = porBarrio.get(String(barrio.codigo)) || { abiertos: 0, cerrados: 0, asignadas: 0, entregadas: 0, ids_abiertos: [], ids_cerrados: [] };
      const estado = lote.abiertos ? "en_curso" : lote.cerrados ? "entregado" : "pendiente";
      return {
        codigo: String(barrio.codigo),
        nombre: barrio.nombre || `Barrio ${barrio.codigo}`,
        claves: toEntero(barrio.claves),
        responsable_id: toEntero(barrio.responsable_id),
        responsable_nombre: nombres.get(toEntero(barrio.responsable_id)) || "Sin nombre",
        orden_ruta: barrio.orden_ruta == null ? null : toEntero(barrio.orden_ruta),
        estado,
        lotes: lote.abiertos + lote.cerrados,
        lotes_cerrados: lote.ids_cerrados,
        lotes_abiertos: lote.ids_abiertos,
        asignadas: lote.asignadas,
        entregadas: lote.entregadas,
        // Sin historial, la carga se estima con las claves del padrón (un documento por clave).
        carga: carga.get(String(barrio.codigo))
          || { documentos: toEntero(barrio.claves), ultimo: null, ciclos: 0, jornadas: null, fuente: "padron" },
        // Lo que el técnico anotó para la próxima jornada; ya entregado no hace falta.
        plan: estado === "entregado" ? null : planes.get(String(barrio.codigo)) || null
      };
    })
    // Agrupado por técnico, y dentro de cada uno por su orden de ruta o por nombre.
    .sort((a, b) => a.responsable_nombre.localeCompare(b.responsable_nombre, "es")
      || (a.orden_ruta ?? 9999) - (b.orden_ruta ?? 9999)
      || a.nombre.localeCompare(b.nombre, "es"));
  const contar = (estado) => filas.filter((fila) => fila.estado === estado).length;
  const entregados = contar("entregado");
  return {
    desde,
    hasta,
    total: filas.length,
    entregados,
    en_curso: contar("en_curso"),
    pendientes: contar("pendiente"),
    porcentaje: filas.length ? Math.round((entregados / filas.length) * 1000) / 10 : 0,
    documentos_entregados: filas.reduce((suma, fila) => suma + fila.entregadas, 0),
    barrios: filas,
    ritmo_tecnicos: ritmo
  };
};
