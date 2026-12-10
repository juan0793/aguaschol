import { useEffect, useRef, useState } from "react";

// Una cifra que cuenta hasta su valor nuevo cuando cambia (unos 320 ms, salida suave).
// Con "reducir movimiento" o la pestaña oculta salta directo al valor.
export function useCifraViva(valor, duracion = 320) {
  const numero = Number(valor) || 0;
  const [mostrado, setMostrado] = useState(numero);
  const anterior = useRef(numero);

  useEffect(() => {
    const desde = anterior.current;
    anterior.current = numero;
    if (desde === numero) return undefined;
    const quieto = typeof window === "undefined"
      || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches
      || document.visibilityState === "hidden";
    if (quieto) {
      setMostrado(numero);
      return undefined;
    }
    let cuadro = 0;
    const inicio = performance.now();
    const paso = (ahora) => {
      const avance = Math.min(1, (ahora - inicio) / duracion);
      setMostrado(desde + (numero - desde) * (1 - (1 - avance) ** 3));
      if (avance < 1) cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);
    // Si el navegador no pinta (pestaña en segundo plano), igual termina en el valor.
    const respaldo = setTimeout(() => setMostrado(numero), duracion + 80);
    return () => { cancelAnimationFrame(cuadro); clearTimeout(respaldo); };
  }, [numero, duracion]);

  return mostrado;
}
