// Lo leído en Buscar clave, en la memoria de la pestaña: una manzana ya vista no vuelve a pedirse
// durante un minuto. Nada se guarda en el navegador y se borra al cambiar de usuario.
import { crearConsulta } from "../consultaRapida.js";

const VIGENCIA_MS = 60_000, MAXIMO = 60;
const via = crearConsulta("/claves/buscador");
const memoria = new Map(); // llave → { hora, datos }
const enCurso = new Map(); // llave → promesa
export const sesion = { usuario: null, q: "", elegida: "", hoja: [], ultimas: [], fechas: null };

export const usarMemoriaDe = (usuario) => {
  if (sesion.usuario === usuario) return;
  memoria.clear(); enCurso.clear();
  Object.assign(sesion, { usuario, q: "", elegida: "", hoja: [], ultimas: [], fechas: null });
};
const guardar = (llave, datos) => {
  memoria.delete(llave);
  memoria.set(llave, { hora: Date.now(), datos });
  if (memoria.size > MAXIMO) memoria.delete(memoria.keys().next().value);
};

export const guardado = (llave) => {
  const dato = memoria.get(llave);
  return dato && Date.now() - dato.hora < VIGENCIA_MS ? dato.datos : null;
};
export const preparar = (apiFetch) => via.preparar(apiFetch);

export const pedir = (apiFetch, llave) => {
  const listo = guardado(llave);
  if (listo) return Promise.resolve(listo);
  if (enCurso.has(llave)) return enCurso.get(llave);
  const de = sesion.usuario;
  const promesa = (async () => {
    const respuesta = await via.consultar(apiFetch, llave);
    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) throw new Error(datos.message || "No se pudo consultar.");
    if (sesion.usuario !== de) return datos;
    guardar(llave, datos);
    // Una cuenta sola trae su manzana: los lotes vecinos quedan listos.
    if (datos.manzana) guardar(`${datos.manzana.barrio}-${datos.manzana.mz}`, { tipo: "manzana", barrio: datos.manzana.barrio, mz: datos.manzana.mz, manzana: datos.manzana, filas: [], fechas: datos.fechas });
    sesion.fechas = datos.fechas;
    return datos;
  })().finally(() => { if (enCurso.get(llave) === promesa) enCurso.delete(llave); });
  enCurso.set(llave, promesa);
  return promesa;
};

let plano = null;
export const pedirPlano = (apiFetch) => {
  plano ||= apiFetch("/claves/buscador/plano", { cache: "default" }).then((r) => { if (!r.ok) throw new Error("plano"); return r.json(); }).catch((error) => { plano = null; throw error; });
  return plano;
};
