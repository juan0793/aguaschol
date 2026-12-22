// Reglas puras de los reclamos de servicio (agua, alcantarillado, basura…): los que llegan a
// la oficina y atiende otro departamento. Cada abonado cuenta una vez por problema y se suman
// por barrio, para saber dónde hay más reclamos y de qué servicio.
import { fail, toEntero } from "./entregasRules.js";

const clean = (value) => String(value ?? "").trim();
const texto = (value, max) => clean(value).slice(0, max);

export const TIPOS_SERVICIO = [
  { codigo: "AGUA", etiqueta: "No llega el agua", corto: "Sin agua" },
  { codigo: "ALCANTARILLADO", etiqueta: "Alcantarillado roto o tapado", corto: "Alcantarillado" },
  { codigo: "BASURA", etiqueta: "No pasa la recolección de basura", corto: "Basura" },
  { codigo: "FUGA", etiqueta: "Fuga o tubería rota", corto: "Fugas" },
  { codigo: "CALIDAD", etiqueta: "Agua sucia o con poca presión", corto: "Sucia o sin presión" },
  { codigo: "BARRIDO", etiqueta: "Barrido o calle dañada", corto: "Barrido y calles" },
  { codigo: "OTRO", etiqueta: "Otro problema", corto: "Otros" }
];
const CODIGOS = new Set(TIPOS_SERVICIO.map((tipo) => tipo.codigo));
export const ESTADOS_SERVICIO = ["PENDIENTE", "EN_ATENCION", "RESUELTO"];
export const etiquetaTipo = (codigo) => TIPOS_SERVICIO.find((tipo) => tipo.codigo === codigo)?.etiqueta || codigo;
export const esTipo = (codigo) => CODIGOS.has(codigo);

export const normalizarServicio = (payload = {}) => {
  const tipo = clean(payload.tipo).toUpperCase();
  if (!CODIGOS.has(tipo)) throw fail("Elige qué problema reporta.");
  const datos = {
    tipo,
    clave_catastral: texto(payload.clave_catastral, 30),
    numero_abonado: texto(payload.numero_abonado, 80),
    abonado_nombre: texto(payload.abonado_nombre, 180),
    barrio_codigo: texto(payload.barrio_codigo, 10),
    telefono: texto(payload.telefono, 40),
    detalle: texto(payload.detalle, 1000)
  };
  if (!datos.clave_catastral && !datos.numero_abonado && !datos.barrio_codigo) throw fail("Busca al abonado o elige el barrio.");
  if (tipo === "OTRO" && datos.detalle.length < 5) throw fail("Con «Otro problema», cuenta qué pasa (mínimo 5 caracteres).");
  return datos;
};

// Mientras el reclamo siga abierto, el mismo abonado con el mismo problema es uno solo: si
// vuelve a llamar se suma la llamada. Sin abonado ni clave no hay cómo saber que es el mismo.
export const llaveAbierta = ({ tipo, numero_abonado, clave_catastral } = {}) => {
  const abonado = clean(numero_abonado).replace(/^0+(?=\d)/, "");
  if (abonado) return `${tipo}|A${abonado}`;
  const clave = clean(clave_catastral);
  return clave ? `${tipo}|C${clave}` : null;
};

export const normalizarCambio = (payload = {}) => {
  const estado = clean(payload.estado).toUpperCase();
  if (!ESTADOS_SERVICIO.includes(estado)) throw fail("El estado no es válido.");
  const nota = texto(payload.nota, 500);
  if (payload.grupo) {
    const tipo = clean(payload.grupo.tipo).toUpperCase();
    const barrio = texto(payload.grupo.barrio_codigo, 10);
    const hasta = toEntero(payload.grupo.hasta_id);
    if (!CODIGOS.has(tipo) || !barrio || !(hasta > 0)) throw fail("Falta el barrio o el problema.");
    if (estado === "PENDIENTE") throw fail("Un grupo solo pasa a «En atención» o «Resuelto».");
    return { estado, nota, grupo: { tipo, barrio_codigo: barrio, hasta_id: hasta }, id: null };
  }
  const id = toEntero(payload.id);
  if (!(id > 0)) throw fail("El reclamo indicado no es válido.");
  return { estado, nota, grupo: null, id };
};

// Búsqueda por nombre: todas las palabras, en cualquier orden y sin importar acentos.
const plano = (valor) => clean(valor).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
// El padrón se aplana una vez por importación (25,000 nombres): si no, cada letra costaba ~20 ms.
const planos = new WeakMap();
const nombresPlanos = (registros) => {
  if (!planos.has(registros)) planos.set(registros, registros.map((registro) => plano(registro?.inquilino || registro?.nombre)));
  return planos.get(registros);
};
export const buscarPorNombre = (registros = [], consulta = "", maximo = 8) => {
  const palabras = plano(consulta).split(/\s+/).filter(Boolean);
  if (palabras.join("").length < 3) throw fail("Escribe al menos 3 letras del nombre.");
  const hallados = [];
  let total = 0;
  nombresPlanos(registros).forEach((nombre, indice) => {
    if (!nombre || !palabras.every((palabra) => nombre.includes(palabra))) return;
    total += 1;
    if (hallados.length < maximo) hallados.push(registros[indice]);
  });
  return { total, hallados };
};

// Lo pedido puede venir en el encabezado X-Consulta ("estado=ABIERTOS&q=…") en vez de en la
// dirección: así es siempre la misma y el navegador no repite el permiso (OPTIONS).
export const consultaDe = (req) => {
  const cabecera = req.headers?.["x-consulta"];
  return cabecera === undefined ? req.query : Object.fromEntries(new URLSearchParams(cabecera));
};
