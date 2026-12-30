// Reglas de la campana, sin pantalla: qué es cada aviso, a dónde lleva y cómo se lee.
const ZONA = "America/Tegucigalpa";
const claveDia = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
const hora = new Intl.DateTimeFormat("es-HN", { timeZone: ZONA, hour: "numeric", minute: "2-digit" });

// Tipo del aviso y lo que hace al tocarlo.
export const destinoDe = (aviso = {}) => {
  if (aviso.difusion) return { tipo: "difusion", accion: "" };
  if (aviso.entrega_lote_id) return { tipo: "lote", id: aviso.entrega_lote_id, accion: `Ver lote #${aviso.entrega_lote_id}` };
  if (aviso.entrega_documento_id) return { tipo: "documento", id: aviso.entrega_documento_id, accion: "Ver documento" };
  if (aviso.entrega_reclamo_id) return { tipo: "reclamo", id: aviso.entrega_reclamo_id, accion: `Ver reclamo #${aviso.entrega_reclamo_id}` };
  if (aviso.inspeccion_id) return { tipo: "inspeccion", id: aviso.inspeccion_id, accion: "Ver inspección" };
  if (aviso.servicio_alerta) return { tipo: "servicio", accion: "Ver los atrasados" };
  if (aviso.banco_asignacion) return { tipo: "banco", accion: "Ver mis asignaciones" };
  const chat = delChat(aviso.body);
  if (chat) return { tipo: "chat", id: chat.canal, accion: `Ver #${chat.nombre}` };
  // No tienen pantalla propia: se leen completos aquí mismo.
  return { tipo: aviso.sender_user_id ? "mensaje" : "sistema", accion: "" };
};

// Aviso de un canal del chat del equipo: "Nuevo mensaje en #Campo de Ana Paz: ya voy".
const delChat = (body) => {
  const partes = String(body || "").match(/^Nuevo mensaje en #(.+?) de (.+?): ([\s\S]*)$/);
  if (!partes) return null;
  return { nombre: partes[1], canal: partes[1].toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""), quien: partes[2], texto: partes[3] };
};

// Lo que se lee en la fila: qué pasó y, en otra línea, dónde o quién.
export const resumenAviso = (aviso = {}) => {
  if (aviso.titulo) return { titulo: aviso.titulo, detalle: aviso.detalle || "" };
  const chat = delChat(aviso.body);
  if (chat) return { titulo: `${chat.quien} en #${chat.nombre}`, detalle: chat.texto };
  // Los avisos guardados antes de tener texto corto muestran su mensaje, recortado.
  const { quien, texto, seguido } = partirAviso(aviso);
  return seguido ? { titulo: `${quien} ${texto}`, detalle: "" } : { titulo: quien, detalle: texto };
};

// "Ana Paz respondió…" enviado por Ana Paz: el nombre no se escribe dos veces.
export const partirAviso = (aviso = {}) => {
  const quien = String(aviso.sender_name || "").trim() || "Sistema";
  const texto = String(aviso.body || "").trim();
  const seguido = texto.toLocaleLowerCase("es").startsWith(`${quien.toLocaleLowerCase("es")} `);
  return { quien, texto: seguido ? texto.slice(quien.length).trim() : texto, seguido };
};

export const iniciales = (nombre = "") => {
  const partes = String(nombre).trim().split(/\s+/).filter(Boolean);
  return ((partes[0]?.[0] || "") + (partes[1]?.[0] || "")).toLocaleUpperCase("es") || "?";
};

export const nombreCorto = (nombre = "") => {
  const [primero = "", segundo = ""] = String(nombre).trim().split(/\s+/);
  return segundo ? `${primero} ${segundo[0]}.` : primero;
};

// Lo de la última hora, en minutos; lo demás, con su hora (el día ya va en el encabezado).
export const cuando = (valor, ahora = new Date()) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  const minutos = Math.floor((ahora - fecha) / 60000);
  if (minutos < 1) return "Ahora";
  if (minutos < 60) return `Hace ${minutos} min`;
  return hora.format(fecha).replace(/\s/g, " ");
};

// Lo mismo, con el día cuando no es de hoy: "18 min", "9:16 a. m.", "Ayer", "28 dic".
const fechaCorta = new Intl.DateTimeFormat("es-HN", { timeZone: ZONA, day: "numeric", month: "short" });
export const cuandoCorto = (valor, ahora = new Date()) => {
  const fecha = new Date(valor);
  if (Number.isNaN(fecha.getTime())) return "";
  const dia = claveDia.format(fecha);
  if (dia === claveDia.format(new Date(ahora.getTime() - 86400000)) && ahora - fecha >= 3600000) return "Ayer";
  if (dia !== claveDia.format(ahora) && ahora - fecha >= 3600000) return fechaCorta.format(fecha).replace(".", "");
  return cuando(valor, ahora).replace("Hace ", "");
};

// Actividad que esta persona ya quitó de su campana: todo hasta una acción, y algunas sueltas.
// El registro completo sigue en Actividad del equipo.
export const sinQuitadas = (actividad = [], { hasta = 0, ids = [] } = {}) =>
  actividad.filter(({ id }) => Number(id) > hasta && !ids.includes(Number(id)));

// Personas con trabajos en la lista, de la que más tiene a la que menos.
export const personasDe = (trabajos = []) => {
  const personas = new Map();
  for (const { actor_id: id, actor_name: nombre } of trabajos) {
    const llave = String(id ?? nombre);
    const persona = personas.get(llave) || { llave, nombre, total: 0 };
    persona.total += 1;
    personas.set(llave, persona);
  }
  return [...personas.values()].sort((a, b) => b.total - a.total || String(a.nombre).localeCompare(String(b.nombre), "es"));
};

// Trabajo acumulado que espera revisión. No son mensajes: van en su propia pestaña.
export const pendientesDe = ({ cobranza, revision }) => {
  const nuevos = cobranza?.comparado ? cobranza.nuevos : cobranza?.revisar;
  return [
    revision?.total > 0 && { id: "padron", titulo: "Revisar padrón", detalle: "Fichas clandestinas con algo que revisar", total: revision.total, nuevo: !revision.visto },
    nuevos > 0 && { id: cobranza.comparado ? "nuevos" : "revisar", titulo: cobranza.comparado ? "Nuevas en cobranza" : "Cobranza por revisar", detalle: cobranza.comparado ? "Cuentas que entraron con el último corte" : "Cuentas sin revisar en el último corte", total: nuevos, nuevo: !cobranza.visto },
    cobranza?.inconsistencias > 0 && { id: "inconsistencias", titulo: "Inconsistencias de mora", detalle: "Cuentas con saldos que no cuadran", total: cobranza.inconsistencias, nuevo: !cobranza.visto }
  ].filter(Boolean);
};
