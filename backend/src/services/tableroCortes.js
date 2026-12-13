import { getPool } from "../config/db.js";
import { env } from "../config/env.js";
import { getClaveLookupMeta, getMasterRecords } from "./claveLookupService.js";
import { cargarLote, MORA_ALTA } from "./padronLotesService.js";
import { r2PadronService } from "./r2PadronService.js";

const servicios = ["agua", "alcantarillado", "barrido", "recoleccion", "desechos_peligrosos"];
const vacio = () => ({ cuentas: 0, mora: 0, alta: 0, capital: 0, intereses: 0, total: 0 });
const centavos = n => Math.round(Number(n || 0) * 100);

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
    if (!saldos.has(id)) saldos.set(id, {
      total: 0, barrio: nombre, servicios: 0, capital: 0, intereses: 0,
      titular: r.nombre || r.inquilino || "", clave: r.clave_catastral || ""
    });
    const cuenta = saldos.get(id);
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
export function listarAbonados(cortes, { barrio, servicio, filtro, buscar, pagina, comparar }) {
  const indice = servicios.indexOf(servicio);
  const anterior = cortes[comparar];
  const filas = [];
  for (const [nombre, cuenta] of cortes[0].saldos) {
    if (barrio && cuenta.barrio !== barrio) continue;
    if (indice >= 0 && !(cuenta.servicios & (1 << indice))) continue;
    if (buscar && !nombre.toLowerCase().includes(buscar.toLowerCase())) continue;
    const serie = cortes.map(c => c?.saldos.get(nombre)?.total ?? null);
    const reincidente = serie[0] > 0 && serie[1] != null && serie[1] <= 0 && serie[2] > 0;
    const alDia = cuenta.total <= 0;
    if (filtro === "reincidente" && !reincidente) continue;
    if (filtro === "dia" && !alDia) continue;
    if (filtro === "mora" && alDia) continue;
    if (filtro === "alta" && cuenta.total < MORA_ALTA * 100) continue;
    const antes = anterior?.saldos.get(nombre)?.total ?? null;
    filas.push({ nombre, barrio: cuenta.barrio, total: cuenta.total, antes, serie, reincidente });
  }
  const cambio = f => f.antes == null ? -Infinity : f.total - f.antes;
  filas.sort((a,b) => cambio(b) - cambio(a) || b.total - a.total);
  const inicio = Math.max(0, Math.trunc(Number(pagina) || 0)) * 10;
  const paginaActual = filas.slice(inicio, inicio + 10).map(fila => {
    const cuenta = cortes[0].saldos.get(fila.nombre);
    const { titular, clave, capital, intereses } = cuenta;
    return { ...fila, titular, clave, capital, intereses,
      servicios: servicios.filter((_, i) => cuenta.servicios & (1 << i)) };
  });
  return { cantidad: filas.length, filas: paginaActual };
}

// Solo se retienen índices compactos. Las peticiones concurrentes comparten la carga.
const cache = new Map();
const activos = new WeakMap();
async function leer(lote, pool, r2) {
  const key = lote.id;
  if (!cache.has(key)) {
    if (cache.size >= 11) cache.delete(cache.keys().next().value);
    cache.set(key, cargarLote(lote, { pool, r2 }).then(data => data && resumirCorte(data.records)));
  }
  try {
    const corte = await cache.get(key);
    if (!corte) cache.delete(key);
    return corte;
  } catch (error) {
    cache.delete(key);
    throw error;
  }
}

export async function tableroCortes(query, { pool = env.useMemoryDb ? null : getPool(), r2 = r2PadronService } = {}) {
  const { meta } = await getClaveLookupMeta();
  const activo = meta.last_import_summary?.codigo_lote;
  const actuales = getMasterRecords();
  const [lotes] = pool ? await pool.query(`SELECT id, codigo_lote, fecha_aplicacion, fecha_extraccion, fecha_recepcion, r2_historico_key
    FROM importacion_padron_lotes WHERE estado='APLICADO'
    ORDER BY COALESCE(fecha_aplicacion, fecha_recepcion) DESC, id DESC LIMIT 12`) : [[]];
  const indice = Math.max(0, lotes.findIndex(l => l.codigo_lote === activo));
  const lista = lotes.slice(indice);
  if (!lista.length) lista.push({ codigo_lote: activo || "actual" });
  const corte = async i => {
    if (i !== 0) return leer(lista[i], pool, r2);
    if (!activos.has(actuales)) activos.set(actuales, resumirCorte(actuales));
    return activos.get(actuales);
  };
  const codigos = lista.map(l => l.codigo_lote);
  if (query.detalle === "1") {
    const inicio = codigos.indexOf(query.codigo);
    if (inicio < 0) return { cantidad: 0, filas: [] };
    const cortes = [];
    const disponibles = new Set(String(query.disponibles || "").split(","));
    for (let i = inicio; i < lista.length; i++) {
      if (!disponibles.has(codigos[i])) cortes.push(null);
      else cortes.push(await corte(i));
    }
    if (!cortes[0]) return { cantidad: 0, filas: [] };
    return listarAbonados(cortes, { ...query, buscar: String(query.buscar || ""), comparar: codigos.indexOf(query.anterior) - inicio });
  }
  const i = query.codigo ? codigos.indexOf(query.codigo) : 0;
  if (i < 0) return { resumen: null };
  const data = await corte(i);
  return {
    resumen: data?.resumen || null,
    ...(i === 0 && { lotes: lista.map((l,j) => ({
      codigo: l.codigo_lote, fecha: l.fecha_extraccion || l.fecha_aplicacion || l.fecha_recepcion || (!j && meta.updated_at) || null
    })) })
  };
}
