// Reglas puras de la pantalla Usuarios: perfiles, agrupación de la lista y fechas cortas.

export const PERFILES = [
  { valor: "operator", titulo: "Operador", descripcion: "Trabaja el día a día: fichas, entregas, reclamos e inspecciones." },
  { valor: "validadora_campo", titulo: "Validación campo", descripcion: "Confirma en la calle la información levantada y entrega facturas." },
  { valor: "transport", titulo: "Transporte", descripcion: "Registra rutas y recolecciones." },
  { valor: "gerente", titulo: "Gerente General", descripcion: "Consulta y supervisa. No administra usuarios ni cambia datos." },
  { valor: "comercializacion", titulo: "Comercialización", descripcion: "Consulta cuentas y entregas diarias. Registra reclamos y ve en qué van. Crea y asigna inspecciones. Extiende constancias." },
  { valor: "reclamos", titulo: "Reclamos", descripcion: "Supervisa las entregas: lotes de todo el equipo, cuadre por técnico, comentarios a los técnicos y reclamos." },
  { valor: "admin", titulo: "Administrador", descripcion: "Control total: usuarios, padrones y configuración del sistema." }
];

export const perfilDe = (role) => PERFILES.find((perfil) => perfil.valor === role) || PERFILES[0];

export const plural = (cantidad, uno, varios) => `${cantidad} ${cantidad === 1 ? uno : varios}`;

const plano = (texto) => String(texto || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLocaleLowerCase("es").trim();

/** Una o dos letras: "Luisa Herrera" → "LH"; un solo nombre → su inicial. */
export function iniciales(nombre) {
  const partes = String(nombre || "").trim().split(/\s+/).filter((parte) => parte.length > 2 || /^[A-ZÁÉÍÓÚÑ]/.test(parte));
  return partes.slice(0, 2).map((parte) => parte[0].toLocaleUpperCase("es")).join("");
}

const porNombre = (a, b) => String(a.full_name || a.username).localeCompare(String(b.full_name || b.username), "es");

/** La lista en dos grupos (en línea y sin conexión), con la búsqueda y el perfil aplicados. */
export function agruparUsuarios(usuarios, { busqueda = "", perfil = "" } = {}) {
  const texto = plano(busqueda);
  const visibles = usuarios
    .filter((usuario) => !perfil || usuario.role === perfil)
    .filter((usuario) => !texto || [usuario.full_name, usuario.email, usuario.username].some((valor) => plano(valor).includes(texto)))
    .sort(porNombre);
  return [
    { clave: "linea", titulo: "En línea", filas: visibles.filter((usuario) => usuario.is_online) },
    { clave: "fuera", titulo: "Sin conexión", filas: visibles.filter((usuario) => !usuario.is_online) }
  ].filter((grupo) => grupo.filas.length);
}

const ZONA = "America/Tegucigalpa";
const diaDe = (fecha) => new Intl.DateTimeFormat("en-CA", { timeZone: ZONA }).format(fecha);

/** "hoy 9:12 a. m.", "ayer 4:55 p. m.", "9 dic" o "9 dic 2025"; vacío si no hay fecha. */
export function momentoCorto(valor, ahora = new Date()) {
  const fecha = valor ? new Date(valor) : null;
  if (!fecha || Number.isNaN(fecha.getTime())) return "";
  const dia = diaDe(fecha);
  const hora = () => new Intl.DateTimeFormat("es-HN", { timeZone: ZONA, hour: "numeric", minute: "2-digit" }).format(fecha).replace(/\s/g, "\u00a0");
  if (dia === diaDe(ahora)) return `hoy ${hora()}`;
  if (dia === diaDe(new Date(ahora.getTime() - 86400000))) return `ayer ${hora()}`;
  const mismoAnio = dia.slice(0, 4) === diaDe(ahora).slice(0, 4);
  return new Intl.DateTimeFormat("es-HN", { timeZone: ZONA, day: "numeric", month: "short", ...(mismoAnio ? {} : { year: "numeric" }) }).format(fecha).replace(".", "");
}

const ESTADOS_CHAT = [
  { clave: "pending", titulo: "Esperan autorización" },
  { clave: "allowed", titulo: "Autorizados" },
  { clave: "revoked", titulo: "Sin acceso" }
];

/** Chats del bot por estado: primero los que esperan respuesta. */
export function agruparChats(chats) {
  return ESTADOS_CHAT
    .map((estado) => ({ ...estado, filas: chats.filter((chat) => chat.status === estado.clave) }))
    .filter((grupo) => grupo.filas.length);
}
