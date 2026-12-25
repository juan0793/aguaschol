// Quién imprime y lo que administración cambió en Sistema › Estilos de impresión. La app lo dice
// una vez (configurarImpresion); los cambios se leen al preparar la primera hoja, no al entrar.
import { AREAS, claveDeHoja, esConfidencial, legible } from "./areas.js";
import { DIBUJOS } from "./dibujos.js";
import { papelValido } from "./papeles.js";

const GUARDADO = "controlaguas.impresion.ajustes", PAPEL = "controlaguas.impresion.papel";
const VIGENCIA = 5 * 60 * 1000;
let rol = "admin", pedir = null, actuales = null, leido = 0, enCurso = null;

const leerLocal = (llave) => { try { return JSON.parse(localStorage.getItem(llave)); } catch { return null; } };
const guardarLocal = (llave, valor) => { try { localStorage.setItem(llave, JSON.stringify(valor)); } catch { /* sin almacenamiento: vale para esta sesión */ } };

export const configurarImpresion = (usuario) => { rol = usuario?.rol || "admin"; pedir = usuario?.apiFetch || null; };
export const fijarAjustes = (ajustes) => { actuales = ajustes || {}; leido = Date.now(); guardarLocal(GUARDADO, actuales); };

// Con la última copia a mano nunca se espera a la red: se actualiza por detrás.
export async function leerAjustes() {
  actuales ||= leerLocal(GUARDADO);
  if (pedir && Date.now() - leido > VIGENCIA) {
    enCurso ||= (async () => {
      try {
        const respuesta = await pedir("/impresion/ajustes", { sinAnotarFalla: true });
        if (respuesta.ok) fijarAjustes((await respuesta.json()).ajustes);
      } catch { /* sin señal: sigue lo último guardado o el diseño de fábrica */ } finally { enCurso = null; }
    })();
    if (!actuales) await enCurso;
  }
  return actuales || {};
}

// Para lo que no puede salir viejo, como quién firma: espera la copia al día, pero no más de 3 s.
export async function ajustesAlDia() {
  await leerAjustes();
  if (enCurso) await Promise.race([enCurso, new Promise((listo) => setTimeout(listo, 3000))]);
  return actuales || {};
}

// El diseño de fábrica con lo que se haya cambiado, sin aceptar valores que rompan la hoja.
export const areaCon = (clave, ajustes = {}, letras = null) => {
  const fabrica = AREAS[clave], cambio = ajustes.areas?.[clave] || {};
  const area = { ...fabrica };
  if (legible(cambio.acento)) area.acento = legible(cambio.acento);
  if (DIBUJOS[cambio.dibujo]) area.dibujo = cambio.dibujo;
  if (!letras || letras[cambio.titulos]) area.titulos = cambio.titulos || fabrica.titulos;
  if (!letras || letras[cambio.letra]?.texto) area.letra = cambio.letra || fabrica.letra;
  if (typeof cambio.marca === "boolean") area.marca = cambio.marca;
  if (Number(cambio.fuerza)) area.fuerza = Math.min(0.2, Math.max(0.03, Number(cambio.fuerza)));
  return area;
};
// Las hojas de Comercialización se le entregan al abonado: nunca llevan el sello.
export const areaDeHoja = (reportType, ajustes, letras) => {
  const clave = claveDeHoja(reportType, rol);
  return { ...areaCon(clave, ajustes, letras), confidencial: clave !== "comercializacion" && (ajustes?.confidencial === "todas" || esConfidencial(reportType)) };
};

// El papel que esta persona eligió la última vez; si no, el que puso administración.
export const papelInicial = (ajustes = {}) => papelValido(leerLocal(PAPEL) || ajustes.papel);
export const recordarPapel = (papel) => guardarLocal(PAPEL, papelValido(papel));
