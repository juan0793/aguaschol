import { formatCurrency } from "../../utils/currency.js";
import { escapeHtml } from "../../utils/html.js";

// Hoja de "Cartera en mora" (2026-12-03): un informe de empresa en una sola hoja
// carta, sin tarjetas ni recuadros. La cifra total manda; debajo, la composición
// (capital e intereses), las cuentas, la mora por servicio y los barrios que más
// deben. Solo filetes y tipografía, como un estado financiero.

export const BARRIOS_EN_HOJA = 15;

const money = (value) => escapeHtml(formatCurrency(Number(value || 0)));
const whole = (value) => escapeHtml(Math.round(Number(value || 0)).toLocaleString("es-HN"));
const pct = (part, total, decimales = 1) => (Number(total) ? `${((Number(part || 0) / Number(total)) * 100).toFixed(decimales)} %` : "—");
const compacto = (value) => {
  const abs = Math.abs(Number(value || 0));
  const fijo = (n) => n.toLocaleString("es-HN", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  if (abs >= 1e6) return `L ${fijo(abs / 1e6)} M`;
  if (abs >= 1e4) return `L ${fijo(abs / 1e3)} mil`;
  return `L ${abs.toLocaleString("es-HN", { maximumFractionDigits: 0 })}`;
};

// "−L 6.2 M (−2.6 %)" con el signo de verdad, no un guion.
export const cambioTexto = (cambio, antes, { dinero = true } = {}) => {
  const valor = Number(cambio || 0);
  if (!valor) return "sin cambio";
  const signo = valor > 0 ? "+" : "−";
  const cifra = dinero ? compacto(valor) : Math.abs(valor).toLocaleString("es-HN");
  const relativo = Number(antes) ? ` (${signo}${Math.abs((valor / Number(antes)) * 100).toFixed(1)} %)` : "";
  return `${signo}${cifra}${relativo}`;
};

// Los barrios que entran en la hoja y el resto sumado en una línea, para que el
// total de la tabla cuadre con la mora total.
export const barriosDeLaHoja = (barrios = [], limite = BARRIOS_EN_HOJA) => {
  const ordenados = [...barrios].filter((item) => Number(item.debt?.total || 0) > 0)
    .sort((a, b) => Number(b.debt?.total || 0) - Number(a.debt?.total || 0) || String(a.name).localeCompare(String(b.name), "es"));
  const suma = (filas) => filas.reduce((acc, item) => ({
    deudores: acc.deudores + Number(item.debt?.deudores || 0),
    criticos: acc.criticos + Number(item.debt?.criticos || 0),
    capital: acc.capital + Number(item.debt?.capital || 0),
    intereses: acc.intereses + Number(item.debt?.intereses || 0),
    total: acc.total + Number(item.debt?.total || 0)
  }), { deudores: 0, criticos: 0, capital: 0, intereses: 0, total: 0 });
  const visibles = ordenados.slice(0, limite);
  const resto = ordenados.slice(limite);
  return { visibles, resto: resto.length ? { cantidad: resto.length, ...suma(resto) } : null, total: suma(ordenados), cantidad: ordenados.length };
};

const ESTILOS = `
  .cm-hoja { font-family: Arial, Helvetica, sans-serif; color: #15212b; font-size: 9.6px; line-height: 1.3; font-variant-numeric: tabular-nums; }
  .cm-hoja * { box-sizing: border-box; }
  .cm-hoja h1, .cm-hoja h2, .cm-hoja p { margin: 0; }
  .cm-cabeza { display: grid; grid-template-columns: 38px minmax(0, 1fr) auto; gap: 10px; align-items: end; padding-bottom: 7px; border-bottom: 2px solid #15212b; }
  .cm-cabeza img { width: 38px; height: 38px; object-fit: contain; }
  .cm-empresa { font-size: 8.4px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #4b5a66; }
  .cm-cabeza h1 { font-size: 19px; font-weight: 700; letter-spacing: -.01em; line-height: 1.1; }
  .cm-meta { text-align: right; font-size: 8.6px; color: #4b5a66; line-height: 1.45; }
  .cm-meta b { color: #15212b; }

  .cm-cifra { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 4px 16px; align-items: end; margin-top: 12px; }
  .cm-rotulo { font-size: 8.4px; font-weight: 700; letter-spacing: .08em; text-transform: uppercase; color: #4b5a66; }
  .cm-total { font-size: 30px; font-weight: 700; letter-spacing: -.02em; line-height: 1.05; }
  .cm-total small { font-size: 15px; font-weight: 600; color: #4b5a66; margin-right: 3px; }
  .cm-cambio { text-align: right; font-size: 9.4px; color: #4b5a66; padding-bottom: 3px; }
  .cm-cambio b { display: block; font-size: 12px; color: #15212b; }

  .cm-barra { display: flex; height: 9px; margin-top: 8px; background: #eef1f3; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cm-barra i { display: block; height: 100%; }
  .cm-barra .is-capital { background: #3b4a56; }
  .cm-barra .is-interes { background: repeating-linear-gradient(135deg, #8d99a3 0 2px, #c9d0d5 2px 4px); }
  .cm-partes { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 24px; margin-top: 5px; }
  .cm-partes div { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 8px; align-items: baseline; padding: 3px 0; border-bottom: 1px solid #d5dbe0; }
  .cm-partes dt { font-weight: 700; display: flex; align-items: center; gap: 5px; }
  .cm-partes dt i { width: 8px; height: 8px; display: inline-block; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .cm-partes dt i.is-capital { background: #3b4a56; }
  .cm-partes dt i.is-interes { background: repeating-linear-gradient(135deg, #8d99a3 0 2px, #c9d0d5 2px 4px); }
  .cm-partes dd { margin: 0; text-align: right; font-weight: 700; }
  .cm-partes dd + dd { color: #4b5a66; font-weight: 400; min-width: 42px; }
  .cm-lectura { margin-top: 5px !important; color: #33424e; }

  .cm-seccion { margin-top: 13px; }
  .cm-seccion h2 { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding-bottom: 3px; border-bottom: 1px solid #15212b; font-size: 10.4px; font-weight: 700; letter-spacing: .02em; }
  .cm-seccion h2 span { font-size: 8.6px; font-weight: 400; color: #4b5a66; letter-spacing: 0; }

  .cm-cuentas { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 24px; margin: 0; }
  .cm-cuentas div { display: grid; grid-template-columns: minmax(0, 1fr) auto auto; gap: 10px; align-items: baseline; padding: 3.5px 0; border-bottom: 1px solid #e1e6ea; }
  .cm-cuentas dt { color: #33424e; }
  .cm-cuentas dd { margin: 0; text-align: right; }
  .cm-cuentas dd.is-cifra { font-weight: 700; color: #15212b; }
  .cm-cuentas dd.is-nota { color: #4b5a66; min-width: 96px; font-size: 8.6px; }

  .cm-tabla { width: 100%; border-collapse: collapse; margin-top: 1px; font-size: 9.6px; }
  .cm-tabla td { font-size: 9.6px; font-family: Arial, Helvetica, sans-serif; }
  .cm-tabla th, .cm-tabla td { padding: 3px 5px; text-align: right; border-bottom: 1px solid #e1e6ea; white-space: nowrap; }
  .cm-tabla th { font-size: 8.2px; font-weight: 700; color: #4b5a66; text-transform: uppercase; letter-spacing: .04em; border-bottom: 1px solid #9aa6af; }
  .cm-tabla th:first-child, .cm-tabla td:first-child { padding-left: 0; }
  .cm-tabla th:last-child, .cm-tabla td:last-child { padding-right: 0; }
  .cm-tabla .is-texto { text-align: left; white-space: normal; }
  .cm-tabla .is-num { color: #6b7883; width: 18px; }
  .cm-tabla td.is-fuerte { font-weight: 700; }
  .cm-tabla tr.is-resto td { color: #4b5a66; font-style: italic; }
  .cm-tabla tfoot td { font-weight: 700; border-top: 1px solid #15212b; border-bottom: 0; padding-top: 4px; }
  .cm-nota-tabla { margin-top: 3px !important; font-size: 8.4px; color: #4b5a66; }

  .cm-pie { margin-top: 12px; padding-top: 5px; border-top: 1px solid #9aa6af; font-size: 8.2px; color: #4b5a66; line-height: 1.45; }
  .cm-pie b { color: #33424e; }
`;

export const carteraMoraEstilos = () => ESTILOS;

// `debt`: resumen del padrón (total, capital, intereses, deudores, criticos).
// `servicios`: mora asociada por servicio. `barrios`: filas de debtRankingAll.
// `previos`: comparación con el lote anterior (nivelesPrevios) o null.
export const buildCarteraMoraMarkup = ({
  debt = {},
  padron = {},
  servicios = [],
  barrios = [],
  previos = null,
  logoSrc = "",
  padronFecha = "",
  loteCodigo = "",
  generadoEn = ""
} = {}) => {
  const total = Number(debt.total || 0);
  const capital = Number(debt.capital || 0);
  const intereses = Number(debt.intereses || 0);
  const deudores = Number(debt.deudores || 0);
  const criticos = Number(debt.criticos || 0);
  const cuentas = Number(padron.records || 0);
  const alDia = Math.max(0, cuentas - deudores);
  const promedio = deudores ? total / deudores : 0;
  const porLempira = capital ? intereses / capital : 0;
  const hoja = barriosDeLaHoja(barrios);
  const escala = Math.max(1, capital + intereses);

  const cambioDe = (clave, opciones) => (previos?.[clave] ? cambioTexto(previos[clave].cambio, previos[clave].antes, opciones) : "");
  const cambioTotal = previos?.total
    ? `<div class="cm-cambio"><b>${escapeHtml(cambioTexto(previos.total.cambio, previos.total.antes))}</b>desde el lote anterior · ${escapeHtml(compacto(previos.total.antes))}</div>`
    : "<div></div>";

  const filaCuenta = (rotulo, cifra, nota = "", cambio = "") =>
    `<div><dt>${escapeHtml(rotulo)}</dt><dd class="is-cifra">${cifra}</dd><dd class="is-nota">${escapeHtml([nota, cambio ? `${cambio} vs. lote ant.` : ""].filter(Boolean).join(" · "))}</dd></div>`;

  const serviciosOrdenados = [...servicios].sort((a, b) => Number(b.debt || 0) - Number(a.debt || 0));
  const filasServicio = serviciosOrdenados.map((servicio) => `<tr>
      <td class="is-texto">${escapeHtml(servicio.label)}</td>
      <td>${whole(servicio.active)}</td><td>${whole(servicio.inactive)}</td><td>${whole(servicio.unknown)}</td>
      <td class="is-fuerte">${money(servicio.debt)}</td><td>${pct(servicio.debt, total)}</td>
    </tr>`).join("");

  const filasBarrio = hoja.visibles.map((item, index) => `<tr>
      <td class="is-num">${index + 1}</td>
      <td class="is-texto">${escapeHtml(item.name)}</td>
      <td>${whole(item.debt?.deudores)}</td><td>${whole(item.debt?.criticos)}</td>
      <td>${money(item.debt?.capital)}</td><td>${money(item.debt?.intereses)}</td>
      <td class="is-fuerte">${money(item.debt?.total)}</td><td>${pct(item.debt?.total, hoja.total.total)}</td>
    </tr>`).join("");
  const filaResto = hoja.resto ? `<tr class="is-resto">
      <td class="is-num"></td><td class="is-texto">Otros ${whole(hoja.resto.cantidad)} barrios</td>
      <td>${whole(hoja.resto.deudores)}</td><td>${whole(hoja.resto.criticos)}</td>
      <td>${money(hoja.resto.capital)}</td><td>${money(hoja.resto.intereses)}</td>
      <td>${money(hoja.resto.total)}</td><td>${pct(hoja.resto.total, hoja.total.total)}</td>
    </tr>` : "";

  return `<div class="cm-hoja">
    <header class="cm-cabeza">
      ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="Aguas de Choluteca" />` : "<span></span>"}
      <div>
        <p class="cm-empresa">Aguas de Choluteca, S.A. de C.V. · Comercialización</p>
        <h1>Cartera en mora</h1>
      </div>
      <div class="cm-meta">
        ${padronFecha ? `Padrón al <b>${escapeHtml(padronFecha)}</b>${loteCodigo ? ` · lote ${escapeHtml(loteCodigo)}` : ""}<br />` : ""}
        Emitido ${escapeHtml(generadoEn)}
      </div>
    </header>

    <section class="cm-cifra" aria-label="Mora total">
      <div>
        <p class="cm-rotulo">Mora total</p>
        <p class="cm-total"><small>L</small>${escapeHtml(formatCurrency(total).replace(/^\D+/, ""))}</p>
      </div>
      ${cambioTotal}
    </section>
    <div class="cm-barra" aria-hidden="true">
      <i class="is-capital" style="width:${((capital / escala) * 100).toFixed(2)}%"></i>
      <i class="is-interes" style="width:${((intereses / escala) * 100).toFixed(2)}%"></i>
    </div>
    <dl class="cm-partes">
      <div><dt><i class="is-capital"></i>Capital</dt><dd>${money(capital)}</dd><dd>${pct(capital, total)}</dd></div>
      <div><dt><i class="is-interes"></i>Intereses</dt><dd>${money(intereses)}</dd><dd>${pct(intereses, total)}</dd></div>
    </dl>
    ${porLempira ? `<p class="cm-lectura">Por cada <b>L 1.00</b> de capital se deben <b>L ${porLempira.toLocaleString("es-HN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</b> de intereses. Promedio por cuenta con mora: <b>${money(promedio)}</b>.</p>` : ""}

    <section class="cm-seccion">
      <h2>Cuentas del padrón<span>${whole(padron.barrios)} barrios</span></h2>
      <dl class="cm-cuentas">
        ${filaCuenta("Cuentas en el padrón", whole(cuentas), "", cambioDe("padron", { dinero: false }))}
        ${filaCuenta("Con mora", whole(deudores), `${pct(deudores, cuentas)} del padrón`, cambioDe("mora", { dinero: false }))}
        ${filaCuenta("Con mora alta (L 1,000 o más)", whole(criticos), `${pct(criticos, deudores)} de las con mora`, cambioDe("critica", { dinero: false }))}
        ${filaCuenta("Al día", whole(alDia), `${pct(alDia, cuentas)} del padrón`)}
      </dl>
    </section>

    ${serviciosOrdenados.length ? `<section class="cm-seccion">
      <h2>Mora asociada por servicio<span>Cuentas por estado del servicio</span></h2>
      <table class="cm-tabla">
        <thead><tr><th class="is-texto">Servicio</th><th>Activos</th><th>Inactivos</th><th>Sin dato</th><th>Mora asociada</th><th>% de la mora</th></tr></thead>
        <tbody>${filasServicio}</tbody>
      </table>
      <p class="cm-nota-tabla">Una cuenta puede tener varios servicios: la mora asociada a cada uno no se suma entre servicios.</p>
    </section>` : ""}

    ${hoja.visibles.length ? `<section class="cm-seccion">
      <h2>Barrios con mayor mora<span>${hoja.resto ? `${whole(hoja.visibles.length)} de ${whole(hoja.cantidad)} barrios con mora` : `${whole(hoja.cantidad)} barrios con mora`}</span></h2>
      <table class="cm-tabla">
        <thead><tr><th class="is-num">#</th><th class="is-texto">Barrio o colonia</th><th>Con mora</th><th>Mora alta</th><th>Capital</th><th>Intereses</th><th>Mora total</th><th>%</th></tr></thead>
        <tbody>${filasBarrio}${filaResto}</tbody>
        <tfoot><tr><td class="is-num"></td><td class="is-texto">Total</td><td>${whole(hoja.total.deudores)}</td><td>${whole(hoja.total.criticos)}</td><td>${money(hoja.total.capital)}</td><td>${money(hoja.total.intereses)}</td><td>${money(hoja.total.total)}</td><td>100.0 %</td></tr></tfoot>
      </table>
    </section>` : ""}

    <footer class="cm-pie">
      <b>Fuente:</b> padrón maestro de Aguas de Choluteca${padronFecha ? ` al ${escapeHtml(padronFecha)}` : ""}. La mora total es capital más intereses de las cuentas con saldo.
      <b>Mora alta:</b> cuentas que deben L 1,000 o más.${previos?.lote?.codigo ? ` <b>Lote anterior:</b> ${escapeHtml(previos.lote.codigo)}.` : ""}
      Documento de uso interno.
    </footer>
  </div>`;
};
