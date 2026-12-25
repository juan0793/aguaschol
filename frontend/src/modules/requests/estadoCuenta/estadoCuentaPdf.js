// Estado de cuenta de un abonado, o dos en una hoja con línea para cortar. Lo primero es
// cuánto debe; después de qué se compone, sus servicios y lo que dice la Alcaldía.
import { formatCurrency } from "../../../utils/currency.js";
import { GRIS, GUIA, TONOS, crearLienzo } from "../../impresion/lienzo.js";
import { nombreArchivo } from "./estadoCuentaDatos.js";

const ALTO_MEMBRETE = 38; // lo más que ocupa el encabezado completo
const money = (valor) => formatCurrency(Number(valor) || 0);

export function dibujarEstadoCuenta(pdf, { letra, logo = null, marca = null, area, datos }) {
  const lienzo = crearLienzo(pdf, { letra, logo, marca, area });
  const { X, util, alto } = lienzo;
  const derecha = X + util;

  // Dibuja desde `y` hasta donde termine. `k` achica letra y espacios para que quepa en media hoja.
  const cuenta = (inicio, d, k, dibujar) => {
    let y = inicio;
    const texto = (contenido, x, yy, estilo = {}) => { if (dibujar) lienzo.texto(contenido, x, yy, { ...estilo, tam: (estilo.tam || 9) * 1.07 * k }); };
    const partir = (contenido, w, peso, tam) => lienzo.partir(contenido, w, peso, tam * 1.07 * k);
    const raya = (yy, ...resto) => { if (dibujar) lienzo.raya(yy, ...resto); };
    const parrafo = (contenido, { peso = "normal", tam = 9, color } = {}) => partir(contenido, util, peso, tam).forEach((linea) => { y += tam * 0.47 * k; texto(linea, X, y, { peso, tam, color }); });

    const cabeza = { titulo: d.titulo || "Estado de cuenta", detalle: d.padron ? `Saldos al ${d.padron}` : "" };
    // Sola en la hoja lleva el encabezado completo; dos en una, el bajo.
    if (!datos.cuentas) y = dibujar ? lienzo.membrete(y, cabeza) : y + ALTO_MEMBRETE;
    else { if (dibujar) lienzo.membrete(y, { ...cabeza, compacto: true }); y += 10.4; }

    if (!d.soloMunicipal) {
      y += 3 * k;
      parrafo(d.nombre, { peso: "titulo", tam: 15 });
      y += 3 * k;
      const columnas = [["Abonado", d.abonado, 0], ["Clave catastral", d.clave, 0.2], ["Barrio", d.barrio, 0.46]];
      const valores = columnas.map(([, valor, desde], i) => partir(valor, util * ((columnas[i + 1]?.[2] ?? 1) - desde) - 4, "semi", 10));
      columnas.forEach(([rotulo, , desde], i) => {
        texto(rotulo, X + util * desde, y + 3 * k, { tam: 8, color: GRIS });
        valores[i].forEach((linea, n) => texto(linea, X + util * desde, y + (7.6 + n * 4.4) * k, { peso: "semi", tam: 10 }));
      });
      y += (10.6 + (Math.max(...valores.map((v) => v.length)) - 1) * 4.4) * k;
      raya(y, lienzo.tenue, 0.25);

      // El saldo en grande; a la derecha, de qué se compone.
      const medio = X + util * 0.54, ancho = derecha - medio;
      const aFavor = d.estado === "a-favor", deuda = d.estado === "deuda";
      texto(d.rotuloSaldo, X, y + 6 * k, { tam: 8.6, color: GRIS });
      texto(money(aFavor ? Math.abs(d.total) : d.total), X, y + 17 * k, { peso: "titulo", tam: datos.cuentas ? 27 : 34, color: aFavor ? TONOS.verde : lienzo.acento, cabe: medio - X - 6 });
      texto(d.notaSaldo, X, y + 23 * k, { tam: 8.6, color: GRIS, cabe: medio - X - 4 });
      if (deuda && dibujar) {
        const parte = (ancho * d.parteCapital) / 100;
        pdf.setFillColor(...lienzo.acento).rect(medio, y + 4.4 * k, parte, 1.6 * k, "F");
        pdf.setFillColor(214, 146, 60).rect(medio + parte, y + 4.4 * k, ancho - parte, 1.6 * k, "F");
      }
      [["Capital", d.capital, d.parteCapital], ["Intereses", d.intereses, d.parteIntereses]].forEach(([rotulo, valor, parte], i) => {
        const fila = y + (12 + i * 5.6) * k;
        texto(rotulo, medio, fila, { tam: 9.4 });
        texto(money(valor), derecha - 12, fila, { peso: "semi", tam: 9.4, alinear: "right" });
        if (deuda) texto(`${parte} %`, derecha, fila, { tam: 8.4, color: GRIS, alinear: "right" });
      });
      raya(y + 19.6 * k, lienzo.tenue, 0.25, medio, ancho);
      texto(aFavor ? "Saldo a favor" : "Saldo total", medio, y + 24 * k, { peso: "bold", tam: 9.8 });
      texto(money(aFavor ? Math.abs(d.total) : d.total), derecha - 12, y + 24 * k, { peso: "bold", tam: 9.8, alinear: "right" });
      y += 28 * k;
      raya(y, lienzo.tenue, 0.25);

      const paso = util / d.servicios.length;
      d.servicios.forEach((servicio, i) => {
        const x = X + i * paso;
        texto(servicio.etiqueta, x, y + 4.6 * k, { tam: 8, color: GRIS, cabe: paso - 2 });
        texto(servicio.activo ? "Activo" : "No tiene", x, y + 9 * k, { peso: servicio.activo ? "bold" : "normal", tam: 9.2, color: servicio.activo ? undefined : GRIS });
      });
      y += 12 * k;
      raya(y, lienzo.tenue, 0.25);
    }

    if (d.municipio) {
      const { fecha, nota, filas } = d.municipio;
      y += 6 * k;
      texto("Alcaldía Municipal", X, y, { peso: "titulo", tam: 12, color: lienzo.acento });
      texto(fecha, derecha, y, { tam: 8, color: GRIS, alinear: "right" });
      if (nota) { y += 0.8 * k; parrafo(nota, { tam: 8.8, color: GRIS }); }
      filas.forEach(([nombre, ...detalle]) => {
        y += 1.4 * k;
        parrafo(nombre, { peso: "semi", tam: 9.6 });
        detalle.forEach((linea) => parrafo(linea, { tam: 8.8 }));
      });
    }
    return y;
  };

  // El tamaño más grande con el que el contenido llega hasta `limite`.
  const queQuepa = (inicio, d, limite) => [1, 0.94, 0.88, 0.82, 0.76, 0.7, 0.64].find((k) => cuenta(inicio, d, k, false) <= limite) || 0.58;

  lienzo.marca();
  if (datos.cuentas) {
    const mitad = alto / 2;
    datos.cuentas.forEach((d, i) => {
      const inicio = i * mitad + 9;
      cuenta(inicio, d, queQuepa(inicio, d, i ? alto - 13 : mitad - 4), true);
    });
    pdf.setLineDashPattern([1.2, 1], 0); lienzo.raya(mitad, GUIA, 0.25, 0, lienzo.ancho); pdf.setLineDashPattern([], 0);
  } else cuenta(11.2, datos, queQuepa(11.2, datos, alto - 13), true);
  lienzo.pie(datos.reportId ? `ID ${datos.reportId}` : "");
  return pdf;
}

export async function estadoCuenta(datos, modo) {
  const { crearPdf, entregarPdf } = await import("../../impresion/salida");
  const reportType = "estado-cuenta-abonado";
  const hacer = async ({ papel, orientacion }) => { const { pdf, ...piezas } = await crearPdf({ reportType, papel, orientacion }); return dibujarEstadoCuenta(pdf, { ...piezas, datos }); };
  const archivo = datos.cuentas ? "consulta-doble" : datos.soloMunicipal ? `consulta-catastral-${datos.clave}` : nombreArchivo(datos);
  return entregarPdf(hacer, { titulo: `${datos.titulo || "Estado de cuenta"} · ${datos.nombre}`, archivo, reportId: datos.reportId, reportType }, modo);
}
