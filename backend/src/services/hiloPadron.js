import { Worker } from "node:worker_threads";
import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { resolverTarea } from "./cortesPadron.js";
import { r2PadronService } from "./r2PadronService.js";

// Abrir un padrón viejo ocupa el procesador varios cientos de milisegundos. En el hilo
// principal detenía a toda la app; aquí se hace en un hilo aparte, que se cierra tras un
// rato sin trabajo para devolver su memoria.
const OCIO_MS = 30_000;
const ARCHIVO = new URL("./hiloPadron.worker.js", import.meta.url);

export function crearHilo({ archivo = ARCHIVO, ocioMs = OCIO_MS } = {}) {
  let hilo = null;
  let cierre = null;
  let siguiente = 0;
  const espera = new Map();

  const soltar = (error) => {
    clearTimeout(cierre);
    hilo = null;
    for (const { reject } of espera.values()) reject(error);
    espera.clear();
  };
  const abrir = () => {
    const nuevo = new Worker(archivo);
    // No mantiene vivo al proceso por sí solo.
    nuevo.unref();
    nuevo.on("message", ({ id, resultado, error }) => {
      const tarea = espera.get(id);
      espera.delete(id);
      if (error) tarea?.reject(new Error(error));
      else tarea?.resolve(resultado);
      if (!espera.size && hilo === nuevo) {
        nuevo.unref();
        clearTimeout(cierre);
        cierre = setTimeout(() => { hilo = null; nuevo.terminate(); }, ocioMs);
        cierre.unref();
      }
    });
    const caido = (error) => { if (hilo === nuevo) soltar(Object.assign(error, { hiloCaido: true })); };
    nuevo.on("error", caido);
    nuevo.on("exit", () => caido(new Error("El hilo del padrón se cerró.")));
    return nuevo;
  };
  return (tarea) => new Promise((resolve, reject) => {
    clearTimeout(cierre);
    hilo ??= abrir();
    hilo.ref();
    const id = ++siguiente;
    espera.set(id, { resolve, reject });
    hilo.postMessage({ id, tarea });
  });
}

const enHilo = crearHilo();

// Con una base o un almacén de prueba se calcula aquí mismo: el hilo abre los suyos.
export function calcularPadron(tarea, { pool, r2 }) {
  const propios = !env.useMemoryDb && r2 === r2PadronService && pool === getPool();
  return propios ? enHilo(tarea) : resolverTarea(tarea, { pool, r2 });
}
