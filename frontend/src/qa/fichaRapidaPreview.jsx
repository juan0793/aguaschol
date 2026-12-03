import React, { useState } from "react";
import ReactDOM from "react-dom/client";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import FichaRapidaDialog from "../modules/clandestinos/components/FichaRapidaDialog";

// Banco de la Ficha rápida (POST /api/clandestinos/fichas/rapidas) con datos de
// mentira: claves 99-…, ningún nombre del padrón. Abre `qa-ficha-rapida.html`.
// - window.__enviado guarda el último cuerpo enviado.
const DICTAMENES = ["clandestino", "clandestino", "sin_determinar", "registrado"];
const leer = (texto) => {
  const vistas = new Set();
  return texto.split(/\r?\n/).map((linea, i) => ({ linea: i + 1, texto: linea.trim() })).filter((fila) => fila.texto).map((fila) => {
    const clave = fila.texto.match(/\d{1,3}[-\s]\d{1,3}[-\s]\d{1,3}(?:[-\s]\d{1,3})?/)?.[0]?.replace(/\s/g, "-") || "";
    const abonado = !clave ? fila.texto.match(/^\d{3,7}$/)?.[0] || "" : "";
    const final = clave || (abonado ? `99-70-${abonado.slice(-2)}-01` : "");
    if (!final) return { ...fila, estado: "sin_clave", motivo: "No se encontró una clave ni un abonado en el renglón." };
    if (vistas.has(final)) return { ...fila, clave: final, estado: "repetida", motivo: `Ya está en el renglón ${[...vistas].indexOf(final) + 1}.` };
    vistas.add(final);
    const n = Number(final.replace(/\D/g, "")) % 7;
    if (n === 0 || n === 5) {
      const impresa = n === 0;
      return { ...fila, clave: final, estado: "existente", ficha_etapa: impresa ? "confirmed" : "pending", nombre: "Propietario de prueba", barrio: "Bo. de Prueba", incluir: true,
        motivo: impresa ? "Ya tiene ficha (#812); su aviso ya se imprimió. Si la dejas marcada, se imprime otra vez." : "Ya tiene ficha (#813); se suma al lote de avisos.",
        ficha: { id: impresa ? 812 : 813, etapa: impresa ? "confirmed" : "pending", creada: "2026-11-02T15:10:00Z", ficha_impresa: impresa ? "2026-11-05T16:30:00Z" : null, aviso_impreso: impresa ? "2026-11-20T14:05:00Z" : null, fecha_aviso: impresa ? "2026-11-20" : null, fecha_limite_aviso: impresa ? "2026-11-27" : null, comentarios: impresa ? "Conexión directa sin medidor, portón negro" : "" } };
    }
    const dictamen = DICTAMENES[n % DICTAMENES.length];
    return { ...fila, clave: final, abonado: abonado || "", origen: abonado ? "abonado" : "clave", estado: "nueva", dictamen, incluir: dictamen !== "registrado", nombre: n % 3 ? `Propietario ficticio ${n}` : "", barrio: "Col. Ejemplo", nota: fila.texto.replace(clave, "").trim(), motivo: dictamen === "registrado" ? "La clave tiene cuenta en Aguas" : dictamen === "clandestino" ? "Sin cuenta en Aguas" : "El propietario tiene cuenta en la misma manzana" };
  });
};
const api = {
  fichasRapidas: async (cuerpo) => {
    window.__enviado = cuerpo;
    await new Promise((resolve) => setTimeout(resolve, 300));
    const filas = leer(cuerpo.texto || "");
    if (!cuerpo.crear) return { filas };
    const elegidas = filas.filter((fila) => cuerpo.claves.includes(fila.clave));
    return {
      filas,
      creadas: elegidas.filter((fila) => fila.estado === "nueva").map((fila, i) => ({ id: 900 + i, clave_catastral: fila.clave })),
      existentes: elegidas.filter((fila) => fila.estado === "existente").map((fila, i) => ({ id: 800 + i, clave_catastral: fila.clave })),
      errores: [],
      etapa: cuerpo.etapa
    };
  }
};

function Banco() {
  const [abierto, setAbierto] = useState(true);
  const [resultado, setResultado] = useState(null);
  return <main className="cl-module is-flat" style={{ padding: 24 }}>
    <button type="button" className="cl-primary" onClick={() => setAbierto(true)}>Ficha rápida</button>
    {resultado ? <pre style={{ fontSize: 12 }}>{JSON.stringify(resultado, null, 2)}</pre> : null}
    {abierto ? <FichaRapidaDialog api={api} responsableInicial="Administración de prueba" onClose={() => setAbierto(false)} onCreated={(respuesta, opciones) => { setResultado({ creadas: respuesta.creadas.length, existentes: respuesta.existentes.length, ...opciones }); setAbierto(false); }} /> : null}
  </main>;
}

ReactDOM.createRoot(document.getElementById("root")).render(<Banco />);
