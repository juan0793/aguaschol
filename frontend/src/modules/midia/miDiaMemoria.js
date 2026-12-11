import { MI_DIA_STORAGE_KEY } from "../../constants/storageKeys";
import { hoyHn } from "./miDiaDatos";

// Último día cargado, para abrirlo sin señal. En la pestaña va completo; en el teléfono
// queda sin nombres ni números de abonado (solo clave y barrio), vale solo por ese día y
// se borra al cerrar sesión (clearSession en App.jsx).
const VISTO = "controlaguas.midia.tecnico";
const leer = (almacen, de) => {
  try {
    const valor = JSON.parse(window[almacen].getItem(MI_DIA_STORAGE_KEY));
    return valor?.de === de && valor.dia?.hoy === hoyHn() ? { dia: valor.dia, en: valor.en } : null;
  } catch { return null; }
};
const guardar = (almacen, valor) => { try { window[almacen].setItem(MI_DIA_STORAGE_KEY, JSON.stringify(valor)); } catch { /* sin almacenamiento */ } };

const sinNombres = (dia) => (dia?.reclamos
  ? { ...dia, reclamos: { ...dia.reclamos, items: dia.reclamos.items.map((item) => ({ ...item, abonado_nombre: "", numero_abonado: "" })) } }
  : dia);

export const leerDia = (userId, tecnico = "") => {
  const de = `${userId}:${tecnico || ""}`;
  return leer("sessionStorage", de) || leer("localStorage", de);
};
export const guardarDia = (userId, tecnico, { dia, en }) => {
  const de = `${userId}:${tecnico || ""}`;
  guardar("sessionStorage", { de, dia, en });
  guardar("localStorage", { de, dia: sinNombres(dia), en });
};

// En la vista previa, el técnico cuyo día se mira; Reclamos usa el mismo.
export const leerTecnicoVisto = () => { try { return window.sessionStorage.getItem(VISTO) || ""; } catch { return ""; } };
export const guardarTecnicoVisto = (id) => { try { window.sessionStorage.setItem(VISTO, String(id || "")); } catch { /* sin almacenamiento */ } };
