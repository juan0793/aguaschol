import { env } from "../config/env.js";
import { getAguasServiceReport, getMasterRecords } from "./claveLookupService.js";
import { compararLotesPadron } from "./padronLotesService.js";
import { tableroCortes } from "./tableroCortes.js";

// Al arrancar se deja en memoria lo que abre el Tablero, para que la primera persona que
// entra después de un despliegue no espere a que se lean los cortes viejos.
export async function prepararTablero() {
  if (env.useMemoryDb || !getMasterRecords().length) return;
  const inicio = Date.now();
  await getAguasServiceReport();
  await compararLotesPadron();
  await tableroCortes({}, { preparar: true });
  console.log(`Tablero preparado en ${((Date.now() - inicio) / 1000).toFixed(1)} s.`);
}
