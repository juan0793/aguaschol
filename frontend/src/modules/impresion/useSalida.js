import { useCallback, useState } from "react";
import { PIEZA_PERDIDA, esPiezaPerdida } from "../../utils/appVersion";

// Imprimir o guardar desde una pantalla: salir("imprimir" | "pdf", () => documento, clave).
// `armar` puede bajar su hoja con import(): nada de esto pesa hasta el clic. `ocupado` es la
// clave de lo que se está preparando, para apagar su botón.
export function useSalida(notify) {
  const [ocupado, setOcupado] = useState("");
  const salir = useCallback(async (modo, armar, clave = modo) => {
    setOcupado(clave);
    try {
      const [{ salida }, doc] = await Promise.all([import("./salida"), armar()]);
      return doc ? await salida(doc, modo) : null;
    } catch (error) {
      // Sin avisos propios en la pantalla, el fallo se dice igual.
      (notify || window.alert)(esPiezaPerdida(error) ? PIEZA_PERDIDA : error?.message || "No se pudo preparar el documento.");
      return null;
    } finally {
      setOcupado("");
    }
  }, [notify]);
  return { salir, ocupado };
}
