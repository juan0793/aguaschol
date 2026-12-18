// Si la factura del ciclo ya se entregó, para la consulta de cuentas (sin base de datos,
// con pruebas). Una factura entregada no deja registro propio: el lote guarda cuántas se
// repartieron y anota solo las que sobraron. Por eso, si el barrio tuvo un lote de
// facturas cerrado en el ciclo y la cuenta no quedó de sobrante, se entregó (la misma
// lectura que Exclusiones, ver entregaDelCiclo).
import { entregaDelCiclo, llaveExclusion } from "./entregasExclusionesRules.js";
import { toIsoDate } from "./entregasRules.js";

// "05" y "5" son el mismo barrio; "00" no es un barrio real del padrón.
export const barrioDeCuenta = (clave) => {
  const codigo = String(clave ?? "").trim().split("-")[0];
  return /^\d{1,4}$/.test(codigo) && Number(codigo) > 0 ? String(Number(codigo)) : "";
};

const agregar = (mapa, llave, fila) => {
  if (!llave) return;
  if (!mapa.has(llave)) mapa.set(llave, []);
  mapa.get(llave).push(fila);
};

// Arma los índices una sola vez por foto: cada búsqueda después es una lectura de mapa.
export const indexarFoto = ({ desde = "", hasta = "", lotes = [], documentos = [], exclusiones = [] }) => {
  const porBarrio = new Map();
  const porAbonado = new Map();
  const porClave = new Map();
  const excluidas = new Map();
  for (const lote of lotes) agregar(porBarrio, barrioDeCuenta(`${lote.barrio_codigo ?? ""}-`), { ...lote, fecha: toIsoDate(lote.fecha) });
  for (const documento of documentos) {
    const fila = { ...documento, fecha: toIsoDate(documento.fecha), fecha_entrega_final: toIsoDate(documento.fecha_entrega_final) };
    const abonado = llaveExclusion("ABONADO", documento.numero_abonado);
    if (abonado) agregar(porAbonado, abonado, fila);
    // Sin abonado anotado, el documento se reconoce por la clave.
    else agregar(porClave, llaveExclusion("CLAVE", documento.clave_catastral), fila);
  }
  for (const exclusion of exclusiones) excluidas.set(`${exclusion.tipo}:${exclusion.llave}`, exclusion.nota || "");
  return { desde, hasta, porBarrio, porAbonado, porClave, excluidas };
};

// Estado de la factura de una cuenta del padrón de Aguas en el ciclo:
//   ENTREGADA, REENTREGADA, SOBRANTE, LOTE_ABIERTO, SIN_LOTE, SIN_BARRIO (de entregaDelCiclo)
//   OTRO_DEPARTAMENTO  la cuenta está en Exclusiones: la entrega otro departamento
export const facturaDeCuenta = (foto, { abonado, clave } = {}) => {
  if (!foto) return null;
  const llaveAbonado = llaveExclusion("ABONADO", abonado);
  const llaveClave = llaveExclusion("CLAVE", clave);
  const ciclo = { desde: foto.desde, hasta: foto.hasta };
  const exclusion = foto.excluidas.get(`ABONADO:${llaveAbonado}`) ?? foto.excluidas.get(`CLAVE:${llaveClave}`);
  if (exclusion !== undefined) return { estado: "OTRO_DEPARTAMENTO", nota: exclusion, ...ciclo };
  const documentos = [...(foto.porAbonado.get(llaveAbonado) || []), ...(foto.porClave.get(llaveClave) || [])];
  const barrio = barrioDeCuenta(clave);
  const { estado, tecnico = "", fecha = "", fecha_entrega_final = "", lote_id = null } = entregaDelCiclo({ documentos, lotes: foto.porBarrio.get(barrio) || [], barrio });
  const documento = documentos.find((item) => item.lote_id === lote_id);
  return {
    estado,
    tecnico,
    fecha,
    ...(fecha_entrega_final ? { fecha_entrega_final } : {}),
    ...(documento?.motivo ? { motivo: documento.motivo } : {}),
    ...ciclo
  };
};
