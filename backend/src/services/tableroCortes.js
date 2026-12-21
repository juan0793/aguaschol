import { getPool } from "../config/db.js";
import { claveCanonica } from "../utils/claveCanonica.js";
import { indiceServicios } from "./regularizaciones.js";
import { createHash } from "node:crypto";
import { env } from "../config/env.js";
import { getClaveLookupMeta, getMasterRecords } from "./claveLookupService.js";
import { cargarLote, MORA_ALTA } from "./padronLotesService.js";
import { historicalCodeFromKey, r2PadronService } from "./r2PadronService.js";

const servicios = ["agua", "alcantarillado", "barrido", "recoleccion", "desechos_peligrosos"];
const vacio = () => ({ cuentas: 0, mora: 0, alta: 0, capital: 0, intereses: 0, total: 0 });
const centavos = n => Math.round(Number(n || 0) * 100);
// La caché de series solo necesita contrastar identidades, no conservar los nombres.
const identidad = (clave,nombre) => createHash("sha256")
  .update(claveCanonica(clave)+"|"+String(nombre).trim()).digest("base64").slice(0,22);

export function resumirCorte(records) {
  const global = vacio();
  const barrios = new Map();
  const saldos = new Map();
  const sumar = (grupo, registro, saldo) => {
    grupo.cuentas++;
    if (saldo > 0) grupo.mora++;
    if (saldo >= MORA_ALTA * 100) grupo.alta++;
    grupo.capital += centavos(registro.valor);
    grupo.intereses += centavos(registro.intereses);
    grupo.total += saldo;
  };
  for (const r of records) {
    const nombre = r.barrio_colonia || "Sin barrio";
    if (!barrios.has(nombre)) barrios.set(nombre, { nombre, ...vacio(), servicios: {} });
    const barrio = barrios.get(nombre);
    const saldo = centavos(r.total);
    sumar(global, r, saldo);
    sumar(barrio, r, saldo);
    for (const campo of servicios) {
      if (r[campo] === "S") sumar(barrio.servicios[campo] ??= vacio(), r, saldo);
    }
    const id = String(r.abonado || "").trim();
    if (!id) continue;
    if (saldos.has(id)) saldos.get(id).ambiguo = true;
    if (!saldos.has(id)) saldos.set(id, {
      total: 0, barrio: nombre, servicios: 0, capital: 0, intereses: 0,
      titular: r.nombre || r.inquilino || "", clave: r.clave_catastral || ""
    });
    const cuenta = saldos.get(id);
    if (!String(r.total ?? "").trim() || !Number.isSafeInteger(saldo)) cuenta.ambiguo = true;
    cuenta.total += saldo;
    cuenta.capital += centavos(r.valor);
    cuenta.intereses += centavos(r.intereses);
    // Un abonado puede agrupar varios inmuebles. Evitar atribuir el total a uno solo.
    if (cuenta.clave !== (r.clave_catastral || "")) cuenta.clave = null;
    if (cuenta.titular !== (r.nombre || r.inquilino || "")) cuenta.titular = null;
    if (cuenta.barrio !== nombre) cuenta.barrio = null;
    servicios.forEach((campo, i) => { if (r[campo] === "S") cuenta.servicios |= 1 << i; });
  }
  return { resumen: { global, barrios: [...barrios.values()] }, saldos };
}

// No se infiere un pago ni un saldo cero cuando falta el abonado en un corte.
const saldoDe = (corte, id) => corte?.totales?.get(id) ?? corte?.saldos?.get(id)?.total ?? null;
export function listarAbonados(cortes, { barrio, servicio, filtro, buscar, pagina, comparar, historial = cortes, ids }) {
  const indice = servicios.indexOf(servicio);
  const anterior = cortes[comparar];
  const filas = [];
  const cuentas = cortes[0].saldos;
  for (const [nombre, cuenta] of ids ? ids.map(id=>[id,cuentas.get(id)]) : cuentas) {
    if (!cuenta) continue;
    if (barrio && cuenta.barrio !== barrio) continue;
    if (indice >= 0 && !(cuenta.servicios & (1 << indice))) continue;
    if (buscar && !nombre.toLowerCase().includes(buscar.toLowerCase())) continue;
    const previo = saldoDe(cortes[1], nombre);
    const reincidente = cuenta.total > 0 && previo != null && previo <= 0 && saldoDe(cortes[2], nombre) > 0;
    const alDia = cuenta.total <= 0;
    if (filtro === "reincidente" && !reincidente) continue;
    if (filtro === "dia" && !alDia) continue;
    if (filtro === "mora" && alDia) continue;
    if (filtro === "alta" && cuenta.total < MORA_ALTA * 100) continue;
    const antes = saldoDe(anterior, nombre);
    filas.push({ nombre, barrio: cuenta.barrio, total: cuenta.total, antes, reincidente });
  }
  const cambio = f => f.antes == null ? -Infinity : f.total - f.antes;
  if (!ids) filas.sort((a,b) => cambio(b) - cambio(a) || b.total - a.total);
  const inicio = Math.max(0, Math.trunc(Number(pagina) || 0)) * 10;
  const paginaActual = (ids ? filas : filas.slice(inicio, inicio + 10)).map(fila => {
    const cuenta = cortes[0].saldos.get(fila.nombre);
    const { titular, clave, capital, intereses } = cuenta;
    return { ...fila, titular, clave, capital, intereses, serie: historial.map(c => saldoDe(c, fila.nombre)),
      servicios: servicios.filter((_, i) => cuenta.servicios & (1 << i)) };
  });
  return { cantidad: filas.length, filas: paginaActual };
}


// Las fechas de respaldo pueden ser posteriores a la extracción. El código FoxPro
// contiene la hora local de Choluteca y distingue cortes del mismo día.
const fechaFox = codigo => {
  const partes = /^FOXPRO-(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})-[\w-]+$/.exec(codigo);
  if (!partes) return null;
  const [, y, m, d, h, min, s] = partes;
  const fecha = new Date(`${y}-${m}-${d}T${h}:${min}:${s}-06:00`);
  return Number.isFinite(fecha.getTime()) ? fecha.toISOString() : null;
};

export function unirCortes(lotes, objetos, meta) {
  const aplicados = lotes.filter(l => !l.estado || l.estado === "APLICADO");
  const codigo = meta.last_import_summary?.codigo_lote || aplicados[0]?.codigo_lote;
  const porCodigo = new Map(aplicados.map(l => [l.codigo_lote, {
    ...l, fecha:l.fecha_extraccion || fechaFox(l.codigo_lote) || l.fecha_aplicacion || l.fecha_recepcion
  }]));
  const excluidos = new Set(lotes.filter(l => l.estado && l.estado !== "APLICADO").map(l => l.codigo_lote));
  for (const { key } of objetos) {
    const id = historicalCodeFromKey(key);
    const fecha = fechaFox(id);
    if (!fecha || excluidos.has(id)) continue;
    const lote = porCodigo.get(id) || { codigo_lote:id, fecha };
    lote.copias ??= [];
    lote.copias.push(key);
    porCodigo.set(id, lote);
  }
  const ultimo = [...porCodigo.values()].sort((a,b) => new Date(b.fecha) - new Date(a.fecha))[0];
  const activo = porCodigo.get(codigo) || (!codigo && !meta.total_records && ultimo)
    || { codigo_lote:codigo || "actual", fecha:fechaFox(codigo) || meta.updated_at };
  porCodigo.delete(activo.codigo_lote);
  const historicos = [...porCodigo.values()].filter(l => !activo.fecha || !l.fecha || new Date(l.fecha) <= new Date(activo.fecha));
  historicos.sort((a,b) => a.fecha && b.fecha ? new Date(b.fecha) - new Date(a.fecha) : 0);
  return [activo, ...historicos];
}

const catalogos = new WeakMap();
async function catalogo(r2, activo) {
  if (!r2.configured || !r2.listHistorical) return [];
  const guardado = catalogos.get(r2);
  if (guardado?.activo === activo && guardado?.vence > Date.now()) return guardado.promesa;
  const promesa = r2.listHistorical(100);
  catalogos.set(r2, { activo, vence:Date.now()+60000, promesa });
  try { return await promesa; }
  catch (error) { catalogos.delete(r2); throw error; }
}

// Mantener las series en centavos. Solo los cortes consultados en detalle
// conservan datos personales y servicios en memoria.
const activos = new WeakMap();
const cache = new Map();
const detalles = new Map();
const pendientes = new Map();
function guardar(mapa, clave, valor, limite) {
  mapa.delete(clave);
  mapa.set(clave, valor);
  if (mapa.size > limite) mapa.delete(mapa.keys().next().value);
}

async function recuperar(lote, pool, r2) {
  const copias = [...new Set([lote.r2_historico_key, ...(lote.copias || [])].filter(Boolean))];
  if (lote.id != null) {
    // Si quedan filas en MySQL se prefieren incluso si R2 no responde.
    const datos = await cargarLote(lote, { pool, r2:{ configured:false } });
    if (datos) return datos;
  }
  if (!r2.configured) return null;
  for (const key of copias) {
    try { return await r2.loadHistorical(key); }
    catch (error) { if (key === copias.at(-1)) throw error; }
  }
  return null;
}

async function leer(lote, pool, r2, completo) {
  const key = [lote.codigo_lote, lote.id, lote.r2_historico_key, lote.copias?.[0]].join("|");
  if (detalles.has(key)) return detalles.get(key);
  if (!completo && cache.has(key)) return cache.get(key);
  if (!pendientes.has(key)) {
    const carga = recuperar(lote, pool, r2).then(data => {
      if (!data) return null;
      const corte = resumirCorte(data.records);
      const totales = new Map();
      const identidades = new Map();
      for (const [id, cuenta] of corte.saldos) {
        totales.set(id, cuenta.total);
        if (!cuenta.ambiguo && cuenta.clave && cuenta.titular)
          identidades.set(id, identidad(cuenta.clave,cuenta.titular));
      }
      const porClave=indiceServicios(data.records);
      guardar(cache, key, { resumen:corte.resumen, totales, identidades, porClave }, 32);
      Object.assign(corte,{totales,identidades,porClave});
      return corte;
    }).finally(() => pendientes.delete(key));
    pendientes.set(key, carga);
  }
  const corte = await pendientes.get(key);
  if (completo && corte) guardar(detalles, key, corte, 2);
  return completo ? corte : cache.get(key);
}

export async function tableroCortes(query, { pool = env.useMemoryDb ? null : getPool(), r2 = r2PadronService, previoCobranza = false, impresiones, cartera, regularizaciones=false } = {}) {
  const { meta } = await getClaveLookupMeta();
  const actuales = getMasterRecords();
  const [lotes] = pool ? await pool.query(`SELECT id, estado, codigo_lote, fecha_aplicacion, fecha_extraccion, fecha_recepcion, r2_historico_key
    FROM importacion_padron_lotes ORDER BY COALESCE(fecha_aplicacion, fecha_recepcion) DESC, id DESC`) : [[]];
  let incompleto = false;
  const objetos = await catalogo(r2, meta.last_import_summary?.codigo_lote).catch(() => {
    incompleto = true;
    return [];
  });
  const lista = unirCortes(lotes, objetos, meta);
  const corte = async (i, completo = false) => {
    if (i !== 0 || (!actuales.length && lista[i].codigo_lote !== "actual")) return leer(lista[i], pool, r2, completo);
    if (!activos.has(actuales)) activos.set(actuales, resumirCorte(actuales));
    return activos.get(actuales);
  };
  const codigos = lista.map(l => l.codigo_lote);
  if (impresiones) {
    // La primera marca de cada abonado en orden descendente es la última impresión.
    const revisar = new Set(impresiones.filter(f => f.corte !== codigos[0]).map(f => f.abonado));
    const anteriores = [];
    const porCorte = new Map();
    for (const marca of impresiones) {
      if (!porCorte.has(marca.corte)) porCorte.set(marca.corte, []);
      porCorte.get(marca.corte).push(marca);
    }
    // En memoria las impresiones conservan el orden de alta incluso sin catálogo de lotes.
    if (!pool) codigos.push(...[...porCorte.keys()].reverse().filter(c => !codigos.includes(c)));
    for (let i = 0; i < codigos.length && revisar.size; i++) {
      const marcas = porCorte.get(codigos[i]);
      if (!marcas) continue;
      let historico;
      for (const marca of marcas) {
        const id = marca.abonado;
        if (i === 0 || !revisar.delete(id)) continue;
        const foto = marca.instantanea && JSON.parse(marca.instantanea);
        if (foto && foto.capital != null && foto.intereses != null) {
          anteriores.push({ ...foto, id, corte: marca.corte });
          continue;
        }
        // Las marcas antiguas solo guardaban el abonado y el código de lote.
        if (historico === undefined) historico = await corte(i, true).catch(() => null);
        const cuenta = historico?.saldos.get(id);
        const coincide = cuenta && !cuenta.ambiguo && (!foto || (foto.saldo === cuenta.total &&
          foto.nombre === cuenta.titular && claveCanonica(foto.clave) === claveCanonica(cuenta.clave)));
        anteriores.push({ id, corte: marca.corte, clave: foto?.clave ?? cuenta?.clave, nombre: foto?.nombre ?? cuenta?.titular,
          saldo: foto ? foto.saldo : coincide ? cuenta.total : null,
          capital: coincide ? cuenta.capital : null, intereses: coincide ? cuenta.intereses : null });
      }
    }
    return { anteriores, sinCorte: revisar.size, incompleto };
  }
  if(regularizaciones){
    const cortes=[];
    for(const [i,lote] of lista.slice(0,20).entries()){
      const indice=i===0?indiceServicios(actuales):(await corte(i).catch(()=>null))?.porClave;
      if(!indice) incompleto=true;
      cortes.push({codigo:lote.codigo_lote,fecha:lote.fecha||null,indice});
    }
    return {cortes,incompleto};
  }
  if (cartera) {
    const cuentas = cartera.filter(f=>!f.motivo).map(f=>({
      id:f.id, identidad:identidad(f.clave,f.nombre), serie:[f.saldo]
    }));
    const fechas = lista.map(l=>l.fecha || l.codigo_lote);
    for (let j=1;j<lista.length;j++) {
      const anterior = await corte(j).catch(()=>null);
      if (!anterior) incompleto = true;
      for (const c of cuentas) c.serie.push(anterior?.identidades.get(c.id) === c.identidad ? anterior.totales.get(c.id) : null);
    }
    return { fechas, incompleto, series:Object.fromEntries(cuentas.map(c=>[c.id,c.serie])) };
  }
  if (previoCobranza) {
    const anterior = lista[1] && !incompleto ? await corte(1, true) : null;
    return anterior && { saldos:anterior.saldos, codigo:lista[1].codigo_lote, fecha:lista[1].fecha || null };
  }
  if (query.fichas) {
    let ids;
    try { ids = JSON.parse(query.fichas); } catch { ids = null; }
    if (!Array.isArray(ids) || !ids.length || ids.length > 30 || ids.some(id=>typeof id !== "string" || !id.trim())) {
      throw Object.assign(new Error("Selección de abonados no válida."), {status:400});
    }
    const historial = [await corte(0,true)];
    if (!historial[0]) throw Object.assign(new Error("Padrón no disponible."), {status:503});
    for (let j=1; j<lista.length; j++) {
      historial.push(await corte(j).catch(()=>null));
    }
    const { filas } = listarAbonados(historial,{ ids:[...new Set(ids)], comparar:1 });
    return {
      filas, incompleto:incompleto || historial.some(c=>!c),
      lotes:lista.map((l,j)=>({codigo:l.codigo_lote,fecha:l.fecha || null,disponible:Boolean(historial[j])}))
    };
  }
  if (query.grupo) {
    const pedidos = new Set(String(query.grupo).split(","));
    const indices = lista.map((_,j)=>j).filter(j=>pedidos.has(codigos[j])).slice(0,5);
    const resumenes = {};
    // Acotar las descompresiones simultáneas de copias grandes.
    for (let p = 0; p < indices.length; p += 2) {
      await Promise.all(indices.slice(p,p+2).map(async j => {
        try { resumenes[codigos[j]] = (await corte(j))?.resumen ?? null; }
        catch { resumenes[codigos[j]] = null; }
      }));
    }
    return { resumenes };
  }
  const i = query.codigo ? codigos.indexOf(query.codigo) : 0;
  if (i < 0) return { resumen:null, cantidad:0, filas:[] };
  if (query.detalle === "1") {
    const disponibles = new Set(String(query.disponibles || "").split(","));
    const historial = [];
    for (let j = 0; j < lista.length; j++) {
      historial.push(disponibles.has(codigos[j]) ? await corte(j, j === i) : null);
    }
    if (!historial[i]) return { cantidad:0, filas:[] };
    const resultado = listarAbonados(historial.slice(i), {
      ...query, ids:undefined, buscar:String(query.buscar || ""), comparar:codigos.indexOf(query.anterior) - i, historial
    });
    return { ...resultado, codigos };
  }
  const data = await corte(i);
  return {
    resumen: data?.resumen || null,
    ...(i === 0 && { incompleto, lotes: lista.map(l => ({ codigo:l.codigo_lote, fecha:l.fecha || null })) })
  };
}
