// Hoja de ejemplo de Estilos de impresión: nombres y cifras inventados.
import { celda, num } from "./documento.js";

const TIPO = { administracion: "muestra", comercializacion: "constancia-muestra", reclamos: "reclamos-muestra", gerencia: "gerencia-muestra", campo: "campo-muestra" };
const BARRIOS = [["Barrio de ejemplo", 128, 96], ["Colonia Las Acacias", 94, 71], ["Residencial El Lago", 61, 58], ["Barrio El Centro", 47, 20]];

export const hojaDeMuestra = (clave) => ({
  titulo: "Hoja de ejemplo",
  detalle: "Los nombres y las cifras son inventados",
  archivo: "hoja-de-ejemplo",
  reportType: TIPO[clave],
  cifras: [["330", "Cuentas"], ["245", "Al día"], ["85", "Con saldo"]],
  secciones: [
    { titulo: "Por barrio", columnas: [{ titulo: "Barrio", fuerte: true }, num("Cuentas"), num("Al día")], filas: BARRIOS.map(([barrio, cuentas, al]) => [barrio, cuentas, celda(al, { nota: `${Math.round((al / cuentas) * 100)} %`, barra: al / cuentas })]), pie: ["Total", "330", "245"] },
    { titulo: "Datos de una cuenta", columnas: 3, datos: [["Abonado", "María de Ejemplo"], ["Clave", "99-01-02-03"], ["Servicios", "Agua, recolección"]] },
    { titulo: "Observaciones", texto: "Este párrafo muestra cómo se lee el texto seguido en la hoja." }
  ]
});
