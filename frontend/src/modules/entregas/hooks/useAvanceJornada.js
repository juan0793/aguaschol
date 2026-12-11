import { useCallback, useEffect, useRef, useState } from "react";

// Datos de la pestaña Hoy (y de "El equipo hoy" del Resumen): los lotes del día,
// uno por uno, para el medidor, las filas por técnico y la bitácora. Lo de otros
// días vive en Anteriores. El avance del mes va aparte: si falla, Hoy sigue.
const LIMITE_LOTES_HOY = 100;

export const useAvanceJornada = (api, { activo = true, fecha = "", conMes = true } = {}) => {
  const [data, setData] = useState({ lotesHoy: [], resumenHoy: null, totalHoy: 0, mes: null, actualizado: null });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const requestId = useRef(0);

  const load = useCallback(async () => {
    if (!activo || !fecha) return;
    const id = ++requestId.current;
    setLoading(true);
    setError("");
    try {
      const [hoy, mes] = await Promise.all([
        api.lotes({ fecha_desde: fecha, fecha_hasta: fecha, limit: LIMITE_LOTES_HOY }),
        conMes && api.avanceMes ? api.avanceMes().catch(() => null) : Promise.resolve(null)
      ]);
      if (id !== requestId.current) return; // respuesta obsoleta
      setData({
        lotesHoy: hoy.items || [],
        resumenHoy: hoy.resumen || null,
        totalHoy: Number(hoy.total) || 0,
        mes,
        actualizado: new Date()
      });
    } catch (reason) {
      if (id === requestId.current) setError(reason.message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [activo, api, conMes, fecha]);

  useEffect(() => { load(); }, [load]);

  return { ...data, loading, error, reload: load };
};
