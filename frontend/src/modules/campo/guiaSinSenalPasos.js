// Guía corta de trabajo sin señal en Puntos GPS. Se muestra una vez por celular;
// al cambiar lo que explica, se sube la versión de la llave para que vuelva a salir.
// v2 (2026-12-01): el paso 1 suma recorrer el barrio de cerca con señal.
export const GUIA_SIN_SENAL_KEY = "controlaguas.campo.guiaSinSenal.v2";

const storageDe = (storage) => {
  if (storage !== undefined) return storage;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
};

export const guiaSinSenalVista = (storage) => {
  try {
    const store = storageDe(storage);
    if (!store) return true;
    return store.getItem(GUIA_SIN_SENAL_KEY) != null;
  } catch {
    // Sin almacenamiento no se puede recordar: mejor no insistir en cada apertura.
    return true;
  }
};

export const marcarGuiaSinSenalVista = (storage, ahora = new Date()) => {
  try {
    storageDe(storage)?.setItem(GUIA_SIN_SENAL_KEY, ahora.toISOString());
    return true;
  } catch {
    return false;
  }
};

export const PASOS_GUIA_SIN_SENAL = [
  {
    id: "zona",
    titulo: "Guarda el mapa antes de salir",
    texto: "Con señal o Wi‑Fi, acerca el mapa al barrio donde vas a trabajar, toca Capas y luego «Guardar esta zona». Después recorre unos segundos las calles del barrio con el mapa de cerca: ese detalle también queda guardado y sin datos verás las calles más claras."
  },
  {
    id: "gps",
    titulo: "El GPS se enciende solo",
    texto: "Sin datos móviles el GPS tarda 1 o 2 minutos en ubicarte. Espera al aire libre, con la app abierta, hasta que arriba diga «GPS ± m»."
  },
  {
    id: "marcar",
    titulo: "Marca donde estás parado",
    texto: "El botón se activa cuando el GPS te ubica. Si el mapa sale gris, la mira te sigue sola. Si ves las calles, puedes mover la mira con el dedo."
  },
  {
    id: "envio",
    titulo: "Tus puntos no se pierden",
    texto: "Sin señal, cada punto queda guardado en el celular como «Por enviar» y se manda solo cuando vuelve la señal. No cierres sesión ni borres los datos del navegador hasta que diga «Todo enviado»."
  }
];
