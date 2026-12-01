import { Component } from "react";

// Último resguardo: un error al dibujar cualquier pantalla dejaba la app en blanco.
// Ahora dice qué pasó y deja recargar o volver al inicio. Los estilos van en línea
// porque, sin señal, puede faltar también la hoja de estilos.
const estilos = {
  capa: {
    position: "fixed", inset: 0, display: "grid", placeItems: "center", padding: 24,
    background: "#0b3a5c", color: "#fff", textAlign: "center",
    font: "16px/1.45 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif"
  },
  caja: { maxWidth: 360 },
  titulo: { display: "block", fontSize: 20, marginBottom: 8 },
  acciones: { display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center", marginTop: 18 },
  boton: {
    minHeight: 44, padding: "10px 20px", border: 0, borderRadius: 10, cursor: "pointer",
    background: "#fff", color: "#0b3a5c", font: "600 16px system-ui, sans-serif"
  },
  secundario: {
    minHeight: 44, padding: "10px 20px", borderRadius: 10, cursor: "pointer",
    border: "1px solid rgba(255,255,255,.6)", background: "transparent", color: "#fff",
    font: "600 16px system-ui, sans-serif"
  },
  detalle: { marginTop: 16, fontSize: 12, opacity: 0.7, wordBreak: "break-word" }
};

export class ErrorDeLaApp extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error("La app no pudo dibujar la pantalla:", error, info?.componentStack);
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const sinRed = typeof navigator !== "undefined" && navigator.onLine === false;
    return (
      <div style={estilos.capa} role="alert">
        <div style={estilos.caja}>
          <strong style={estilos.titulo}>Esta pantalla no se pudo abrir</strong>
          <span>
            {sinRed
              ? "No hay señal. Tus puntos y lo que guardaste en el celular no se pierden. Recarga o vuelve al inicio."
              : "Algo falló al abrir esta pantalla. Tus puntos y lo que guardaste en el celular no se pierden."}
          </span>
          <div style={estilos.acciones}>
            <button type="button" style={estilos.boton} onClick={() => window.location.reload()}>Recargar</button>
            <button type="button" style={estilos.secundario} onClick={() => { window.location.href = "/"; }}>Ir al inicio</button>
          </div>
          <div style={estilos.detalle}>{String(error?.message || error).slice(0, 160)}</div>
        </div>
      </div>
    );
  }
}
