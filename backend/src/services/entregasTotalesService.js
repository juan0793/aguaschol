// Lectura de los totales de facturas corregidos a mano, por código de barrio.
import { getPool } from "../config/db.js";

export const leerTotalesBarrio = async () => {
  const [filas] = await getPool().query(
    "SELECT barrio_codigo, facturas, nota, actualizado_por_nombre, updated_at FROM entrega_barrio_facturas"
  );
  return new Map(filas.map((fila) => [String(fila.barrio_codigo), {
    facturas: Number(fila.facturas),
    nota: fila.nota || "",
    por: fila.actualizado_por_nombre || "",
    en: fila.updated_at ? new Date(fila.updated_at).toISOString() : null
  }]));
};
