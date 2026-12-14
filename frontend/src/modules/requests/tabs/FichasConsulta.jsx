import { useEffect, useRef, useState } from "react";
import FichaAbonado from "../../dashboard/FichaAbonado";
import AccionesFicha from "../../dashboard/AccionesFicha";

// Cada instancia pertenece a una selección fija (key en el panel del barrio).
export default function FichasConsulta({ ids, apiFetch, individual, documento, cerrar }) {
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState("");
  const [intento, setIntento] = useState(0);
  const solicitud = useRef({ ids, apiFetch });
  useEffect(() => {
    const controller = new AbortController();
    const { ids, apiFetch } = solicitud.current;
    async function cargar() {
      const fichas = [];
      for (let i = 0; i < ids.length; i += 30) {
        const grupo = ids.slice(i, i + 30);
        const params = new URLSearchParams({ fichas: JSON.stringify(grupo) });
        const res = await apiFetch("/claves/padron/lotes/tablero?" + params, { signal: controller.signal });
        const body = await res.json();
        if (controller.signal.aborted) return;
        if (!res.ok) throw new Error(body.message || "No se pudo consultar el historial.");
        const cortes = body.lotes.map(lote => ({ ...lote, datos: lote.disponible }));
        if (!cortes.length || (i && fichas[0].actual.codigo !== cortes[0].codigo)) {
          throw new Error("Cambió el padrón. Actualizá la consulta.");
        }
        for (const id of grupo) {
          const fila = body.filas.find(f => f.nombre === id);
          if (!fila) throw new Error("No se encontró el abonado " + id + " en el corte actual.");
          fichas.push({ fila, cortes, actual: cortes[0], anterior: cortes[1], incompleto: body.incompleto });
        }
      }
      setDatos(fichas);
    }
    const timer = setTimeout(() => cargar().catch(e => {
      if (!controller.signal.aborted) setError(e.message);
    }), individual ? 0 : 300);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [intento]);

  if (datos && individual) return <FichaAbonado {...datos[0]} cerrar={cerrar} />;
  return <div className="pq-abo-lote">
    {!individual && !documento && <strong>{ids.length} {ids.length === 1 ? "ficha" : "fichas"}</strong>}
    {error ? <><span role="alert">{error}</span><button type="button" onClick={() => {
      setError(""); setIntento(n => n + 1);
    }}>Reintentar</button></> : datos ? <AccionesFicha datos={documento ? datos[0] : datos} /> : <span role="status">Consultando historial…</span>}
    <button type="button" onClick={cerrar}>{documento ? "Cerrar" : individual ? "Cancelar" : "Quitar selección"}</button>
  </div>;
}
