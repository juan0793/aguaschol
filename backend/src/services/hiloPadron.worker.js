import { parentPort } from "node:worker_threads";
import mysql from "mysql2/promise";
import { configConexion } from "../config/db.js";
import { resolverTarea } from "./cortesPadron.js";
import { r2PadronService } from "./r2PadronService.js";

// Una tarea a la vez: dos padrones abiertos a la par solo duplican la memoria.
let pool = null;
let turno = Promise.resolve();
parentPort.on("message", ({ id, tarea }) => {
  turno = turno.then(async () => {
    try {
      pool ??= mysql.createPool({ ...configConexion(), connectionLimit: 1 });
      parentPort.postMessage({ id, resultado: await resolverTarea(tarea, { pool, r2: r2PadronService }) });
    } catch (error) {
      parentPort.postMessage({ id, error: error.message || "No se pudo leer el corte." });
    }
  });
});
