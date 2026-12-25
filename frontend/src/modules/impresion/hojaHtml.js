// El mismo documento como página HTML: la copia que se guarda en Auditoría para volver a abrirla.
// Sigue el diseño de hojaPdf.js.
import { AREAS, aclarar, hex } from "./areas.js";
import { dibujo, dibujoSvg } from "./dibujos.js";
import { comoCelda, esGrupo, etiquetaCifra, fechaEmision, mayuscula, pieDe, textoFiltro } from "./documento.js";

const escapar = (valor) => String(valor ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const comillas = (valor) => JSON.stringify(String(valor)).replace(/</g, "\\3c ");

export const estilosHoja = ({ area, fuentes = [], pie = "", ancho = 193 }) => {
  const tenue = hex(aclarar(area.acento, 0.24)), t = area.texto;
  return `
  ${fuentes.map(([familia, peso, url]) => `@font-face { font-family: "${familia}"; font-weight: ${peso}; src: url("${url}") format("truetype"); }`).join("\n  ")}
  @page {
    @bottom-left { content: ${comillas(pie)}; font: 7.8pt "Hoja", Arial, sans-serif; color: #4a5965; vertical-align: top; }
    @bottom-right { content: counter(page) " de " counter(pages); font: 7.8pt "Hoja", Arial, sans-serif; color: #4a5965; vertical-align: top; }
  }
  .hj-body { background: #fff; }
  @media screen { .hj-body > .hj { max-width: ${ancho}mm; margin: 8mm auto; padding: 0 4mm; } }
  /* La copia se abre sin doctype: las tablas no heredan la letra, por eso llevan la suya. */
  .hj, .hj table { color: #1c2933; font-family: "Hoja", "Segoe UI", Arial, sans-serif; font-size: ${t}pt; line-height: 1.24; }
  .hj { position: relative; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .hj p, .hj dl, .hj dd, .hj ul { margin: 0; padding: 0; }
  .hj-marca { position: fixed; top: 54%; left: 50%; width: 112mm; height: 112mm; transform: translate(-50%, -50%); opacity: ${area.fuerza || 0.06}; }
  .hj h1, .hj h2, .hj-cifras b, .hj .hj-grupo td { font-family: "HojaTitulo", "Hoja", "Segoe UI", sans-serif; }
  .hj-pestana { position: fixed; right: -7mm; top: ${Math.round(6 + area.pestana * 62)}%; display: grid; gap: 1.6mm; font-size: 8.6pt; font-weight: 600; writing-mode: vertical-rl; }
  .hj-pestana > span { padding: 3mm .9mm; border: .3mm solid ${area.acento}; border-radius: 1mm; background: ${area.acento}; color: #fff; }
  .hj-pestana > span + span { background: #fff; color: ${area.acento}; font-family: "HojaTitulo", Arial, sans-serif; }
  .hj-membrete { display: flow-root; position: relative; }
  .hj-membrete > svg { float: right; max-width: 44%; height: 25mm; margin-left: 7mm; }
  .hj-membrete.is-completo > svg { float: none; display: block; width: 100%; max-width: none; height: 9.4mm; margin: 3mm 0 0; }
  .hj-depto { display: flex; align-items: center; gap: 2.4mm; color: ${area.acento}; font-size: 11pt; font-weight: 600; }
  .hj-completo-depto { float: right; flex-direction: row-reverse; }
  .hj-depto img { width: 8.4mm; height: 8.4mm; object-fit: contain; }
  .hj-membrete h1 { margin: 2.4mm 0 0; font-size: 22pt; font-weight: 700; line-height: 1.06; }
  .hj-membrete p + h1, .hj-membrete.is-completo h1 { margin-top: 2mm; }
  .hj-membrete > p:not(.hj-depto) { margin-top: 1mm; color: #4a5965; font-size: 9.8pt; line-height: 1.32; }
  .hj-cifras { display: flex; flex-wrap: wrap; align-items: baseline; gap: 1mm 7mm; margin-top: 3mm !important; color: #4a5965; font-size: 10pt; }
  .hj-cifras b { margin-right: 1.3mm; color: ${area.acento}; font-size: 13pt; }
  .hj-cifras.is-grandes b { font-size: 23pt; line-height: 1; }
  .hj-cifras.is-principal span:first-child { flex-basis: 100%; }
  .hj-cifras.is-principal span:first-child b { display: block; font-size: 30pt; line-height: 1.05; }
  .hj-seccion { margin-top: 4.6mm; }
  .hj-seccion.is-salto { break-before: page; }
  .hj-seccion > h2 { display: flex; align-items: baseline; justify-content: space-between; gap: 4mm; margin: 0 0 .6mm; color: ${area.acento}; font-size: ${t + 3.4}pt; font-weight: 700; break-after: avoid; }
  .hj-seccion > h2 small, .hj-grupo small { color: #4a5965; font-family: "Hoja", "Segoe UI", sans-serif; font-size: ${t}pt; font-weight: 400; }
  .hj-seccion > p { font-size: ${t + 0.6}pt; line-height: 1.42; }
  .hj-seccion > p.is-descripcion { color: #4a5965; font-size: ${t}pt; }
  .hj-lado { display: flex; align-items: flex-start; gap: 7mm; }
  .hj-lado > section { flex: 1; min-width: 0; }
  .hj ul { list-style: none; }
  .hj li { position: relative; padding-left: 3.4mm; font-size: ${t + 0.6}pt; line-height: 1.42; }
  .hj li::before { content: ""; position: absolute; top: .55em; left: 0; width: 1.1mm; height: 1.1mm; border-radius: 50%; background: ${area.acento}; }
  .hj table { width: 100%; border-collapse: collapse; }
  .hj thead { display: table-header-group; }
  .hj tfoot { display: table-row-group; }
  .hj tr { break-inside: avoid; }
  .hj th, .hj td { padding: ${area.aire * 0.82}mm 1.3mm; border-bottom: .2mm ${area.punteada ? "dashed" : "solid"} ${tenue}; text-align: left; vertical-align: top; }
  .hj th:first-child, .hj td:first-child { padding-left: 0; }
  .hj th:last-child, .hj td:last-child { padding-right: 0; }
  .hj thead th { padding-bottom: 1mm; border-bottom: .35mm solid ${area.acento}; color: ${area.acento}; font-size: ${t * 0.93}pt; font-weight: 600; vertical-align: bottom; }
  .hj tfoot td { border-top: .35mm solid ${area.acento}; border-bottom: 0; color: ${area.acento}; font-weight: 700; }
  .hj td.is-num, .hj th.is-num { text-align: right; font-variant-numeric: tabular-nums; }
  .hj td.is-num, .hj td.is-mono { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .hj .is-centro { text-align: center; }
  .hj .is-suave { color: #4a5965; }
  .hj .is-cero { color: #84929e; }
  .hj .is-rojo { color: #b0261e; } .hj .is-verde { color: #1e704a; } .hj .is-ocre { color: #92540c; } .hj .is-azul { color: #145bb2; }
  .hj td small { display: block; color: #4a5965; font-size: ${t * 0.88}pt; font-weight: 400; white-space: pre-line; }
  .hj td i { margin-left: 1mm; color: #4a5965; font-size: ${t * 0.86}pt; font-style: normal; font-weight: 400; }
  .hj td .hj-barra { display: block; width: 22mm; max-width: 100%; height: .9mm; margin: .5mm 0 0 auto; }
  .hj td .hj-barra b { display: block; height: 100%; margin-left: auto; background: ${area.acento}; }
  .hj-casilla { display: inline-block; width: 4mm; height: 4mm; border: .3mm solid ${area.acento}; border-radius: .6mm; }
  .hj-punto { display: inline-block; width: 1.9mm; height: 1.9mm; margin-right: 1.1mm; border-radius: 50%; }
  .hj .hj-grupo td { padding-top: 2.6mm; border-bottom: .3mm solid ${tenue}; color: ${area.acento}; font-size: ${t + 1.4}pt; font-weight: 700; break-after: avoid; }
  .hj-grupo small { float: right; display: inline !important; }
  .hj-datos { display: grid; grid-template-columns: repeat(var(--n, 3), minmax(0, 1fr)); gap: 0 5mm; }
  .hj-datos div { padding: 1mm 0 1.4mm; border-bottom: .2mm solid ${tenue}; }
  .hj-datos dt { color: #4a5965; font-size: ${t - 0.3}pt; }
  .hj-datos dd { font-size: ${t + 1}pt; font-weight: 600; overflow-wrap: anywhere; }
  .hj-renglones i { display: block; height: 8.5mm; border-bottom: 1px solid #b9c4cc; }
  .hj-imagen { margin: 1.5mm 0 0; text-align: center; break-inside: avoid; }
  .hj-imagen img { max-width: 100%; }
  .hj-imagen figcaption { color: #4a5965; font-size: ${t - 0.4}pt; text-align: left; }
  .hj-carta { margin-bottom: 2.6mm !important; }
  .hj-firmas { display: flex; justify-content: space-around; gap: 8mm; break-inside: avoid; }
  .hj-firmas p { width: 78mm; padding-top: 1mm; border-top: .25mm solid #4a5965; color: #4a5965; font-size: ${t}pt; text-align: center; }
  .hj-firmas b { display: block; color: #1c2933; font-size: ${t + 1}pt; }
  .hj-nota { margin-top: 3mm !important; color: #4a5965; font-size: ${t - 0.4}pt; line-height: 1.42; }
  .hj-body .print-document-id { position: static; margin-top: 2mm; color: #84929e; font-family: "Hoja", Arial, sans-serif; font-size: 6pt; text-align: right; }
`; };

const CLASE = { num: "is-num", centro: "is-centro", mono: "is-mono", suave: "is-suave" };
const clase = (...lista) => { const c = lista.filter(Boolean).join(" "); return c ? ` class="${c}"` : ""; };

const celdaHtml = (valor, columna) => {
  const dato = comoCelda(valor);
  if (dato.casilla) return `<td${clase(CLASE[columna.alinear])}><span class="hj-casilla"></span></td>`;
  const numero = columna.alinear === "num";
  let texto = escapar(dato.texto).replace(/\n/g, "<br>");
  if (dato.negrita) texto = `<b>${texto}</b>`;
  if (dato.punto) texto = `<span class="hj-punto" style="background:${escapar(dato.punto)}"></span>${texto}`;
  if (numero && dato.nota) texto += `<i>${escapar(dato.nota)}</i>`;
  const abajo = [numero ? "" : dato.nota, dato.detalle].filter(Boolean).join("\n");
  if (abajo) texto += `<small>${escapar(abajo)}</small>`;
  if (dato.barra != null) texto += `<span class="hj-barra"><b style="width:${Math.round(Math.min(1, Math.max(0, dato.barra)) * 100)}%"></b></span>`;
  return `<td${clase(CLASE[columna.alinear], dato.cero && "is-cero", dato.tono && `is-${dato.tono}`)}>${texto}</td>`;
};

const tablaHtml = ({ columnas, filas = [], pie, vacio = "Sin datos para mostrar." }) => {
  const fila = (celdas) => columnas.map((columna, i) => celdaHtml(celdas[i], columna)).join("");
  return `<table>
    <thead><tr>${columnas.map((c) => `<th${clase(CLASE[c.alinear])}${c.ancho ? ` style="width:${c.ancho}mm"` : ""}>${escapar(c.titulo)}</th>`).join("")}</tr></thead>
    <tbody>${filas.length ? filas.map((f) => (esGrupo(f)
      ? `<tr class="hj-grupo"><td colspan="${columnas.length}">${f.detalle ? `<small>${escapar(f.detalle)}</small>` : ""}${escapar(f.grupo)}</td></tr>`
      : `<tr>${fila(f)}</tr>`)).join("") : `<tr><td colspan="${columnas.length}" class="is-suave">${escapar(vacio)}</td></tr>`}</tbody>
    ${pie ? `<tfoot><tr>${fila(pie)}</tr></tfoot>` : ""}
  </table>`;
};

const seccionHtml = (seccion) => {
  const salto = seccion.salto ? " is-salto" : "";
  if (seccion.lado) return `<div class="hj-lado${salto}">${seccion.lado.filter(Boolean).map((s) => seccionHtml(s)).join("")}</div>`;
  const cabeza = `${seccion.titulo ? `<h2><span>${escapar(seccion.titulo)}</span>${seccion.detalle ? `<small>${escapar(seccion.detalle)}</small>` : ""}</h2>` : ""}${seccion.descripcion ? `<p class="is-descripcion">${escapar(seccion.descripcion)}</p>` : ""}`;
  if (seccion.dibujo) return ""; // el mapa en líneas solo existe en el PDF
  let cuerpo;
  const letra = seccion.tam ? ` class="hj-carta" style="font-size:${seccion.tam}pt"` : "";
  if (seccion.imagen) cuerpo = `<figure class="hj-imagen"><img src="${escapar(seccion.imagen.src)}" alt="" style="max-height:${seccion.imagen.maximo || 95}mm">${seccion.imagen.leyenda ? `<figcaption>${escapar(seccion.imagen.leyenda)}</figcaption>` : ""}</figure>`;
  else if (seccion.renglones) cuerpo = `<div class="hj-renglones">${"<i></i>".repeat(seccion.renglones)}</div>`;
  else if (seccion.firmas) cuerpo = `<div class="hj-firmas" style="margin-top:${seccion.alto || 20}mm">${seccion.firmas.map(({ nombre, cargo }) => `<p>${nombre ? `<b>${escapar(nombre)}</b>` : ""}${escapar(cargo)}</p>`).join("")}</div>`;
  else if (seccion.datos) cuerpo = `<dl class="hj-datos" style="--n:${seccion.columnas || 3}">${seccion.datos.map(([etiqueta, valor]) => `<div><dt>${escapar(etiqueta)}</dt><dd>${escapar(valor || "—")}</dd></div>`).join("")}</dl>`;
  else if (seccion.columnas) cuerpo = tablaHtml(seccion);
  else if (seccion.lista) cuerpo = `<ul>${seccion.lista.map((linea) => `<li${letra}>${escapar(linea)}</li>`).join("")}</ul>`;
  else cuerpo = [].concat(seccion.texto || "").map((parrafo) => `<p${letra}>${escapar(parrafo)}</p>`).join("");
  return `<section class="hj-seccion${salto}">${cabeza}${cuerpo}</section>`;
};

const membreteHtml = (doc, { logo, area }) => {
  const completo = Boolean(dibujo(area.dibujo)?.completo), svg = dibujoSvg(area.dibujo, area.acento);
  const detalle = [doc.detalle, textoFiltro(doc.filtro), ...(doc.derecha || [])].filter(Boolean);
  return `<header class="hj-membrete${completo ? " is-completo" : ""}">${completo ? "" : svg}
    <p class="hj-depto${completo ? " hj-completo-depto" : ""}">${logo ? `<img src="${escapar(logo)}" alt="">` : ""}${escapar(area.nombre)}</p>
    <h1>${escapar(doc.titulo)}</h1>${detalle.map((linea) => `<p>${escapar(linea)}</p>`).join("")}${completo ? svg : ""}</header>`;
};
const minuscula = (texto) => mayuscula(texto).replace(/^\p{Lu}(?=\p{Ll}|\s|$)/u, (l) => l.toLowerCase());
const cifrasHtml = (lista = [], area) => (lista.length ? `<p class="hj-cifras is-${area.cifras === "grandes" && lista.length > 4 ? "frase" : area.cifras}">${lista.map(([valor, etiqueta, nota]) => `<span><b>${escapar(valor)}</b>${escapar(minuscula(etiquetaCifra(valor, etiqueta)))}${nota ? ` (${escapar(nota)})` : ""}</span>`).join("")}</p>` : "");

export const documentoHtml = (doc, { logo = "", marca = "", area = AREAS.administracion } = {}) => `
  <div class="hj">
    ${area.marca && (marca || logo) ? `<img class="hj-marca" src="${escapar(marca || logo)}" alt="">` : ""}<div class="hj-pestana"><span>${escapar(area.nombre)}</span>${area.confidencial ? "<span>Confidencial</span>" : ""}</div>
    ${membreteHtml(doc, { logo, area })}
    ${cifrasHtml(doc.cifras, area)}
    ${(doc.secciones || []).filter(Boolean).map(seccionHtml).join("")}
    ${[].concat(doc.nota || []).map((nota) => `<p class="hj-nota">${escapar(nota)}</p>`).join("")}
  </div>`;

const completa = (url) => (typeof window === "undefined" ? url : new URL(url, window.location.href).href);
// Los estilos van dentro del cuerpo para que la copia de Auditoría se vea igual al reimprimirla.
export const imprimible = (docs, { logo = "", marca = "", letras = {}, area = AREAS.administracion, ahora = new Date() } = {}) => {
  const lista = [].concat(docs), [doc] = lista, cuerpo = letras[area.letra]?.texto || [];
  const fuentes = [...cuerpo.map((url, i) => ["Hoja", [400, 600, 700][i], completa(url)]), ...(letras[area.titulos] ? [["HojaTitulo", 700, completa(letras[area.titulos].titulo)]] : [])];
  const pie = [`Aguas de Choluteca, ${area.nombre}. Impreso el ${fechaEmision(ahora)}`, pieDe(doc)].filter(Boolean).join("  ·  ");
  return {
    cuerpo: `<style>${estilosHoja({ area, fuentes, pie, ancho: doc.orientacion === "landscape" ? 256 : 193 })}</style>${lista.map((uno) => documentoHtml(uno, { logo, marca, area })).join('<div style="break-after:page"></div>')}`,
    opciones: { pageSize: `Letter ${doc.orientacion || "portrait"}`, pageMargin: "11mm 11.6mm 13mm", bodyClassName: "hj-body" }
  };
};
