import { consultaDe, pantallaDe } from "../services/consumoRules.js";
import { anotarConsumo } from "../services/consumoService.js";

// Mide cada respuesta al terminar: quién la pidió, desde qué pantalla, cuánto tardó el servidor
// y cuánto se envió ya comprimido. No guarda direcciones, claves ni lo que se buscó.
const SE_MIDE = /^\/(api|uploads|planos-pdf)\//;

export const medirConsumo = (req, res, next) => {
  if (req.method === "OPTIONS" || !SE_MIDE.test(req.path) || req.path === "/api/health") return next();
  const { socket } = req;
  const enviados = socket.bytesWritten || 0;
  let desde = performance.now();
  // Una foto que sube despacio desde la calle no es trabajo del servidor: se cuenta desde que terminó de llegar.
  if (Number(req.headers["content-length"]) > 0 || req.headers["transfer-encoding"]) req.once("end", () => { desde = performance.now(); });
  res.once("close", () => {
    const url = req.originalUrl || "";
    const user = req.authUser;
    anotarConsumo({
      usuario: Number(user?.id) || 0,
      // Administración probando otro perfil sigue siendo consumo de Administración.
      rol: user?.preview ? "admin" : user?.role || "",
      pantalla: pantallaDe(req.headers["x-vista"], url),
      consulta: consultaDe({ metodo: req.method, url, ruta: req.route?.path }),
      ms: Math.max(0, performance.now() - desde),
      bytes: Math.max(0, (socket.bytesWritten || 0) - enviados)
    });
  });
  next();
};
