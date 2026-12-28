import { useEffect, useRef } from "react";

// Una ventana (<dialog>) que se cierra con Escape o tocando fuera. El segundo toque del doble
// clic que la abrió no la cierra.
export default function useDialogo(onCerrar, ocupado = false) {
  const ref = useRef(null);
  const abierto = useRef(0);
  const actual = useRef({});
  actual.current = { onCerrar, ocupado };
  useEffect(() => {
    const dialogo = ref.current;
    dialogo.showModal();
    abierto.current = performance.now();
    return () => dialogo.close();
  }, []);
  const cerrar = () => { if (!actual.current.ocupado) actual.current.onCerrar(); };
  return {
    ref,
    onCancel: (event) => { if (event.target !== ref.current) return; event.preventDefault(); cerrar(); },
    onMouseDown: (event) => { if (event.target === ref.current && event.detail < 2 && event.timeStamp - abierto.current > 450) cerrar(); }
  };
}
