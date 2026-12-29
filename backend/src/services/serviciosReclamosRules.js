// Reglas puras de los reclamos de servicio (agua, alcantarillado, basura…): los que llegan a
// la oficina y atiende otro departamento. Cada abonado cuenta una vez por problema y se suman
// por barrio, para saber dónde hay más reclamos y de qué servicio.
import { fail, toEntero } from "./entregasRules.js";
import { pushAtrasados } from "./pushTextos.js";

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

// Una llamada puede traer varios problemas (`tipos`): cada uno queda como su propio reclamo,
// porque se resuelven por separado (vuelve el agua y la basura sigue sin pasar).
export const normalizarServicio = (payload = {}) => {
  const tipos = [...new Set((Array.isArray(payload.tipos) ? payload.tipos : [payload.tipo]).map((tipo) => clean(tipo).toUpperCase()))];
  if (!tipos.length || !tipos.every(esTipo)) throw fail("Elige qué problema reporta.");
  const datos = {
    tipos,
    clave_catastral: texto(payload.clave_catastral, 30),
    numero_abonado: texto(payload.numero_abonado, 80),
    abonado_nombre: texto(payload.abonado_nombre, 180),
    barrio_codigo: texto(payload.barrio_codigo, 10),
    telefono: texto(payload.telefono, 40),
    detalle: texto(payload.detalle, 1000)
  };
  if (!datos.clave_catastral && !datos.numero_abonado && !datos.barrio_codigo) throw fail("Busca al abonado o elige el barrio.");
  if (tipos.includes("OTRO") && datos.detalle.length < 5) throw fail("Con «Otro problema», cuenta qué pasa (mínimo 5 caracteres).");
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

// Cómo se solucionó. Se guarda escrito al inicio de la nota: "Se reparó. Cambiaron la válvula."
export const SOLUCIONES_SERVICIO = [
  { codigo: "VOLVIO", etiqueta: "Volvió el servicio" },
  { codigo: "REPARADO", etiqueta: "Se reparó" },
  { codigo: "NO_PROCEDIA", etiqueta: "No procedía", pide_nota: true }
];
const notaConSolucion = (codigo, nota) => {
  const solucion = SOLUCIONES_SERVICIO.find((opcion) => opcion.codigo === codigo);
  if (!solucion) throw fail("Elige cómo se solucionó.");
  if (solucion.pide_nota && nota.length < 5) throw fail("Escribe por qué no procedía (mínimo 5 letras).");
  return texto(nota ? `${solucion.etiqueta}. ${nota}` : `${solucion.etiqueta}.`, 500);
};

const MAX_IDS = 1000;
// Va a un reclamo (`id`), a varios (`ids`) o a todo un barrio con el mismo problema (`grupo`).
// `deshacer` regresa un cierre equivocado a como estaba.
export const normalizarCambio = (payload = {}) => {
  const estado = clean(payload.estado).toUpperCase();
  if (!ESTADOS_SERVICIO.includes(estado)) throw fail("El estado no es válido.");
  const escrita = texto(payload.nota, 500);
  const nota = estado === "RESUELTO" && payload.solucion ? notaConSolucion(clean(payload.solucion).toUpperCase(), escrita) : escrita;
  if (payload.grupo) {
    const tipo = clean(payload.grupo.tipo).toUpperCase();
    const barrio = texto(payload.grupo.barrio_codigo, 10);
    const hasta = toEntero(payload.grupo.hasta_id);
    if (!CODIGOS.has(tipo) || !barrio || !(hasta > 0)) throw fail("Falta el barrio o el problema.");
    if (estado === "PENDIENTE") throw fail("Un grupo solo pasa a «En atención» o «Resuelto».");
    return { estado, nota, grupo: { tipo, barrio_codigo: barrio, hasta_id: hasta }, ids: [], deshacer: false };
  }
  const ids = [...new Set((Array.isArray(payload.ids) ? payload.ids : [payload.id]).map(toEntero))];
  if (!ids.length || ids.length > MAX_IDS || !ids.every((id) => id > 0)) throw fail("El reclamo indicado no es válido.");
  return { estado, nota, grupo: null, ids, deshacer: estado === "PENDIENTE" && payload.deshacer === true };
};

// Con más de una semana sin resolver, un reclamo está atrasado. Se cuenta por días de Honduras
// (UTC-6), igual que en la pantalla: atrasado es lo que entró antes de esta fecha.
export const DIAS_LARGO = 7;
const HONDURAS_MS = 6 * 3600000;
const diaHn = (fecha) => Math.floor((new Date(fecha).getTime() - HONDURAS_MS) / 86400000);
export const limiteAtrasados = (ahora = new Date()) => new Date((diaHn(ahora) - DIAS_LARGO) * 86400000 + HONDURAS_MS);

// La alerta sale una vez al día, en horas de oficina y nunca en domingo.
export const tocaAlerta = ({ fecha, hora }) => hora >= "08:00" && hora < "17:00" && new Date(`${fecha}T12:00:00Z`).getUTCDay() !== 0;
export const textoAlerta = ({ total, barrios, antiguo }, ahora = new Date()) => {
  const uno = total === 1;
  const donde = uno || barrios === 1 ? "" : ` en ${barrios} barrios`;
  return `${total} ${uno ? "reclamo lleva" : "reclamos llevan"} más de ${DIAS_LARGO} días sin resolver${donde}. ${uno ? "Es" : "El más antiguo"}: ${etiquetaTipo(antiguo.tipo)}, ${antiguo.barrio_nombre}, ${diaHn(ahora) - diaHn(antiguo.created_at)} días.`;
};

export const pushAlerta = ({ total, antiguo }, ahora = new Date()) => pushAtrasados({
  total, problema: etiquetaTipo(antiguo.tipo), donde: antiguo.barrio_nombre, dias: diaHn(ahora) - diaHn(antiguo.created_at)
});

// Los días con reclamos, para el calendario: el número de día de Honduras pasa a "2026-10-15".
export const porDia = (filas = []) => Object.fromEntries(filas.map((fila) => [new Date(Number(fila.dia) * 86400000).toISOString().slice(0, 10), toEntero(fila.total)]));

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
