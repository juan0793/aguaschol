// Datos ficticios de Usuarios y accesos, con memoria: los usan el banco de la app completa
// (qa-shell-preview.html?vista=/usuarios) y tests/users.html.
const haceHoras = (horas) => new Date(Date.now() - horas * 3600000).toISOString();
const PERSONAS = [
  ["Admin de Prueba", "adminqa", "admin", 2, 0.2], ["Alejandra Ficticia Ramos", "aficticia", "operator", 1, 1], ["Berta Muestra", "bmuestra", "operator", 1, 2],
  ["Carlos Ejemplo", "cejemplo", "validadora_campo", 1, 0.5], ["Daniel Simulado Cruz", "dsimulado", "operator", 0, 27], ["Elena Prueba", "eprueba", "operator", 1, 3],
  ["Fabio", "fabio", "validadora_campo", 1, 4], ["Nombre de Usuario Especialmente Largo Para Verificar el Ajuste", "usuario.extenso", "validadora_campo", 0, null],
  ["Gloria Modelo", "gmodelo", "gerente", 0, 90], ["Hugo Maqueta", "hmaqueta", "transport", 1, 1.5], ["Irma Ensayo", "iensayo", "operator", 1, 0.8], ["Usuario QA", "qa", "admin", 3, 0.1]
];
export const usuariosQa = PERSONAS.map(([full_name, username, role, sesiones, horas], i) => ({
  id: full_name === "Usuario QA" ? 1 : 501 + i, full_name, username, role, email: `${username}@prueba.test`,
  active_sessions: sesiones, is_online: sesiones > 0, force_password_change: i === 7 || i === 6,
  last_login_at: horas === null ? null : haceHoras(horas), created_at: "2026-05-11T15:54:00Z", updated_at: "2026-09-30T20:33:00Z", accesos: i === 3 ? 1 : 0
}));

const CATALOGO = [{ clave: "entregas.prioridad", modulo: "Control de entregas", titulo: "Barrios por prioridad", descripcion: "Ver la pestaña Prioridad con lo que falta del ciclo, imprimirla y guardarla en PDF. Nunca ve montos.", alcances: [{ valor: "todos", titulo: "Todos los barrios del reparto" }, { valor: "propios", titulo: "Solo sus barrios" }] }];
const accesos = { 504: [{ clave: "entregas.prioridad", alcance: "todos", vence: null, vigente: true, otorgado_por_nombre: "Admin de Prueba" }] };

const NOMBRES = ["Pablo", "Carlos Ejemplo", "Berta Muestra", "Jr", "Técnico con un nombre bastante largo", "Sin consultas"];
let chats = NOMBRES.map((display_name, i) => ({ id: i + 1, chat_id: String(9100000000 + i * 7), display_name, username: i === 3 ? "usuario_prueba" : "", chat_type: "private", status: "allowed", last_seen_at: haceHoras(i * 9) }));
chats.push({ id: 7, chat_id: "9100000099", display_name: "", username: "recien_llegado", chat_type: "private", status: "pending", last_seen_at: haceHoras(0.3) });

const consultas = (cantidad) => {
  const nuevo = new URLSearchParams(window.location.search).get("telegram") === "nuevo";
  const dias = Array.from({ length: cantidad }, (_, i) => haceHoras((cantidad - 1 - i) * 24 + 6).slice(0, 10));
  const inicio = nuevo ? null : dias[Math.max(0, cantidad - 9)];
  const personas = chats.filter((chat) => chat.status === "allowed").map((chat, p) => {
    const por_dia = dias.map((dia, d) => (nuevo || p === 5 || dia < inicio || new Date(dia).getUTCDay() === 0 ? 0 : Math.max(0, ((d * 7 + p * 5) % 13) * (5 - p))));
    return { persona_id: chat.chat_id, nombre: chat.display_name, por_dia, total: por_dia.reduce((a, b) => a + b, 0), hoy: por_dia.at(-1), ultima_at: nuevo || p === 5 ? null : chat.last_seen_at };
  }).sort((a, b) => b.total - a.total);
  return { hoy: dias.at(-1), inicio, dias, personas, por_dia: dias.map((_, d) => personas.reduce((a, x) => a + x.por_dia[d], 0)), total: personas.reduce((a, x) => a + x.total, 0) };
};

/** Responde una ruta de /users (sin el prefijo de la API). Devuelve undefined si no es suya. */
export function responderUsuarios(ruta, opciones = {}) {
  const metodo = opciones.method || "GET";
  const cuerpo = (() => { try { return JSON.parse(opciones.body || "{}"); } catch { return {}; } })();
  if (ruta.startsWith("/users/telegram-chats/consultas")) return consultas(Number(ruta.split("dias=")[1]) || 7);
  const chat = ruta.match(/^\/users\/telegram-chats(?:\/(\d+))?$/);
  if (chat) {
    const id = Number(chat[1]);
    if (metodo === "POST") {
      const creado = { id: Date.now(), username: "", chat_type: "private", status: "allowed", last_seen_at: null, ...cuerpo };
      chats = [...chats, creado];
      return creado;
    }
    if (metodo === "PATCH") chats = chats.map((item) => (item.id === id ? { ...item, ...cuerpo } : item));
    if (metodo === "DELETE") { chats = chats.filter((item) => item.id !== id); return { id }; }
    return id ? chats.find((item) => item.id === id) : chats;
  }
  if (/^\/users(\?|$)/.test(ruta)) {
    if (metodo !== "POST") return [...usuariosQa];
    const creado = { id: Date.now(), ...cuerpo, username: cuerpo.email.split("@")[0], active_sessions: 0, is_online: false, force_password_change: true, last_login_at: null, created_at: haceHoras(0), updated_at: haceHoras(0), accesos: 0 };
    usuariosQa.push(creado);
    return { user: creado, temp_password: "Prueba-4821", delivery: { sent: false, reason: "Correo sin configurar en el banco." } };
  }
  const partes = ruta.match(/^\/users\/(\d+)(?:\/([a-z-]+))?(?:\/([^/]+))?$/);
  const persona = partes && usuariosQa.find((item) => item.id === Number(partes[1]));
  if (!persona) return undefined;
  if (!partes[2] && metodo === "DELETE") { usuariosQa.splice(usuariosQa.indexOf(persona), 1); return { id: persona.id }; }
  if (partes[2] === "role") return Object.assign(persona, { role: cuerpo.role });
  if (partes[2] === "name") return { user: Object.assign(persona, { full_name: cuerpo.full_name }), fichas: 3, personal: 1, fichasOmitidas: false };
  if (partes[2] === "reset-password") return { user: Object.assign(persona, { force_password_change: true }), temp_password: "Prueba-7305", delivery: { sent: true } };
  if (partes[2] !== "accesos") return undefined;
  const clave = decodeURIComponent(partes[3] || "");
  const otros = (accesos[persona.id] || []).filter((item) => item.clave !== clave);
  if (metodo === "PUT") accesos[persona.id] = [...otros, { clave, alcance: cuerpo.alcance || "todos", vence: cuerpo.vence || null, vigente: true, otorgado_por_nombre: "Admin de Prueba" }];
  if (metodo === "DELETE") accesos[persona.id] = otros;
  return { hoy: haceHoras(6).slice(0, 10), catalogo: ["validadora_campo", "transport"].includes(persona.role) ? CATALOGO : [], accesos: accesos[persona.id] || [] };
}
