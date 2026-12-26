import { useEffect, useRef, useState } from "react";

// Consulta al entrar, cada `cadaMs` con la pestaña a la vista y al volver a ella; con la
// pestaña oculta no consulta. La función puede llegar nueva en cada redibujo: va por ref
// para que el intervalo no se reinicie.
// Con `memoria` y `clave`, lo último consultado queda para la próxima visita a la pantalla.
export function useSondeo(consultar, { cadaMs = 60_000, memoria = null, clave = "" } = {}) {
  const [estado, setEstado] = useState(() => ({ datos: memoria?.[clave] ?? null, fallo: false }));
  const ref = useRef(consultar);
  ref.current = consultar;
  const memoriaRef = useRef(memoria);
  memoriaRef.current = memoria;
  const activo = Boolean(consultar);

  useEffect(() => {
    if (!activo) return undefined;
    let vivo = true;
    let enCurso = false;
    const cargar = async () => {
      if (enCurso || document.hidden) return;
      enCurso = true;
      try {
        const datos = await ref.current();
        if (memoriaRef.current) memoriaRef.current[clave] = datos;
        // Si nada cambió no se vuelve a pintar.
        if (vivo) setEstado((actual) => (!actual.fallo && JSON.stringify(actual.datos) === JSON.stringify(datos) ? actual : { datos, fallo: false }));
      } catch {
        if (vivo) setEstado((actual) => ({ ...actual, fallo: true }));
      } finally {
        enCurso = false;
      }
    };
    cargar();
    const reloj = window.setInterval(cargar, cadaMs);
    const alVolver = () => { if (!document.hidden) cargar(); };
    document.addEventListener("visibilitychange", alVolver);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
    };
  }, [activo, cadaMs, clave]);

  return estado;
}
