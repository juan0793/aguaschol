// Lo que el Tablero dibuja sobre la ciudad: cada barrio con su mora por corte, su entrega
// y lo que tiene atrasado, y las frases que lo leen. Funciones puras, con pruebas.
import { diasDesdeFecha } from "../areasDatos.js";

const num = (valor) => Number(valor) || 0;
const MAX_CORTES = 24;
export const DIAS_INSPECCION_ATRASADA = 7;

export const codigoBarrio = (valor) => {
  const cifras = String(valor ?? "").trim();
  return /^\d{1,4}$/.test(cifras) && Number(cifras) ? String(Number(cifras)).padStart(2, "0") : "";
};

// "BO.  SAN  JUAN BOSCO" → "San Juan Bosco". El padrón viene en mayúsculas y sin tildes.
const TILDES = { lucia: "lucía", corazon: "corazón", morazan: "morazán", alegria: "alegría", gerin: "gerín", jose: "josé", maria: "maría", eden: "edén", jerusalen: "jerusalén", rio: "río" };
const MENORES = new Set(["de", "del", "y", "a"]);
export const nombreBarrio = (nombre = "") => {
  const palabras = String(nombre).toLowerCase().replace(/^(bo\.|barrio\s|col\.|colonia\s)\s*/, "").trim().split(/\s+/).filter(Boolean);
  return palabras.map((palabra, i) => {
    const p = TILDES[palabra] || palabra;
    if (i && MENORES.has(p)) return p;
    return /^(i{1,3}|iv)$/.test(p) ? p.toUpperCase() : p.charAt(0).toLocaleUpperCase("es") + p.slice(1);
  }).join(" ") || "Sin barrio";
};

const dia = (iso) => new Date(new Date(iso).getTime() - 6 * 3600000).toISOString().slice(0, 10);

// `lista` llega del corte más nuevo al más viejo. Quedan los que traen saldos, uno por día.
export const cortesDeCiudad = (lista = []) => {
  const porDia = new Map();
  for (const corte of lista) {
    if (!corte?.datos || !num(corte.datos.global?.total) || !corte.fecha) continue;
    const clave = dia(corte.fecha);
    if (!porDia.has(clave)) porDia.set(clave, { dia: clave, total: num(corte.datos.global.total) / 100, barrios: corte.datos.barrios || [] });
  }
  return [...porDia.values()].sort((a, b) => a.dia.localeCompare(b.dia)).slice(-MAX_CORTES);
};

/**
 * cortes: cortesDeCiudad(...) · areas: Map código → hectáreas dibujadas
 * avance: /entregas/avance-mes · fichas: [{ codigo, barrio, dias }] vencidas
 * reclamos: lista de abiertos · inspecciones: bandeja de /inspecciones/resumen
 */
export const armarBarrios = ({ cortes = [], areas = new Map(), avance = null, fichas = [], reclamos = [], inspecciones = [], ahora = new Date() } = {}) => {
  const barrios = new Map();
  const crear = (codigo, nombre) => {
    const k = codigo || `n:${nombre}`;
    if (!barrios.has(k)) barrios.set(k, {
      k, nombre: nombreBarrio(nombre), padron: "", ancho: areas.get(k) || 0,
      saldos: cortes.map(() => null), cuentas: cortes.map(() => 0), mora: cortes.map(() => 0), pendientes: [], entrega: null
    });
    return barrios.get(k);
  };
  cortes.forEach((corte, t) => {
    const mayor = new Map();
    for (const fila of corte.barrios) {
      const b = crear(codigoBarrio(fila.codigo), fila.nombre);
      b.saldos[t] = (b.saldos[t] || 0) + num(fila.total) / 100;
      b.cuentas[t] += num(fila.cuentas);
      b.mora[t] += num(fila.mora);
      // Dos nombres pueden compartir código: manda el que tiene más cuentas en el último corte.
      if (num(fila.cuentas) >= (mayor.get(b.k) || 0)) {
        mayor.set(b.k, num(fila.cuentas));
        b.nombre = nombreBarrio(fila.nombre);
        b.padron = fila.nombre;
      }
    }
  });
  for (const fila of avance?.barrios || []) {
    const b = crear(codigoBarrio(fila.codigo), fila.nombre);
    const lotes = [...(fila.lotes_abiertos || []), ...(fila.lotes_cerrados || [])];
    b.entrega = {
      tecnico: fila.responsable_id, nombre: String(fila.responsable_nombre || "").trim().split(/\s+/)[0] || "Sin nombre",
      estado: fila.estado === "entregado" && fila.parcial ? "incompleto" : fila.estado,
      entregadas: num(fila.entregadas), esperadas: num(fila.carga?.documentos || fila.claves), lote: lotes[0] || null
    };
  }
  const anotar = (codigo, nombre, pendiente) => crear(codigoBarrio(codigo), nombre || "Sin barrio").pendientes.push(pendiente);
  const porBarrio = new Map();
  for (const ficha of fichas) {
    const k = codigoBarrio(ficha.codigo) || `n:${ficha.barrio || ""}`;
    const grupo = porBarrio.get(k) || { ...ficha, cuantas: 0, dias: 0 };
    grupo.cuantas += 1;
    grupo.dias = Math.max(grupo.dias, num(ficha.dias));
    porBarrio.set(k, grupo);
  }
  for (const { codigo, barrio, cuantas, dias } of porBarrio.values()) {
    anotar(codigo, barrio, { tipo: "fichas", dias, texto: cuantas === 1 ? "1 ficha vencida" : `${cuantas} fichas vencidas`, destino: { view: "records", fichas: "", barrio: barrio || "" } });
  }
  for (const r of reclamos) {
    if (r.estado !== "SIN_RESPUESTA") continue;
    anotar(r.barrio_codigo || String(r.clave_catastral || "").split("-")[0], r.barrio_nombre, { tipo: "reclamo", dias: diasDesdeFecha(r.created_at, ahora) || 0, texto: "Reclamo sin responder", destino: { reclamo: r.id } });
  }
  for (const i of inspecciones) {
    if (i.estado !== "ASIGNADA" || num(i.antiguedad_dias) <= DIAS_INSPECCION_ATRASADA) continue;
    anotar(String(i.clave_catastral || "").split("-")[0], i.barrio_snapshot, { tipo: "inspeccion", dias: num(i.antiguedad_dias), texto: "Inspección sin empezar", destino: { view: "inspecciones", hash: `inspecciones/resumen?inspeccion=${Number(i.id)}` } });
  }
  for (const b of barrios.values()) b.pendientes.sort((x, y) => y.dias - x.dias);
  return [...barrios.values()];
};

// Cambio de la mora de un barrio en el corte t. Si el barrio ganó o perdió muchas cuentas
// de un corte a otro (se reclasificó), la diferencia no dice nada: null.
export const cambioDe = (barrio, t) => {
  const [antes, hoy] = [barrio.saldos[t - 1], barrio.saldos[t]];
  if (antes == null || hoy == null) return null;
  const movidas = Math.abs(barrio.cuentas[t] - barrio.cuentas[t - 1]);
  return movidas > Math.max(15, barrio.cuentas[t - 1] * 0.1) ? null : hoy - antes;
};

const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const fechaLarga = (d) => `${Number(d.slice(8))} de ${MESES[Number(d.slice(5, 7)) - 1]}`;
export const fechaCorta = (d) => `${Number(d.slice(8))} ${MESES[Number(d.slice(5, 7)) - 1].slice(0, 3)}`;
const mes = (d) => MESES[Number(d.slice(5, 7)) - 1];
const diasEntre = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
export const entero = (n) => Math.round(num(n)).toLocaleString("es-HN");
export const contar = (n, uno, varios) => `${entero(n)} ${n === 1 ? uno : varios}`;
export const lempiras = (monto) => {
  const n = Math.abs(num(monto));
  if (n >= 999950) return `L ${(n / 1e6).toFixed(1)} M`;
  return `L ${entero(n >= 10000 ? Math.round(n / 1000) * 1000 : n)}`;
};

// Cada mes la mora salta con la facturación y después baja con los pagos. Compara lo que ha
// bajado desde el último salto con lo que había bajado a los mismos días del anterior.
export const ritmoDeCobro = (cortes = []) => {
  const salto = (t) => t > 0 && cortes[t].total - cortes[t - 1].total >= cortes[t].total * 0.004;
  const picos = cortes.map((_, t) => t).filter((t) => salto(t) && !salto(t + 1 < cortes.length ? t + 1 : 0));
  const ultimo = cortes.length - 1;
  const [previo, actual] = picos.slice(-2);
  if (actual == null || actual === ultimo) return null;
  const medir = (desde, hasta) => ({ mes: mes(cortes[desde].dia), desde: cortes[desde].dia, dias: diasEntre(cortes[desde].dia, cortes[hasta].dia), bajo: cortes[desde].total - cortes[hasta].total });
  const ahora = medir(actual, ultimo);
  const candidatos = cortes.map((_, t) => t).filter((t) => t > previo && t < actual);
  if (!candidatos.length) return null;
  const antes = candidatos.map((t) => medir(previo, t)).sort((a, b) => Math.abs(a.dias - ahora.dias) - Math.abs(b.dias - ahora.dias))[0];
  if (Math.abs(antes.dias - ahora.dias) > 4 || antes.bajo <= 0 || ahora.dias < 5 || ahora.mes === antes.mes) return null;
  const razon = ahora.bajo / ahora.dias / (antes.bajo / antes.dias);
  return { ahora, antes, lectura: razon < 0.8 ? "lento" : razon > 1.2 ? "rapido" : "igual" };
};

export const VISTAS = [["movimiento", "Movimiento"], ["deuda", "Deuda"], ["entregas", "Entregas"], ["pendientes", "Pendientes"]];

// Lo que dice la pantalla arriba: una frase que contesta y otra que la explica.
export const leerCiudad = ({ vista, t, cortes, barrios, avance, tecnico, monto = lempiras, cargando = false, consultando = false, sinRespuesta = [] }) => {
  if (vista === "entregas") {
    if (!avance) return sinRespuesta.includes("Entregas") ? { titulo: "No se pudieron consultar las entregas.", detalle: "Se intenta de nuevo cada minuto." } : { titulo: "Consultando las entregas…", detalle: "" };
    const filas = barrios.filter((b) => b.entrega && (!tecnico || b.entrega.tecnico === tecnico));
    const falta = filas.filter((b) => b.entrega.estado !== "entregado");
    const listos = filas.length - falta.length;
    const calle = num(avance.hoy?.abiertos);
    const detalle = `${entero(listos)} de ${contar(filas.length, "barrio completo", "barrios completos")}${avance.desde ? ` desde el ${fechaLarga(avance.desde)}` : ""}.`;
    if (tecnico) {
      const nombre = filas[0]?.entrega.nombre || "Este técnico";
      return { titulo: !falta.length ? `${nombre} ya terminó su ruta.` : falta.length === 1 ? `A ${nombre} le falta ${falta[0].nombre}.` : `A ${nombre} le faltan ${falta.length} barrios.`, detalle };
    }
    return {
      titulo: !filas.length ? "Todavía no hay barrios repartidos." : !falta.length ? "Todos los barrios están entregados." : falta.length === 1 ? "Falta 1 barrio para cerrar el ciclo." : `Faltan ${entero(falta.length)} barrios para cerrar el ciclo.`,
      detalle: filas.length ? `${detalle} ${calle ? `Hoy hay ${contar(calle, "lote", "lotes")} en la calle.` : "Elige un técnico para ver su territorio."}` : ""
    };
  }
  if (vista === "pendientes") {
    const todos = barrios.flatMap((b) => b.pendientes);
    const donde = "La ciudad queda en blanco y solo se levanta donde algo está atrasado.";
    const fichas = todos.filter((p) => p.tipo === "fichas");
    if (fichas.length) {
      const total = fichas.reduce((suma, p) => suma + (parseInt(p.texto, 10) || 0), 0);
      return { titulo: `${contar(total, "ficha vencida", "fichas vencidas")}. La más antigua, por ${contar(Math.max(...fichas.map((p) => p.dias)), "día hábil", "días hábiles")}.`, detalle: donde };
    }
    if (!todos.length && consultando) return { titulo: "Buscando lo atrasado…", detalle: "" };
    if (!todos.length && sinRespuesta.length) return { titulo: "No se pudo revisar todo lo atrasado.", detalle: `Sin respuesta: ${sinRespuesta.join(", ")}. Se intenta de nuevo cada minuto.` };
    if (!todos.length) return { titulo: "Nada atrasado en los barrios.", detalle: "Si algo se atrasa, su barrio se levanta en rojo." };
    return { titulo: `${contar(todos.length, "asunto espera", "asuntos esperan")}. El más antiguo, ${contar(todos.reduce((max, p) => Math.max(max, p.dias), 0), "día", "días")}.`, detalle: donde };
  }
  const corte = cortes[t];
  if (!corte) return { titulo: cargando ? "Cargando los cortes del padrón…" : "Todavía no hay saldos del padrón.", detalle: "" };
  if (vista === "deuda") return { titulo: `${monto(corte.total)} en mora, barrio por barrio.`, detalle: `Corte del ${fechaLarga(corte.dia)}. El volumen de cada barrio es lo que debe; el color, lo que debe en promedio cada cuenta, en miles.` };
  if (!t && cargando) return { titulo: "Cargando los cortes del padrón…", detalle: "" };
  if (!t) return { titulo: "Todavía no hay dos cortes para comparar.", detalle: "Con el próximo padrón se verá dónde sube y dónde baja la mora." };
  const cambio = corte.total - cortes[t - 1].total;
  const verbo = cambio < 0 ? "bajó" : "subió";
  const bajan = barrios.filter((b) => cambioDe(b, t) < 0).length;
  const suben = barrios.filter((b) => cambioDe(b, t) > 0).length;
  const ritmo = t === cortes.length - 1 ? ritmoDeCobro(cortes) : null;
  const base = cambio ? `La mora ${verbo} ${monto(cambio)}` : "La mora no cambió";
  if (ritmo) {
    const { ahora, antes, lectura } = ritmo;
    const cola = lectura === "igual" ? "" : lectura === "lento" ? `, ${cambio < 0 ? "pero " : "y "}${ahora.mes} va más lento que ${antes.mes}` : `, y ${ahora.mes} va mejor que ${antes.mes}`;
    return { titulo: `${base}${cola}.`, detalle: `Desde el ${fechaLarga(ahora.desde)} ${ahora.bajo >= 0 ? "bajó" : "subió"} ${monto(ahora.bajo)} en ${ahora.dias} días. En ${antes.mes} fueron ${monto(antes.bajo)} en ${antes.dias} días.` };
  }
  return { titulo: `${base}.`, detalle: `Del ${fechaLarga(cortes[t - 1].dia)} al ${fechaLarga(corte.dia)}. ${cambio < 0 ? `Bajó en ${contar(bajan, "barrio", "barrios")} y subió en ${suben}.` : `Subió en ${contar(suben, "barrio", "barrios")} y bajó en ${bajan}.`}` };
};

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mezclar = (a, b, parte) => a.map((v, i) => v + (b[i] - v) * parte);
export const css = (color) => `rgb(${color.map(Math.round).join(",")})`;
const [BLANCO, PAPEL, AZUL, ROJO, OCRE, PIZARRA, TEAL] = ["#ffffff", "#f4f7fa", "#1465d9", "#c23a27", "#dd9a1c", "#6d8093", "#138a94"].map(rgb);
export const SIN_DATO = PAPEL;
const RAMPA = ["#cfe1f8", "#8fb9ee", "#4a8ae0", "#1f5cb0", "#0c3263"].map(rgb);
const TRAMOS = [4000, 8000, 12000, 18000];
const ALTO = 520;
const percentil = (valores, p) => [...valores].sort((a, b) => a - b)[Math.floor(valores.length * p)] || 1;

const TEXTO_ENTREGA = { entregado: "Entregado", incompleto: "Faltan facturas", en_curso: "En reparto", pendiente: "Sin entregar" };
export const textoEntrega = (entrega) => (entrega ? TEXTO_ENTREGA[entrega.estado] || "" : "Sin reparto");

/**
 * Cómo se ve la ciudad en una vista: `forma(barrio)` da altura (metros) y color; `peso`
 * ordena la lista y los rótulos; `texto` es lo que se lee de ese barrio.
 */
export const armarVista = ({ vista, t, barrios, tecnico = null, monto = lempiras }) => {
  if (vista === "deuda") {
    const tope = percentil(barrios.filter((b) => b.ancho && b.saldos.at(-1) > 0).map((b) => b.saldos.at(-1) / b.ancho), 0.985);
    return {
      titulo: "Donde hay más deuda",
      leyenda: [["0 a 4", RAMPA[0]], ["4 a 8", RAMPA[1]], ["8 a 12", RAMPA[2]], ["12 a 18", RAMPA[3]], ["Más de 18", RAMPA[4]]],
      forma: (b) => {
        const saldo = Math.max(0, b.saldos[t] || 0);
        const promedio = b.cuentas[t] ? saldo / b.cuentas[t] : 0;
        return [(saldo / b.ancho / tope) * ALTO, saldo ? RAMPA[TRAMOS.filter((x) => promedio >= x).length] : PAPEL];
      },
      peso: (b) => Math.max(0, b.saldos[t] || 0),
      texto: (b) => monto(b.saldos[t]), cifra: (b) => monto(b.saldos[t])
    };
  }
  if (vista === "entregas") {
    const ruta = (b) => (b.entrega && (!tecnico || b.entrega.tecnico === tecnico) ? b.entrega : null);
    const conReparto = barrios.filter((b) => b.entrega);
    // Al empezar el ciclo casi todo falta y eso es normal: en rojo solo cuando ya es la excepción.
    const tarde = conReparto.filter((b) => b.entrega.estado === "entregado").length >= conReparto.length * 0.6;
    const FORMAS = { pendiente: [ALTO * 0.62, tarde ? ROJO : PIZARRA], incompleto: [ALTO * 0.36, OCRE], en_curso: [ALTO * 0.48, TEAL], entregado: [70, mezclar(AZUL, BLANCO, 0.25)] };
    const ORDEN = { pendiente: 4e6, incompleto: 3e6, en_curso: 2e6, entregado: 0 };
    return {
      titulo: tecnico ? `La ruta de ${barrios.find((b) => b.entrega?.tecnico === tecnico)?.entrega.nombre || "este técnico"}` : "Lo que falta",
      leyenda: [["Entregado", FORMAS.entregado[1]], ["En reparto", TEAL], ["Faltan facturas", OCRE], [tarde ? "Sin entregar" : "Por entregar", FORMAS.pendiente[1]]],
      forma: (b) => (ruta(b) ? FORMAS[b.entrega.estado] || [6, PAPEL] : [6, PAPEL]),
      peso: (b) => (!ruta(b) ? 0 : b.entrega.estado === "entregado" ? (tecnico ? Math.max(1, b.entrega.entregadas) : 0) : ORDEN[b.entrega.estado] + b.entrega.esperadas),
      texto: (b) => (b.entrega ? `${textoEntrega(b.entrega)}, ${b.entrega.nombre}` : "Sin reparto"),
      cifra: (b) => (b.entrega.estado === "entregado" ? entero(b.entrega.entregadas) : textoEntrega(b.entrega))
    };
  }
  if (vista === "pendientes") {
    const tope = Math.max(30, ...barrios.map((b) => b.pendientes[0]?.dias || 0));
    return {
      titulo: "Donde más se ha esperado",
      leyenda: [["Algo espera; más alto, más días", ROJO], ["Sin atrasos", PAPEL]],
      forma: (b) => (b.pendientes.length ? [90 + (b.pendientes[0].dias / tope) * ALTO * 0.85, mezclar(mezclar(BLANCO, ROJO, 0.6), ROJO, Math.min(1, b.pendientes[0].dias / 60))] : [6, PAPEL]),
      peso: (b) => (b.pendientes.length ? b.pendientes[0].dias + 0.5 : 0),
      texto: (b) => b.pendientes[0]?.texto || "Nada atrasado",
      cifra: (b) => contar(b.pendientes[0]?.dias || 0, "día", "días")
    };
  }
  const cambios = [];
  for (const b of barrios) if (b.ancho) b.saldos.forEach((_, i) => { const x = i ? cambioDe(b, i) : null; if (x) cambios.push(Math.abs(x) / b.ancho); });
  const tope = percentil(cambios, 0.985);
  return {
    titulo: "Donde más cambió",
    leyenda: [["Bajó la mora", AZUL], ["Subió", ROJO], ["Sin cambio", BLANCO]],
    forma: (b) => {
      const x = cambioDe(b, t) || 0;
      const fuerza = Math.min(1, Math.abs(x) / b.ancho / tope);
      return [fuerza * ALTO * 0.8, Math.abs(x) < 1 ? BLANCO : mezclar(BLANCO, x < 0 ? AZUL : ROJO, 0.35 + 0.65 * Math.min(1, fuerza * 1.8))];
    },
    peso: (b) => Math.abs(cambioDe(b, t) || 0),
    texto: (b) => { const x = cambioDe(b, t); return x == null ? "Sin comparación" : Math.abs(x) < 1 ? "Sin cambio" : `${x < 0 ? "Bajó" : "Subió"} ${monto(x)}`; },
    cifra: (b) => `${cambioDe(b, t) < 0 ? "−" : "+"} ${monto(cambioDe(b, t))}`
  };
};

// Hectáreas dibujadas de cada barrio, para que el volumen sea la deuda y no el tamaño.
export const areasDe = (manzanas = []) => {
  const areas = new Map();
  for (const [codigo, p] of manzanas) {
    if (!codigo) continue;
    let doble = 0;
    for (let i = 0; i < p.length; i += 1) { const b = p[(i + 1) % p.length]; doble += p[i][0] * b[1] - b[0] * p[i][1]; }
    areas.set(codigo, (areas.get(codigo) || 0) + Math.abs(doble) / 20000);
  }
  return areas;
};
