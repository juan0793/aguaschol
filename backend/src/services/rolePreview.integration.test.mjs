// Fase 7: "Probar como otro rol" contra MySQL/MariaDB real, por HTTP y WebSocket.
// Base exclusiva de pruebas; nunca conecta a la base configurada en .env.
import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs/promises";
import mysql from "mysql2/promise";
import WebSocket from "ws";
import XLSX from "xlsx";

const database = `aguaschol_preview_test_${process.pid}`;
const password = process.env.ENTREGAS_TEST_PASSWORD || "entregas-local-qa";
Object.assign(process.env, {
  DB_HOST: "127.0.0.1", DB_PORT: process.env.ENTREGAS_TEST_PORT || "3317", DB_USER: "root",
  DB_PASSWORD: password, DB_NAME: database, USE_MEMORY_DB: "false", DB_AUTO_START: "false",
  AUTH_USERNAME: "admin", AUTH_PASSWORD: "preview-local-qa", TELEGRAM_BOT_TOKEN: ""
});
const server = { host: "127.0.0.1", port: Number(process.env.DB_PORT), user: "root", password };

// MySQL en otra zona horaria que Node (como Railway en UTC y la API en America/Tegucigalpa).
const nodeOffset = -new Date().getTimezoneOffset();
const mysqlZone = nodeOffset === 0 ? "-06:00" : "+00:00";
const root = await mysql.createConnection(server);
const [[{ zone: originalZone }]] = await root.query("SELECT @@global.time_zone AS zone");
await root.query("SET GLOBAL time_zone = ?", [mysqlZone]);

const db = await import("../config/db.js");
const { default: app } = await import("../app.js");
const { hashPassword, hashToken } = await import("../utils/password.js");
const { PREVIEW_ROLES } = await import("./rolePreviewService.js");
const { initializeProfileRealtime } = await import("./profileRealtimeService.js");
const { initializeTransportRealtime } = await import("./transportRealtimeService.js");

const READS = ["/api/claves/consulta?q=12345", "/api/entregas/config", "/api/entregas/lotes", "/api/inspecciones/config", "/api/clandestinos/config",
  "/api/transport", "/api/admin/team-activity", "/api/gis/config"];

test("MySQL real: perfiles de prueba, permisos, vencimiento, concurrencia, auditoría y sockets", async () => {
  let pool, httpServer, realtime;
  const sockets = [];
  try {
    await db.ensureDatabaseReady();
    pool = db.getPool();
    const [[{ zone }]] = await pool.query("SELECT @@session.time_zone AS zone");
    assert.equal(zone, mysqlZone);

    // La migración manual de la Fase 6 se aplica sobre una tabla sin las columnas nuevas.
    await pool.query("ALTER TABLE auth_sessions DROP COLUMN preview_role, DROP COLUMN preview_expires_at");
    const migration = await fs.readFile(new URL("../../sql/migrations/20261012_role_preview_sessions.sql", import.meta.url), "utf8");
    await pool.query(migration.replace(/^--.*$/gm, ""));
    const [columns] = await pool.query("SELECT COLUMN_NAME AS name, DATA_TYPE AS type FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'auth_sessions' AND COLUMN_NAME LIKE 'preview%' ORDER BY COLUMN_NAME", [database]);
    assert.deepEqual(columns.map((c) => `${c.name}:${c.type}`), ["preview_expires_at:timestamp", "preview_role:varchar"]);

    const hash = await hashPassword("perfil-local-qa");
    const accounts = { comercial_qa: "comercializacion", reclamos_qa: "reclamos", admin2: "admin", admin3: "admin", gerente_qa: "gerente", operator_qa: "operator", validadora_qa: "validadora_campo", transport_qa: "transport" };
    for (const [username, role] of Object.entries(accounts)) {
      await pool.query("INSERT INTO app_users (username, full_name, email, role, password_hash, is_active) VALUES (?, ?, ?, ?, ?, 1)",
        [username, `QA ${username}`, `${username}@example.test`, role, hash]);
    }
    await pool.query("UPDATE app_users SET force_password_change = 0");

    httpServer = http.createServer(app);
    realtime = { "/ws/profile": initializeProfileRealtime({ server: httpServer }), "/ws/transport": initializeTransportRealtime({ server: httpServer }) };
    httpServer.on("upgrade", (request, socket, head) => {
      const wss = realtime[new URL(request.url, "http://localhost").pathname];
      if (!wss) return socket.destroy();
      wss.handleUpgrade(request, socket, head, (ws) => wss.emit("connection", ws, request));
    });
    await new Promise((resolve) => httpServer.listen(0, "127.0.0.1", resolve));
    const base = `http://127.0.0.1:${httpServer.address().port}`;

    const api = async (method, path, token, body) => {
      const response = await fetch(`${base}${path}`, { method, headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(body ? { "Content-Type": "application/json" } : {}) }, body: body ? JSON.stringify(body) : undefined });
      return { status: response.status, data: await response.json().catch(() => null), headers: response.headers };
    };
    const login = async (username, pass = "perfil-local-qa") => {
      const { status, data } = await api("POST", "/api/auth/login", null, { username, password: pass });
      assert.equal(status, 200, `login ${username}`);
      return data.token;
    };
    const connect = (path, token) => new Promise((resolve) => {
      const state = { messages: [], closed: null };
      state.socket = new WebSocket(`${base.replace("http", "ws")}${path}?token=${encodeURIComponent(token)}`);
      sockets.push(state.socket);
      state.done = new Promise((done) => state.socket.on("close", (code, reason) => { state.closed = { code, reason: String(reason) }; done(state.closed); resolve(state); }));
      state.socket.on("message", (raw) => { state.messages.push(JSON.parse(raw)); resolve(state); });
      state.socket.on("error", () => {});
    });
    const audits = async (token, action) => {
      const [[{ id }]] = await pool.query("SELECT id FROM auth_sessions WHERE token = ?", [hashToken(token)]);
      const [[{ total }]] = await pool.query("SELECT COUNT(*) AS total FROM audit_logs WHERE action = ? AND entity_type = 'session' AND entity_id = ?", [action, String(id)]);
      return total;
    };

    // Cuentas reales de cada perfil: ninguna puede iniciar el modo de prueba.
    const real = {};
    for (const [username, role] of Object.entries(accounts).filter(([, role]) => role !== "admin")) {
      real[role] = await login(username);
      assert.equal((await api("GET", "/api/auth/me", real[role])).data.user.role, role);
      assert.equal((await api("POST", "/api/auth/preview", real[role], { role: "operator" })).status, 403, `${role} no inicia prueba`);
    }

    // Campana de Gerencia: solo trabajos cerrados (hitos=1) y puede marcarlos como vistos.
    const [[operatorRow]] = await pool.query("SELECT id FROM app_users WHERE username = 'operator_qa'");
    await pool.query("INSERT INTO audit_logs (actor_user_id, action, entity_type, entity_id, summary) VALUES (?, 'LOTE_CERRADO', 'entrega', '1', 'Lote cerrado de prueba'), (?, 'inspeccion.details_updated', 'inspeccion', '2', 'Detalles de prueba')", [operatorRow.id, operatorRow.id]);
    const hitos = await api("GET", "/api/admin/team-activity?resumen=0&hitos=1&limit=10", real.gerente);
    assert.equal(hitos.status, 200);
    assert.deepEqual(hitos.data.items.map((item) => item.action), ["LOTE_CERRADO"]);
    assert.equal(hitos.data.unread, 1);
    assert.equal((await api("GET", "/api/admin/team-activity?resumen=0&limit=10", real.gerente)).data.items.length, 2);
    assert.equal((await api("POST", "/api/admin/team-activity/seen", real.gerente)).status, 200);
    assert.equal((await api("GET", "/api/admin/team-activity?resumen=0&hitos=1&limit=10", real.gerente)).data.unread, 0);
    assert.equal((await api("POST", "/api/admin/team-activity/seen", real.operator)).status, 403);

    // Consumo: cada petición queda a nombre de quien la hizo y con la pantalla que mandó la app.
    const { guardarConsumo } = await import("./consumoService.js");
    await guardarConsumo();
    await pool.query("DELETE FROM consumo_uso");
    await pool.query("DELETE FROM consumo_consultas");
    const adminConsumo = await login("admin2");
    const pedirConVista = (ruta, token, vista) => fetch(`${base}${ruta}`, { headers: { Authorization: `Bearer ${token}`, "X-Vista": vista } }).then((r) => r.text());
    await pedirConVista("/api/entregas/config", real.operator, "dashboard");
    await guardarConsumo();
    await pedirConVista("/api/entregas/config", real.operator, "dashboard");
    await pedirConVista("/api/entregas/lotes/987654", real.operator, "entregas");
    await api("GET", "/api/constancias", real.comercializacion);
    await api("GET", "/api/entregas/config", null);
    await fetch(`${base}/api/health`).then((r) => r.text());
    const consumo = (await api("GET", "/api/admin/team-activity/consumo", adminConsumo)).data;
    const deOperador = consumo.pantallas.filter((fila) => fila.id === Number(operatorRow.id));
    assert.deepEqual(deOperador.map((fila) => [fila.pantalla, fila.rol, fila.peticiones]).sort(), [["dashboard", "operator", 2], ["entregas", "operator", 1]]);
    assert.ok(deOperador.every((fila) => fila.bytes > 200));
    // La consulta de admin2 se cuenta al terminar de responder: todavía no sale en su propio resultado.
    assert.deepEqual(consumo.personas.map((persona) => persona.nombre).sort(), ["QA comercial_qa", "QA operator_qa"]);
    assert.ok(consumo.pantallas.some((fila) => fila.rol === "comercializacion" && fila.pantalla === "constancias"));
    // Sin sesión: el ingreso de admin2 y la consulta rechazada; /api/health no se cuenta.
    assert.equal(consumo.pantallas.filter((fila) => fila.id === 0).reduce((suma, fila) => suma + fila.peticiones, 0), 2);
    const consultas = Object.fromEntries(consumo.consultas.map((fila) => [fila.consulta, fila.peticiones]));
    assert.equal(consultas["GET /entregas/config"], 2);
    assert.equal(consultas["GET /entregas/lotes/:id"], 1);
    assert.ok(!Object.keys(consultas).some((consulta) => consulta.includes("987654")));
    assert.equal(consumo.previo, null);
    assert.equal(consumo.inicio, consumo.hasta);
    const unDia = (await api("GET", `/api/admin/team-activity/consumo?desde=${consumo.hasta}&hasta=${consumo.hasta}`, adminConsumo)).data;
    assert.equal(unDia.por, "hora");
    for (const rol of ["gerente", "operator", "comercializacion"]) assert.equal((await api("GET", "/api/admin/team-activity/consumo", real[rol])).status, 403);
    // El plano del Tablero: solo administración, y el navegador lo puede guardar.
    for (const rol of ["gerente", "operator", "comercializacion"]) assert.equal((await api("GET", "/api/claves/padron/lotes/tablero/ciudad", real[rol])).status, 403);
    const tablero = (await api("GET", "/api/admin/team-activity?tz=360", adminConsumo)).data.tablero;
    assert.deepEqual(tablero.celdas.map((celda) => [celda.area, celda.n, celda.cerrados]).sort(), [["entregas", 1, 1], ["inspecciones", 1, 0]]);

    // Tercera edad: solo administración la carga; revisar no guarda y cada carga reemplaza la anterior.
    const subirLista = async (token, abonados, aplicar) => {
      const libro = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(libro, XLSX.utils.aoa_to_sheet([["Abonados con tercera edad, al 4 de diciembre de 2026"], ["Abonado"], ...abonados.map((n) => [n])]), "Tercera edad");
      const cuerpo = new FormData();
      if (aplicar) cuerpo.append("aplicar", "1");
      cuerpo.append("lista", new Blob([XLSX.write(libro, { type: "buffer", bookType: "xlsx" })]), "Lista de Muñoz.xlsx");
      const respuesta = await fetch(`${base}/api/claves/tercera-edad`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: cuerpo });
      return { status: respuesta.status, data: await respuesta.json() };
    };
    for (const role of ["comercializacion", "reclamos", "gerente", "operator", "validadora_campo", "transport"]) {
      assert.equal((await subirLista(real[role], [1], true)).status, 403, `${role} no carga tercera edad`);
      assert.equal((await api("GET", "/api/claves/tercera-edad", real[role])).status, 403, `${role} no ve la lista`);
    }
    const muchos = Array.from({ length: 2500 }, (_, i) => i + 1);
    assert.equal((await subirLista(adminConsumo, muchos, false)).data.cambios.entran, 2500);
    assert.equal((await api("GET", "/api/claves/tercera-edad", adminConsumo)).data.total, 0);
    assert.equal((await subirLista(adminConsumo, muchos, true)).data.lista.total, 2500);
    const relevo = (await subirLista(adminConsumo, [2, 3, 9001], true)).data;
    assert.deepEqual([relevo.cambios.entran, relevo.cambios.salen], [1, 2498]);
    assert.deepEqual([relevo.lista.total, relevo.lista.corte, relevo.lista.archivo], [3, "2026-12-04", "Lista de Muñoz.xlsx"]);
    const [enBase] = await pool.query("SELECT abonado FROM tercera_edad_abonados ORDER BY abonado");
    assert.deepEqual(enBase.map((fila) => fila.abonado), ["2", "3", "9001"]);

    // Constancias: Comercialización las guarda; repetir la misma no crea otra; los demás no entran.
    const constancia = { clave: "999-101-19", tipo: "PERMISO", nombre: "José Ficticio Ñuñez", barrio: "Residencial Ficticia", fecha: "2026-11-30" };
    assert.equal((await api("POST", "/api/constancias", real.comercializacion, { ...constancia, nombre: "" })).status, 400);
    const guardada = await api("POST", "/api/constancias", real.comercializacion, { ...constancia, confirmada: true });
    assert.equal(guardada.status, 201);
    assert.deepEqual([guardada.data.nombre, guardada.data.fecha, guardada.data.creada_por], ["JOSÉ FICTICIO ÑUÑEZ", "2026-11-30", "QA comercial_qa"]);
    assert.equal((await api("POST", "/api/constancias", real.comercializacion, { ...constancia, confirmada: true })).data.id, guardada.data.id);
    // "Sí posee agua" sin una cuenta con agua en la clave pide confirmar.
    const conAgua = await api("POST", "/api/constancias", real.comercializacion, { ...constancia, clave: "999-101-22", tipo: "CON_AGUA" });
    assert.equal(conAgua.status, 409);
    const revisada = await api("GET", "/api/constancias/revisar?q=999%20101%2020", real.comercializacion);
    assert.deepEqual([revisada.data.clave, revisada.data.barrio, revisada.data.en_padron, revisada.data.anterior, revisada.data.abonados], ["999-101-20", "RESIDENCIAL FICTICIA", false, null, []]);
    assert.equal((await api("GET", "/api/constancias/revisar?q=999-101-19", real.comercializacion)).data.anterior.id, guardada.data.id);
    // El nombre escrito a mano queda ligado a la clave.
    assert.deepEqual((await api("GET", "/api/constancias/revisar?q=999-101-19", real.comercializacion)).data.nombres, [{ nombre: "JOSÉ FICTICIO ÑUÑEZ", origen: "constancia" }]);
    assert.equal((await api("GET", "/api/constancias/revisar?q=22351", real.comercializacion)).status, 400);
    assert.equal((await api("GET", "/api/constancias?q=ficticia%20999", real.comercializacion)).data.total, 1);
    assert.equal((await api("GET", "/api/constancias?q=100%25", real.comercializacion)).data.total, 0);
    // Lista por fecha (la última extendida va aparte), búsqueda por fecha y borrado con rastro.
    const vieja = await api("POST", "/api/constancias", real.comercializacion, { ...constancia, clave: "999-101-21-01", fecha: "2026-10-05", confirmada: true });
    const todas = (await api("GET", "/api/constancias", real.comercializacion)).data;
    assert.deepEqual([todas.items.map((item) => item.id), todas.ultima.id, todas.primero, todas.paginas], [[guardada.data.id, vieja.data.id], vieja.data.id, "2026-10-05", 1]);
    assert.equal((await api("GET", "/api/constancias?orden=ANTIGUAS", real.comercializacion)).data.items[0].id, vieja.data.id);
    for (const q of ["q=5%2F10%2F2026", "q=10%2F2026", "fecha=2026-10", "q=999-101-21", "q=21", "q=ficticia&fecha=2026-10-05"]) {
      assert.deepEqual((await api("GET", `/api/constancias?${q}`, real.comercializacion)).data.items.map((item) => item.id), [vieja.data.id], q);
    }
    assert.equal((await api("DELETE", `/api/constancias/${vieja.data.id}`, real.operator)).status, 403);
    assert.equal((await api("DELETE", `/api/constancias/${vieja.data.id}`, real.reclamos)).status, 403);
    assert.equal((await api("DELETE", `/api/constancias/${vieja.data.id}`, real.comercializacion)).status, 200);
    assert.equal((await api("DELETE", `/api/constancias/${vieja.data.id}`, real.comercializacion)).status, 404);
    assert.equal((await api("GET", "/api/constancias", real.comercializacion)).data.ultima.id, guardada.data.id);
    const [[rastro]] = await pool.query("SELECT details_json FROM audit_logs WHERE action = 'constancia.eliminada'");
    assert.equal(JSON.parse(rastro.details_json).clave, "999-101-21-01");
    for (const role of ["reclamos", "gerente", "operator", "validadora_campo", "transport"]) {
      assert.equal((await api("GET", "/api/constancias", real[role])).status, 403, `${role} no ve constancias`);
      assert.equal((await api("POST", "/api/constancias", real[role], { ...constancia, confirmada: true })).status, 403, `${role} no extiende constancias`);
    }

    // Reclamos desde Comercialización: su ventanilla sí, las pantallas de la oficina no.
    const ventanilla = await api("GET", "/api/reclamos-comercial", real.comercializacion);
    assert.deepEqual([ventanilla.status, ventanilla.data.conteos], [200, { ABIERTOS: 0, CERRADOS: 0, TODOS: 0 }]);
    const anotado = await api("POST", "/api/reclamos-comercial", real.comercializacion, { clase: "entrega", clave_catastral: "999-101-19", motivo: "NO_LLEGO" });
    assert.deepEqual([anotado.status, anotado.data.reclamos[0].clave_catastral, anotado.data.reclamos[0].created_by_nombre], [201, "999-101-19", "QA comercial_qa"]);
    assert.deepEqual((await api("GET", "/api/reclamos-comercial/buscar?q=999-101-19", real.comercializacion)).data.coincidencias[0].reclamos.map((item) => item.id), [anotado.data.reclamos[0].id]);
    assert.equal((await api("POST", `/api/entregas/reclamos/${anotado.data.reclamos[0].id}/cerrar`, real.comercializacion, {})).status, 403);
    for (const role of ["reclamos", "gerente", "operator", "validadora_campo", "transport"]) assert.equal((await api("GET", "/api/reclamos-comercial", real[role])).status, 403, role);

    // Fallas del equipo: lo que el servidor rechaza y lo que el teléfono anotó sin señal.
    const adminFallas = await login("admin", "preview-local-qa");
    const plano = await fetch(`${base}/api/claves/padron/lotes/tablero/ciudad`, { headers: { Authorization: `Bearer ${adminFallas}` } });
    assert.equal(plano.headers.get("cache-control"), "private, max-age=86400");
    assert.deepEqual(Object.keys(await plano.json()), ["nota", "m", "q"], "sin el trazado de la red de agua");
    const antes = (await api("GET", "/api/fallas", adminFallas)).data.sin_revisar;
    assert.equal((await api("POST", "/api/entregas/lotes/999999/cerrar", real.operator, { total_sobrantes: 0 })).status, 404);
    assert.equal((await api("POST", "/api/fallas", real.validadora_campo, { fallas: [{ metodo: "POST", ruta: "/map-points", ocurrido_en: new Date().toISOString(), veces: 2 }] })).status, 201);
    await new Promise((resolve) => setTimeout(resolve, 400)); // el registro del servidor es posterior a la respuesta
    const fallas = await api("GET", "/api/fallas", adminFallas);
    assert.equal(fallas.status, 200);
    const cierre = fallas.data.items.find((item) => item.accion === "Cerrar lote #999999");
    assert.ok(cierre, "la falla del cierre quedó registrada");
    assert.deepEqual([cierre.tipo, cierre.codigo, cierre.origen, cierre.user_rol], ["rechazada", 404, "servidor", "operator"]);
    const sinSenal = fallas.data.items.find((item) => item.tipo === "sin_conexion");
    assert.deepEqual([sinSenal.accion, sinSenal.veces, sinSenal.origen], ["Guardar punto GPS", 2, "dispositivo"]);
    assert.equal(fallas.data.sin_revisar, antes + 2);
    assert.equal((await api("GET", "/api/fallas", real.gerente)).status, 200);
    assert.equal((await api("POST", "/api/fallas/revisadas", real.gerente, { todas: true })).status, 403);
    assert.equal((await api("GET", "/api/fallas", real.operator)).status, 403);
    assert.equal((await api("POST", "/api/fallas/revisadas", adminFallas, { todas: true })).data.revisadas, antes + 2);
    assert.equal((await api("GET", "/api/fallas", adminFallas)).data.sin_revisar, 0);
    assert.equal((await api("POST", "/api/auth/logout", adminFallas)).status, 200);

    // Administrador con dos sesiones independientes; solo la sesión A cambia de perfil.
    const adminA = await login("admin", "preview-local-qa");
    const adminB = await login("admin", "preview-local-qa");
    for (const role of PREVIEW_ROLES) {
      const before = Date.now();
      const started = await api("POST", "/api/auth/preview", adminA, { role });
      assert.equal(started.status, 200, `inicia ${role}`);
      assert.equal(started.headers.get("clear-site-data"), '"cache"');
      const me = (await api("GET", "/api/auth/me", adminA)).data.user;
      assert.equal(me.role, role);
      assert.equal(me.preview.expired, false, `${role} no vence al iniciar aunque MySQL use ${mysqlZone}`);
      const minutes = (Date.parse(me.preview.expires_at) - before) / 60000;
      assert.ok(minutes > 14.5 && minutes < 15.5, `${role} vence en 15 minutos (fueron ${minutes.toFixed(2)})`);
      // El frontend recarga cuando cambia expires_at: debe ser idéntico entre consultas.
      await new Promise((resolve) => setTimeout(resolve, 1100));
      assert.equal((await api("GET", "/api/auth/me", adminA)).data.user.preview.expires_at, me.preview.expires_at, `${role} expires_at estable`);
      assert.equal((await api("GET", "/api/auth/me", adminB)).data.user.role, "admin");

      // Lecturas: la prueba nunca permite lo que la cuenta real del perfil no puede leer.
      let allowed = 0;
      for (const path of READS) {
        const [preview, account] = [await api("GET", path, adminA), await api("GET", path, real[role])];
        assert.equal(preview.headers.get("cache-control"), "private, no-store", `${role} ${path} sin caché`);
        if (preview.status === 200) { allowed += 1; assert.equal(account.status, 200, `${role} ${path}: prueba ${preview.status}, cuenta ${account.status}`); }
      }
      assert.ok(allowed > 0, `${role} conserva al menos una lectura`);

      // Escrituras bloqueadas aunque la cuenta real sí pueda escribir.
      const write = await api("POST", "/api/entregas/lotes", adminA, { barrio_nombre: "BO. EL CENTRO", total_asignadas: 1 });
      assert.equal(write.status, 403);
      assert.match(write.data.message, /Modo de prueba/);
      assert.equal((await api("POST", "/api/auth/preview", adminA, { role: "operator" })).status, 403, "sin cambios anidados");
      assert.equal((await api("POST", "/api/auth/change-password", adminA, { currentPassword: "preview-local-qa", newPassword: "otra-clave-qa-123" })).status, 403);

      const ended = await api("DELETE", "/api/auth/preview", adminA);
      assert.equal(ended.status, 200);
      assert.equal(ended.data.user.role, "admin");
      assert.equal(ended.data.user.preview, undefined);
    }
    assert.equal(await audits(adminA, "auth.preview_started"), PREVIEW_ROLES.length);
    assert.equal(await audits(adminA, "auth.preview_ended"), PREVIEW_ROLES.length);
    const [[{ role: storedRole }]] = await pool.query("SELECT role FROM app_users WHERE username = 'admin'");
    assert.equal(storedRole, "admin");

    // Dos inicios simultáneos en la misma sesión: el bloqueo FOR UPDATE deja pasar solo uno.
    const adminC = await login("admin2");
    const race = await Promise.all([api("POST", "/api/auth/preview", adminC, { role: "gerente" }), api("POST", "/api/auth/preview", adminC, { role: "operator" })]);
    assert.deepEqual(race.map((r) => r.status).sort(), [200, 403]);
    assert.equal(await audits(adminC, "auth.preview_started"), 1);
    const winner = race.find((r) => r.status === 200).data.user.role;
    assert.equal((await api("GET", "/api/auth/me", adminC)).data.user.role, winner);
    assert.equal((await api("DELETE", "/api/auth/preview", adminC)).status, 200);

    // Vencimiento real con el reloj de MySQL; el cálculo anterior con el reloj de Node no lo detectaba.
    // El primer ingreso de una cuenta se marca para la bienvenida; el siguiente ya no.
    const firstLogin = await api("POST", "/api/auth/login", null, { username: "admin3", password: "perfil-local-qa" });
    assert.equal(firstLogin.data.user.first_login, true);
    const secondLogin = await api("POST", "/api/auth/login", null, { username: "admin3", password: "perfil-local-qa" });
    assert.equal(secondLogin.data.user.first_login, false);
    const adminD = secondLogin.data.token;
    await pool.query("UPDATE app_users SET force_password_change = 1 WHERE username = 'admin3'");
    assert.equal((await api("POST", "/api/auth/preview", adminD, { role: "gerente" })).status, 403, "cambio de contraseña pendiente");
    // Equivocarse en la contraseña actual responde 400 y no cierra la sesión (la app sale con cualquier 401).
    const cambio = (current_password) => api("POST", "/api/auth/change-password", adminD, { current_password, new_password: "rio-verde-2026" });
    assert.equal((await cambio("equivocada")).status, 400);
    assert.equal((await api("GET", "/api/auth/me", adminD)).data.user.force_password_change, true);
    assert.equal((await cambio("perfil-local-qa")).data.user.force_password_change, false);
    await login("admin3", "rio-verde-2026");
    const profileSocket = await connect("/ws/profile", adminD);
    const transportSocket = await connect("/ws/transport", adminD);
    const otherSession = await connect("/ws/profile", adminB);
    assert.equal(profileSocket.messages[0]?.type, "profile.connected");
    assert.equal(transportSocket.messages[0]?.type, "transport.connected");
    assert.equal((await api("POST", "/api/auth/preview", adminD, { role: "transport" })).status, 200);
    assert.equal((await profileSocket.done).code, 1008, "socket de perfil cerrado al cambiar de modo");
    assert.equal((await transportSocket.done).code, 1008, "socket de transporte cerrado al cambiar de modo");
    assert.equal(otherSession.closed, null, "otra sesión del mismo administrador sigue conectada");
    assert.equal((await connect("/ws/transport", adminD)).closed?.code, 1008, "sin sockets nuevos durante la prueba");
    assert.equal((await connect("/ws/profile", adminD)).closed?.code, 1008);

    await pool.query("UPDATE auth_sessions SET preview_expires_at = NOW() - INTERVAL 1 SECOND WHERE token = ?", [hashToken(adminD)]);
    const [[raw]] = await pool.query("SELECT preview_expires_at FROM auth_sessions WHERE token = ?", [hashToken(adminD)]);
    if (nodeOffset < 0) {
      assert.equal(new Date(raw.preview_expires_at).getTime() <= Date.now(), false,
        "el entorno reproduce el desfase: con el reloj de Node la prueba vencida seguiría activa horas");
    }
    const expired = await api("GET", "/api/transport", adminD);
    assert.equal(expired.status, 403);
    assert.match(expired.data.message, /venció/);
    const meExpired = (await api("GET", "/api/auth/me", adminD)).data.user;
    assert.equal(meExpired.role, "transport");
    assert.equal(meExpired.preview.expired, true);
    assert.equal((await api("POST", "/api/auth/preview", adminD, { role: "gerente" })).status, 403, "vencida no se cambia a otro perfil");
    const back = await api("DELETE", "/api/auth/preview", adminD);
    assert.equal(back.status, 200);
    assert.equal(back.data.user.role, "admin");
    assert.equal((await api("GET", "/api/transport", adminD)).status, 200);
    const reconnected = await connect("/ws/transport", adminD);
    assert.equal(reconnected.messages[0]?.type, "transport.connected", "al volver, los sockets se aceptan otra vez");
    const [[endedAudit]] = await pool.query("SELECT details_json FROM audit_logs WHERE action = 'auth.preview_ended' ORDER BY id DESC LIMIT 1");
    const details = JSON.parse(endedAudit.details_json);
    assert.equal(details.previous_role, "transport");
    assert.equal(details.effective_role, "admin");

    // Cerrar sesión desde una prueba vencida también funciona.
    assert.equal((await api("POST", "/api/auth/preview", adminD, { role: "operator" })).status, 200);
    await pool.query("UPDATE auth_sessions SET preview_expires_at = NOW() - INTERVAL 1 SECOND WHERE token = ?", [hashToken(adminD)]);
    assert.equal((await api("POST", "/api/auth/logout", adminD)).status, 200);
    assert.equal((await api("GET", "/api/auth/me", adminD)).status, 401);

    // Reclamos solo recibe la señal de su campana. El contenido se lee con su sesión.
    const campana = await connect("/ws/profile", real.reclamos);
    assert.deepEqual(campana.messages, [{ type: "profile.avisos" }]);
    const [alta] = await pool.query("INSERT INTO entrega_reclamos (clave_catastral, motivo, estado) VALUES ('99-01-01','OTRO','SIN_RESPUESTA')");
    const responder = () => api("POST", `/api/entregas/reclamos/${alta.insertId}/respuesta`, real.operator, { respuesta: "Ya fue entregada" });
    const senal = new Promise(resolve => campana.socket.once("message", raw => resolve(JSON.parse(raw))));
    assert.equal((await responder()).status, 200);
    assert.deepEqual(await Promise.race([senal, new Promise(resolve => setTimeout(resolve, 3000))]), { type: "profile.avisos" });
    assert.equal((await responder()).status, 200);
    const avisos = (await api("GET", "/api/profile/avisos", real.reclamos)).data.filter(m => m.reclamo_id === alta.insertId);
    assert.equal(avisos.length, 1);
    assert.match(avisos[0].body, /Ya fue entregada/);
    assert.equal(avisos[0].read_at, null);
    campana.socket.close();

    console.log(`QA MySQL verificado: ${database} (MySQL ${mysqlZone}, Node UTC${nodeOffset >= 0 ? "+" : ""}${nodeOffset / 60})`);
  } finally {
    for (const socket of sockets) socket.terminate();
    for (const wss of Object.values(realtime || {})) for (const client of wss.clients) client.terminate();
    if (httpServer) await new Promise((resolve) => { httpServer.closeAllConnections?.(); httpServer.close(resolve); });
    if (pool) await pool.end();
    await root.query("SET GLOBAL time_zone = ?", [originalZone]);
    if (process.env.ENTREGAS_QA_KEEP !== "1") {
      assert.match(database, /^aguaschol_preview_test_\d+$/);
      await root.query(`DROP DATABASE IF EXISTS \`${database}\``);
    }
    await root.end();
  }
});
