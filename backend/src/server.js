import app from "./app.js";
import fs from "node:fs/promises";
import http from "node:http";
import net from "node:net";
import { startDatabaseReconnectLoop } from "./config/db.js";
import { env, validateRuntimeEnv } from "./config/env.js";
import { initializeTransportRealtime } from "./services/transportRealtimeService.js";
import { initializeProfileRealtime } from "./services/profileRealtimeService.js";
import { startTelegramBot } from "./services/telegramBotService.js";
import { startEntregasReminders } from "./services/entregasReminderService.js";
import { startServiciosAlerta } from "./services/serviciosAlertaService.js";
import { startNotesPurge } from "./services/notesService.js";
import { iniciarConsumo } from "./services/consumoService.js";
import { prepararCobranza } from "./controllers/cobranzaController.js";
import { prepararTablero } from "./services/prepararTablero.js";
import { prepararConsulta } from "./services/consultaCuentas.js";
import { syncAlcaldiaWithR2 } from "./services/claveLookupService.js";

// Node abandona una conexión saliente a los 250 ms si el destino tiene IPv4 e IPv6. Railway no sale
// por IPv6 y Telegram está a ~140 ms: un solo paquete perdido daba "fetch failed". TCP lo reenvía a 1 s y a 3 s.
net.setDefaultAutoSelectFamilyAttemptTimeout(4000);

try {
  validateRuntimeEnv();
  await fs.mkdir(env.uploadDir, { recursive: true });
  await startDatabaseReconnectLoop();
  // En segundo plano para no demorar el healthcheck: son ~3 MB comprimidos.
  syncAlcaldiaWithR2()
    .then((result) => console.log(`Padron de Alcaldia: ${result.total_records} registros (origen ${result.source}${result.seeded ? ", copiado a R2" : ""}).`))
    .catch((error) => console.error("No se pudo sincronizar el padron de Alcaldia con R2:", error.message))
    // Después de bajarlo: los índices se arman por padrón y uno nuevo obliga a rehacerlos.
    .then(prepararConsulta).catch((error) => console.error("No se pudo preparar Buscar clave:", error.message));
  const server = http.createServer(app);
  const transportRealtime = initializeTransportRealtime({ server });
  const profileRealtime = initializeProfileRealtime({ server });
  server.on("upgrade", (request, socket, head) => {
    const { pathname } = new URL(request.url, "http://localhost");
    const realtime = pathname === "/ws/profile" ? profileRealtime : pathname === "/ws/transport" ? transportRealtime : null;

    if (!realtime) {
      socket.destroy();
      return;
    }

    realtime.handleUpgrade(request, socket, head, (websocket) => {
      realtime.emit("connection", websocket, request);
    });
  });
  startTelegramBot();
  startEntregasReminders();
  startServiciosAlerta();
  startNotesPurge();
  iniciarConsumo();
  server.listen(env.port, () => {
    console.log(`Backend ejecutandose en puerto ${env.port}`);
    prepararCobranza().catch((error) => console.error("No se pudo preparar Cobranza:", error.message))
      .then(prepararTablero).catch((error) => console.error("No se pudo preparar el Tablero:", error.message));
  });
} catch (error) {
  console.error("No fue posible iniciar el backend:", error.message);
  process.exit(1);
}
