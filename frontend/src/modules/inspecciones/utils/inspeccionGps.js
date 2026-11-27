// Mensajes y lectura de coordenadas del panel GPS de una inspección.
// Sin dependencias del navegador para poder probarlas con node --test.

const esIphone = (ua) => /iPhone|iPad|iPod/i.test(ua || "");
const esChromeIphone = (ua) => esIphone(ua) && /CriOS/i.test(ua || "");

const PERMISO_IPHONE_SAFARI =
  "En iPhone: Ajustes > Privacidad y seguridad > Localización > Sitios web de Safari, elige «Al usar la app» y activa «Ubicación exacta». Luego, en Safari, toca «aA» > Configuración del sitio web > Ubicación > Permitir.";
const PERMISO_IPHONE_CHROME =
  "En iPhone con Chrome: Ajustes > Chrome > Ubicación, elige «Al usar la app» y activa «Ubicación exacta».";

export const ayudaGpsInspeccion = (error, { disponible = true, userAgent = globalThis.navigator?.userAgent || "" } = {}) => {
  const permisoIphone = esChromeIphone(userAgent) ? PERMISO_IPHONE_CHROME : esIphone(userAgent) ? PERMISO_IPHONE_SAFARI : "";
  const manual = "Mientras tanto puedes escribir las coordenadas abajo.";

  if (!disponible) {
    return `Este navegador no entrega la ubicación (se necesita abrir el sistema con https). ${manual}`;
  }
  if (error?.code === 1) {
    const pasos = permisoIphone || "Permite la ubicación para este sitio en la configuración del navegador.";
    return `El teléfono bloqueó la ubicación. ${pasos} ${manual}`;
  }
  if (error?.code === 3) {
    return `El GPS tardó demasiado en responder. Sal a cielo abierto y vuelve a intentar. ${manual}`;
  }
  return `El teléfono no pudo calcular la ubicación. Revisa que la Localización esté activada${permisoIphone ? " y el permiso del navegador" : ""} y vuelve a intentar. ${manual}`;
};

// Acepta "13.3012, -87.1934", "13.3012 -87.1934", "13,3012; -87,1934" o
// "13,3012 -87,1934" (coma decimal). Una sola coma separa latitud y longitud.
export const coordenadasDeTexto = (texto) => {
  const limpio = String(texto || "").trim();
  if (!limpio) return null;
  const comas = (limpio.match(/,/g) || []).length;
  const separador = limpio.includes(";") ? ";" : comas === 1 ? "," : /\s+/;
  const partes = limpio.split(separador).map((parte) => parte.trim()).filter(Boolean);
  if (partes.length !== 2) return null;
  const [latitude, longitude] = partes.map((parte) => Number(parte.replace(",", ".")));
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return { latitude, longitude };
};
