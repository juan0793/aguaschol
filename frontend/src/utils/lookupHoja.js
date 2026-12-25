// Resultados del buscador, uno debajo de otro con sus datos.
import { plural } from "../modules/impresion/documento.js";

export const hojaResultados = ({ title = "", text = "", cards = [] } = {}) => ({
  titulo: title || "Resultados de búsqueda",
  detalle: plural(cards.length, "resultado", "resultados"),
  archivo: "consulta-de-claves",
  reportType: "consulta-padron-resultados",
  nota: cards.length > 1 ? "" : text,
  secciones: cards.map((card, i) => ({
    titulo: `${i + 1}. ${card.status || "Resultado"}`,
    columnas: 2,
    datos: (card.fields || []).map((campo) => [campo.label, campo.value || "—"])
  }))
});
