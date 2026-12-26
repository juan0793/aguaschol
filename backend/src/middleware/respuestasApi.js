// La API vive en otro dominio y el navegador solo recuerda el permiso (OPTIONS) si la petición
// permite usar su caché. Por eso la app ya no pide con "no-store": que nada quede guardado lo
// dice el servidor aquí, para toda la API. Una ruta que sí se puede guardar lo cambia después.
export const respuestasApi = (req, res, next) => {
  res.setHeader("Cache-Control", "private, no-store");
  // Con If-None-Match, Chrome vuelve a pedir el permiso cada vez. La app manda el sello de lo
  // que ya tiene en X-Sello y aquí se lee igual: sin cambios, la respuesta es un 304 vacío.
  const sello = req.headers["x-sello"];
  if (sello && !req.headers["if-none-match"]) req.headers["if-none-match"] = sello;
  next();
};
