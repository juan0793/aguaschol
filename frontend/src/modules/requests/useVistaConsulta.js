import { useLayoutEffect, useRef, useState } from "react";

// Solo preferencias de navegación. Las cuentas y selecciones de fichas no se guardan.
export function useFiltro(memoria, campo, inicial) {
  const [valor, cambiar] = useState(() => memoria[campo] ?? inicial);
  useLayoutEffect(() => { memoria[campo] = valor; }, [memoria, campo, valor]);
  return [valor, cambiar];
}

export function usePosicionTabla(memoria, filas) {
  const ref = useRef(null);
  const lista = filas > 0;
  useLayoutEffect(() => {
    const tabla = ref.current;
    if (!tabla || !lista) return;
    tabla.scrollTop = memoria.arriba ?? 0;
    tabla.scrollLeft = memoria.izquierda ?? 0;
    const guardar = () => {
      memoria.arriba = tabla.scrollTop;
      memoria.izquierda = tabla.scrollLeft;
    };
    return guardar;
  }, [memoria, lista]);
  return ref;
}
