import { formatDate, formatNumber } from "./entregasFormatters.js";

// Textos, filtros y estadísticas de Solares baldíos (pantalla, hoja impresa y PDF).
// El servidor manda cada solar con sus cuentas del padrón, `saldo` (administración y
// Gerencia), `servicios`, `certeza`, `detectado_por` y lo que se sabe: `entregas`
// (facturas no entregadas), `campo` (puntos del banco) y `manual` (alta de oficina).

export const FUENTES = [
  { codigo: "motivo", etiqueta: "Motivo «Solar baldío»", corta: "Motivo del técnico" },
  { codigo: "texto", etiqueta: "Observación del técnico", corta: "Observación" },
  { codigo: "campo", etiqueta: "Marcado en campo", corta: "Campo" },
  { codigo: "manual", etiqueta: "Agregado por administración", corta: "Administración" }
];
export const CERTEZAS = [
  { codigo: "confirmado", etiqueta: "Confirmados" },
  { codigo: "por_revisar", etiqueta: "Por revisar" }
];
export const ORDENES = [
  { codigo: "saldo", etiqueta: "Mayor saldo" },
  { codigo: "veces", etiqueta: "Más veces sin entregar" },
  { codigo: "reciente", etiqueta: "Más reciente" },
  { codigo: "barrio", etiqueta: "Barrio y clave" }
];
export const RANGOS = [
  { codigo: "cero", etiqueta: "Sin saldo", hasta: 0.005 },
  { codigo: "r1", etiqueta: "Menos de L 1,000", hasta: 1000 },
  { codigo: "r2", etiqueta: "L 1,000 a 5,000", hasta: 5000 },
  { codigo: "r3", etiqueta: "L 5,000 a 20,000", hasta: 20000 },
  { codigo: "r4", etiqueta: "Más de L 20,000", hasta: Infinity }
];
// Servicios del padrón en posición fija (mismos iconos que Consultas del padrón).
export const SERVICIOS = [["agua", "Agua", "water"], ["alcantarillado", "Alcantarillado", "sewer"], ["recoleccion", "Recolección", "waste"], ["barrido", "Barrido", "broom"]];

// Situaciones: cada cifra de arriba es una lista de trabajo. `guia` dice qué significa y
// qué sigue; `inspeccionar` pone en cada fila el paso a Inspecciones.
export const SITUACIONES = [
  { codigo: "agua", inspeccionar: true, titulo: "con agua activa", guia: "Hay agua activa en un predio anotado sin casa: o sí hay casa, o se factura agua que nadie usa. Manda a verificar la conexión." },
  { codigo: "alcantarillado", inspeccionar: true, titulo: "con alcantarillado activo", guia: "Se factura alcantarillado en un predio anotado sin casa. Manda a verificar si hay descarga." },
  { codigo: "recoleccion", inspeccionar: true, titulo: "con recolección activa", guia: "Se factura recolección donde no debería haber quien saque basura. Verifica si hay casa o si el cobro corresponde." },
  { codigo: "barrido", inspeccionar: true, titulo: "con barrido activo", guia: "Se factura barrido a un predio anotado sin casa. Verifica si el cobro corresponde." },
  { codigo: "con_deuda", titulo: "con deuda", guia: "Van del que más debe al que menos. Lo que sigue por revisar conviene confirmarlo antes de gestionar el cobro." },
  { codigo: "sin_cuenta", titulo: "sin cuenta en el padrón", guia: "No se les factura. Vale vigilarlos: si construyen y se conectan sin contrato, serían clandestinos." }
];
export const cumpleSituacion = (solar = {}, codigo = "") => {
  if (!codigo) return true;
  if (codigo === "con_deuda") return Number(solar.saldo?.total || 0) > 0.005;
  if (codigo === "sin_cuenta") return !solar.cuentas?.length;
  return Boolean(solar.servicios?.[codigo]);
};
// Con qué se abre "Nueva inspección": la cuenta que tiene el servicio y qué verificar.
export const datosInspeccion = (solar = {}) => {
  const activos = SERVICIOS.filter(([clave]) => solar.servicios?.[clave]);
  const cuenta = (solar.cuentas || []).find((item) => activos.some(([clave]) => item.servicios?.[clave])) || solar.cuentas?.[0];
  return {
    clave_catastral: solar.clave,
    abonado: cuenta?.abonado || solar.abonado || "",
    referencia: "Solares baldíos",
    trabajo_solicitado: `Predio anotado como solar baldío${activos.length ? `, con servicio activo de ${activos.map(([, etiqueta]) => etiqueta.toLowerCase()).join(", ")}` : ""}. Verificar si hay casa, si hay conexión en uso y el estado del medidor.`
  };
};

const sinAcentos = (texto) => String(texto ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const plural = (n, uno, varios) => `${formatNumber(n)} ${n === 1 ? uno : varios}`;
export const rangoDe = (total) => RANGOS.find((rango) => Number(total || 0) < rango.hasta) || RANGOS[RANGOS.length - 1];

export const barrioDe = (solar) => solar.barrio || (solar.barrio_codigo ? `Barrio ${solar.barrio_codigo}` : "Sin barrio");

// Servicios activos en el padrón: un solar con agua activa factura un servicio que no usa.
export const serviciosTexto = (solar = {}) => {
  const activos = SERVICIOS.filter(([clave]) => solar.servicios?.[clave]).map(([, etiqueta]) => etiqueta);
  if (!solar.cuentas?.length) return "No está en el padrón";
  return activos.length ? activos.join(" · ") : "Sin servicios activos";
};

// Lo que se sabe del solar, en renglones cortos (el más útil primero).
export const sabemosDe = (solar = {}) => {
  const renglones = [];
  const detectan = (solar.entregas || []).filter((item) => item.detecta);
  if (detectan.length) {
    const ultima = detectan[0];
    renglones.push(`${plural(detectan.length, "factura sin entregar", "facturas sin entregar")} como solar · última ${formatDate(ultima.fecha)}${ultima.tecnico ? `, ${ultima.tecnico}` : ""}`);
  }
  const otras = (solar.entregas || []).length - detectan.length;
  if (otras > 0) renglones.push(`${plural(otras, "vez más", "veces más")} sin entregar por otro motivo`);
  if (solar.campo?.length) renglones.push(`Marcado baldío en campo${solar.campo[0].fecha ? ` el ${formatDate(solar.campo[0].fecha)}` : ""}${solar.campo.length > 1 ? ` (${solar.campo.length} puntos)` : ""}`);
  if (solar.manual) renglones.push(`Agregado${solar.manual.quien ? ` por ${solar.manual.quien}` : ""}${solar.manual.fecha ? ` el ${formatDate(solar.manual.fecha)}` : ""}${solar.manual.nota ? ` · ${solar.manual.nota}` : ""}`);
  const observacion = detectan.find((item) => item.observacion)?.observacion || solar.campo?.find((punto) => punto.comentario)?.comentario;
  if (observacion) renglones.push(`«${observacion.length > 90 ? `${observacion.slice(0, 89)}…` : observacion}»`);
  return renglones;
};

export const filtrarSolares = (lista = [], { buscar = "", barrio = "", fuente = "", certeza = "", rango = "", situacion = "", inspeccion = "" } = {}) => {
  const texto = sinAcentos(buscar);
  const cifras = texto.replace(/\D/g, "");
  return lista.filter((solar) => {
    if (barrio && barrioDe(solar) !== barrio) return false;
    if (fuente && !(solar.detectado_por || []).includes(fuente)) return false;
    if (certeza && solar.certeza !== certeza) return false;
    if (rango && rangoDe(solar.saldo?.total).codigo !== rango) return false;
    if (!cumpleSituacion(solar, situacion)) return false;
    if (inspeccion && Boolean(solar.inspeccion) !== (inspeccion === "con")) return false;
    if (!texto) return true;
    const campos = [solar.clave, solar.abonado, solar.nombre, solar.barrio, solar.manual?.nota, ...(solar.tecnicos || []), ...(solar.cuentas || []).flatMap((cuenta) => [cuenta.nombre, cuenta.abonado, cuenta.clave_catastral])];
    if (campos.some((campo) => sinAcentos(campo).includes(texto))) return true;
    return cifras.length >= 3 && String(solar.llave || "").includes(cifras);
  });
};

export const ordenarSolares = (lista = [], orden = "saldo") => {
  const porClave = (a, b) => String(a.clave || a.abonado).localeCompare(String(b.clave || b.abonado), "es", { numeric: true });
  const comparar = {
    saldo: (a, b) => Number(b.saldo?.total || 0) - Number(a.saldo?.total || 0) || porClave(a, b),
    veces: (a, b) => Number(b.veces_sin_entregar || 0) - Number(a.veces_sin_entregar || 0) || Number(b.saldo?.total || 0) - Number(a.saldo?.total || 0),
    reciente: (a, b) => String(b.ultima_vez || "").localeCompare(String(a.ultima_vez || "")) || porClave(a, b),
    barrio: (a, b) => barrioDe(a).localeCompare(barrioDe(b), "es") || porClave(a, b)
  }[orden] || (() => 0);
  return [...lista].sort(comparar);
};

const redondear = (valor) => Number(Number(valor || 0).toFixed(2));

// Cifras y estadísticas de lo que se ve.
export const totalesSolares = (lista = []) => {
  const totales = {
    total: lista.length, confirmados: 0, por_revisar: 0, con_saldo: 0, sin_padron: 0, con_agua: 0, con_inspeccion: 0,
    por_servicio: Object.fromEntries(SERVICIOS.map(([clave]) => [clave, 0])),
    capital: 0, mora: 0, saldo: 0,
    por_fuente: Object.fromEntries(FUENTES.map((fuente) => [fuente.codigo, 0])),
    por_rango: RANGOS.map((rango) => ({ ...rango, n: 0, saldo: 0 })),
    por_barrio: []
  };
  const barrios = new Map();
  for (const solar of lista) {
    totales[solar.certeza === "confirmado" ? "confirmados" : "por_revisar"] += 1;
    if (!solar.cuentas?.length) totales.sin_padron += 1;
    if (solar.servicios?.agua) totales.con_agua += 1;
    if (solar.inspeccion) totales.con_inspeccion += 1;
    SERVICIOS.forEach(([clave]) => { if (solar.servicios?.[clave]) totales.por_servicio[clave] += 1; });
    (solar.detectado_por || []).forEach((fuente) => { if (fuente in totales.por_fuente) totales.por_fuente[fuente] += 1; });
    const total = Number(solar.saldo?.total || 0);
    if (total > 0.005) totales.con_saldo += 1;
    totales.capital += Number(solar.saldo?.capital || 0);
    totales.mora += Number(solar.saldo?.mora || 0);
    totales.saldo += total;
    const rango = totales.por_rango.find((item) => item.codigo === rangoDe(total).codigo);
    rango.n += 1;
    rango.saldo += total;
    const nombre = barrioDe(solar);
    const fila = barrios.get(nombre) || { barrio: nombre, n: 0, saldo: 0 };
    fila.n += 1;
    fila.saldo += total;
    barrios.set(nombre, fila);
  }
  totales.por_barrio = [...barrios.values()].map((fila) => ({ ...fila, saldo: redondear(fila.saldo) }))
    .sort((a, b) => b.n - a.n || b.saldo - a.saldo || a.barrio.localeCompare(b.barrio, "es"));
  totales.por_rango = totales.por_rango.map((rango) => ({ ...rango, saldo: redondear(rango.saldo) }));
  return { ...totales, capital: redondear(totales.capital), mora: redondear(totales.mora), saldo: redondear(totales.saldo) };
};

export const etiquetaSolar = (solar) => solar.clave || (solar.abonado ? `Abonado ${solar.abonado}` : "Sin clave");
export const cuentaLinea = (solar = {}) => {
  const [primera, ...otras] = solar.cuentas || [];
  return [
    primera?.abonado ? `Abonado ${primera.abonado}` : solar.abonado ? `Abonado ${solar.abonado}` : "",
    barrioDe(solar),
    otras.length ? `y ${plural(otras.length, "cuenta más", "cuentas más")}` : ""
  ].filter(Boolean).join(" · ");
};

// Pestañas de la lista (rediseño 2026-12-10): el trabajo pendiente es "Por revisar".
export const PESTANAS = [
  { codigo: "por_revisar", etiqueta: "Por revisar", certeza: "por_revisar" },
  { codigo: "confirmado", etiqueta: "Confirmados", certeza: "confirmado" },
  { codigo: "descartados", etiqueta: "Descartados", certeza: "" },
  { codigo: "todos", etiqueta: "Todos", certeza: "" }
];

// Por qué se toma como baldío, en una línea: el origen y una cita corta (lo que escribió
// el técnico, el comentario de campo o la nota de administración).
export const motivoFila = (solar = {}) => {
  const revisar = solar.certeza === "por_revisar";
  const fuentes = (solar.detectado_por || []).map((codigo) => FUENTES.find((fuente) => fuente.codigo === codigo)?.corta).filter(Boolean);
  const documento = (solar.entregas || []).find((item) => item.detecta && item.observacion) || (solar.entregas || []).find((item) => item.detecta);
  const punto = (solar.campo || []).find((item) => item.comentario);
  const corta = (texto) => (texto.length > 70 ? `${texto.slice(0, 69)}…` : texto);
  let cita = "";
  if (documento?.observacion) cita = `«${corta(documento.observacion)}»${documento.tecnico ? ` · ${documento.tecnico}` : ""}`;
  else if (punto) cita = `Campo: «${corta(punto.comentario)}»`;
  else if (solar.manual) cita = [solar.manual.nota, solar.manual.quien].filter(Boolean).join(" · ") || "Agregado por administración";
  else if (documento) cita = `Motivo del técnico${documento.tecnico ? ` · ${documento.tecnico}` : ""}`;
  return { revisar, origen: revisar ? "Solo una observación" : fuentes.join(" · ") || "Sin origen", cita };
};

// Franja de los últimos ciclos (la manda el servidor en `franja`).
export const ESTADOS_CICLO = {
  sin_entregar: "Sin entregar",
  entregada: "Entregada",
  en_reparto: "En reparto",
  sin_lote: "El barrio no tuvo lote"
};
export const tituloCiclo = (ciclo = {}) => [ciclo.etiqueta || ciclo.mes, ESTADOS_CICLO[ciclo.estado] || "", ciclo.como_solar ? "anotada como solar" : "", ciclo.tecnico].filter(Boolean).join(" · ");
export const resumenFranja = (franja = []) => {
  const sin = franja.filter((ciclo) => ciclo.estado === "sin_entregar").length;
  return { sin, texto: franja.length ? `${formatNumber(sin)} de ${formatNumber(franja.length)} ciclos sin entregar` : "Sin historial de entregas" };
};
