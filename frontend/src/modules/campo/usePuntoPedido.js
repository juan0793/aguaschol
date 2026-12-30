import { useEffect } from "react";

// Abre un punto pedido desde la campana: pasa a su jornada y, cuando sus puntos llegan, lo selecciona.
export function usePuntoPedido({ puntoPedido, setPuntoPedido, enMapa, jornadas, jornadaActiva, puntos, setMapDiaryDateKey, seleccionar, showAlert }) {
  useEffect(() => {
    if (!puntoPedido || !enMapa) return;
    if (puntos.some((punto) => Number(punto.id) === Number(puntoPedido.id))) {
      setPuntoPedido(null);
      seleccionar(Number(puntoPedido.id));
    } else if (puntoPedido.jornada !== jornadaActiva && jornadas.some(({ key }) => key === puntoPedido.jornada)) {
      setMapDiaryDateKey(puntoPedido.jornada);
    }
  }, [puntoPedido, enMapa, jornadas, jornadaActiva, puntos]);
  // Un punto eliminado o de otra jornada no deja el pedido esperando para después.
  useEffect(() => {
    if (!puntoPedido) return undefined;
    const reloj = window.setTimeout(() => { setPuntoPedido(null); showAlert("No se encontró ese punto GPS; puede haberse eliminado."); }, 12000);
    return () => window.clearTimeout(reloj);
  }, [puntoPedido]);
}
