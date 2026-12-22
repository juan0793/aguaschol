import React from "react";
import ReactDOM from "react-dom/client";
import InspeccionDetallePanel from "../modules/inspecciones/components/InspeccionDetallePanel";
import "../styles.css";
import "../modules/clandestinos/styles/clandestinos.css";
import "../modules/inspecciones/styles/inspecciones.css";
// Como en la app cuando antes se abrió Clandestinos: su hoja queda cargada.
import "../modules/clandestinos/styles/fichaMovil.css";

// Banco de pruebas del cajón de detalle: se monta con una API de mentira para
// poder revisar jerarquía, íconos y transiciones sin sesión ni backend.

let INSPECCION = {
  id: 21,
  numero_inspeccion: "INS-2026-00021",
  clave_catastral: "43-19-06",
  abonado_nombre_snapshot: "CIPRIANO SANCHEZ FLORES",
  barrio_snapshot: "COL. VENECIA",
  motivo: "Verificación de conexión",
  estado: "ASIGNADA",
  fecha_asignacion: "2026-09-18",
  trabajo_solicitado: "VERIFICAR SI ES CASA DE HABITACIÓN O APARTAMENTOS.",
  informacion_encontrada: "",
  observaciones: "",
  requiere_seguimiento: false,
  updated_at: "2026-09-18T10:00:00Z",
  print_status: { ORDEN: { impreso: false }, REPORTE: { impreso: false } },
  participantes: [
    { id: 1, rol: "RESPONSABLE", tecnico_id: 7, tecnico_nombre: "Melisa maradiaga" },
    { id: 2, rol: "APOYO", tecnico_id: 9, tecnico_nombre: "Luis herrera" }
  ]
};

const HISTORIAL = [
  { resumen: "Inspección asignada a Melisa maradiaga", actor_name: "admin", created_at: "2026-09-18T10:02:00Z" },
  { resumen: "Se agregó a Luis herrera como apoyo", actor_name: "admin", created_at: "2026-09-18T10:05:00Z" }
];

const api = {
  detail: async () => INSPECCION,
  gps: async () => window.__puntos || [],
  historial: async () => HISTORIAL,
  // window.__fallarGuardado = true simula el 409 de "modificada por otro usuario".
  update: async (_id, patch) => {
    if (window.__fallarGuardado) throw new Error("La inspección fue modificada por otro usuario.");
    (window.__guardados ||= []).push(patch);
    INSPECCION = { ...INSPECCION, ...patch, estado: INSPECCION.estado === "ASIGNADA" ? "EN_PROCESO" : INSPECCION.estado, updated_at: new Date().toISOString() };
    return INSPECCION;
  },
  addGps: async (_id, punto) => { window.__gps = punto; window.__puntos = [...(window.__puntos || []), { id: Date.now(), ...punto, usuario_nombre: "Melisa maradiaga", created_at: new Date().toISOString() }]; return {}; },
  finalizar: async (_id, payload) => { window.__finalizar = payload; INSPECCION = { ...INSPECCION, ...payload, estado: "FINALIZADA" }; return INSPECCION; },
  corregirTexto: async (texto) => ({ text: texto }),
  sugerenciaTecnico: async () => ({
    barrio_codigo: "43",
    barrio_nombre: "Col. Venecia",
    aviso: null,
    sugerencias: [
      { tecnico_id: 12, nombre: "Rosa Mejía", inspecciones_activas: 1, es_su_zona: false, distancia_m: 520, barrio_cercano_nombre: "Col. Aterrizaje" },
      { tecnico_id: 11, nombre: "Diego Andino", inspecciones_activas: 3, es_su_zona: false, distancia_m: 1380, barrio_cercano_nombre: "Bo. Las Colinas" }
    ]
  })
};

// ?rol=tecnico abre el cajón como el técnico responsable (Melisa, id 7).
const comoTecnico = new URLSearchParams(location.search).get("rol") === "tecnico";
const session = comoTecnico
  ? { user: { id: 7, role: "operator", full_name: "Melisa maradiaga" } }
  : { user: { id: 1, role: "admin", full_name: "Administrador" } };

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <InspeccionDetallePanel
      api={api}
      session={session}
      id={21}
      tecnicosElegibles={[{ id: 11, full_name: "Diego Andino" }, { id: 12, full_name: "Rosa Mejía" }]}
      notify={() => {}}
      onClose={() => { window.__cerrado = true; }}
      onChanged={() => { window.__cambios = (window.__cambios || 0) + 1; }}
    />
  </React.StrictMode>
);
