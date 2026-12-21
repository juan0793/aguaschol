import fs from "node:fs/promises";
import http from "node:http";
import https from "node:https";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import zlib from "node:zlib";

const rootDir = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(rootDir, "dist");
const port = Number(process.env.PORT ?? 3000);
const host = "0.0.0.0";
const rawApiTarget = String(process.env.VITE_API_URL || process.env.API_URL || process.env.BACKEND_URL || "").replace(/\/$/, "");
const apiTarget = rawApiTarget.endsWith("/api") ? rawApiTarget.slice(0, -4) : rawApiTarget;

// Servidor estatico usado por Railway para publicar el frontend compilado.
const mimeTypes = {
  ".css": "text/css; charset=utf-8",
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
  ".ico": "image/x-icon",
  ".txt": "text/plain; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2"
};

const resolveRequestPath = (urlPath) => {
  const normalizedPath = decodeURIComponent(urlPath.split("?")[0]);
  const requestedPath = normalizedPath === "/" ? "/index.html" : normalizedPath;
  const safePath = path.normalize(requestedPath).replace(/^(\.\.[/\\])+/, "");
  return path.resolve(distDir, `.${safePath}`);
};

// El código y los estilos se mandan comprimidos (la app baja de ~1.6 MB a una fracción).
// Cada archivo se comprime una vez, fuera del hilo principal, y queda en memoria.
const compressible = new Set([".css", ".html", ".js", ".json", ".webmanifest", ".svg", ".txt"]);
const encoders = {
  br: (content) => promisify(zlib.brotliCompress)(content, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 9, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: content.length } }),
  gzip: (content) => promisify(zlib.gzip)(content, { level: 9 })
};
const encodedFiles = new Map();

const acceptedEncoding = (req) => {
  const offered = String(req.headers["accept-encoding"] ?? "").toLowerCase().split(",").map((item) => item.trim());
  const accepts = (name) => offered.some((item) => item.split(";")[0].trim() === name && !/;\s*q=0(\.0*)?$/.test(item));
  return accepts("br") ? "br" : accepts("gzip") ? "gzip" : "";
};

const readEncoded = async (filePath, encoding) => {
  const { mtimeMs } = await fs.stat(filePath);
  const key = `${encoding}:${filePath}`;
  const saved = encodedFiles.get(key);
  if (saved?.mtimeMs === mtimeMs) return saved.content;
  const content = fs.readFile(filePath).then(encoders[encoding]);
  encodedFiles.set(key, { mtimeMs, content });
  content.catch(() => encodedFiles.delete(key));
  return content;
};

const sendFile = async (filePath, req, res) => {
  const extension = path.extname(filePath).toLowerCase();
  const canEncode = compressible.has(extension);
  const encoding = canEncode ? acceptedEncoding(req) : "";
  const content = encoding ? await readEncoded(filePath, encoding) : await fs.readFile(filePath);
  const revalidate = ["index.html", "manifest.webmanifest", "sw.js"].includes(path.basename(filePath));
  // Solo /assets/ lleva hash en el nombre; iconos y demás archivos de public/ pueden cambiar sin renombrarse.
  const hashed = path.relative(distDir, filePath).split(path.sep)[0] === "assets";
  res.writeHead(200, {
    "Content-Type": mimeTypes[extension] ?? "application/octet-stream",
    "Content-Length": content.length,
    ...(canEncode ? { Vary: "Accept-Encoding" } : {}),
    ...(encoding ? { "Content-Encoding": encoding } : {}),
    "Cache-Control": revalidate ? "no-cache" : hashed ? "public, max-age=31536000, immutable" : "public, max-age=86400"
  });
  res.end(content);
};

const isProxyPath = (urlPath = "") =>
  urlPath === "/api" ||
  urlPath.startsWith("/api/") ||
  urlPath === "/uploads" ||
  urlPath.startsWith("/uploads/");

const proxyToBackend = (req, res) => {
  if (!apiTarget) {
    res.writeHead(503, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ message: "Frontend sin API configurada. Define VITE_API_URL o BACKEND_URL con la URL del backend." }));
    return;
  }

  const targetUrl = new URL(req.url ?? "/", apiTarget);
  const transport = targetUrl.protocol === "https:" ? https : http;
  const proxyReq = transport.request(
    targetUrl,
    {
      method: req.method,
      headers: {
        ...req.headers,
        host: targetUrl.host,
        "x-forwarded-host": req.headers.host ?? "",
        "x-forwarded-proto": "https"
      }
    },
    (proxyRes) => {
      res.writeHead(proxyRes.statusCode ?? 502, proxyRes.headers);
      proxyRes.pipe(res);
    }
  );

  proxyReq.on("error", (error) => {
    res.writeHead(502, { "Content-Type": "application/json; charset=utf-8" });
    res.end(JSON.stringify({ message: `No fue posible conectar con el backend: ${error.message}` }));
  });

  req.pipe(proxyReq);
};

const server = http.createServer(async (req, res) => {
  try {
    const urlPath = (req.url ?? "/").split("?")[0];
    if (isProxyPath(urlPath)) {
      proxyToBackend(req, res);
      return;
    }

    const filePath = resolveRequestPath(req.url ?? "/");

    try {
      const stats = await fs.stat(filePath);
      if (stats.isFile()) {
        await sendFile(filePath, req, res);
        return;
      }
    } catch {
      // Fall through to SPA entry.
    }

    // Un archivo de una versión anterior (otro hash) ya no existe tras un despliegue.
    // Responder con index.html y 200 hacía que el service worker lo guardara como si
    // fuera el código, y esa pantalla quedaba rota en el celular (en blanco sin señal).
    if (/^\/(assets|icons)\//.test(urlPath) || path.extname(urlPath)) {
      res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" });
      res.end("No encontrado");
      return;
    }

    await sendFile(path.resolve(distDir, "index.html"), req, res);
  } catch (error) {
    res.writeHead(500, { "Content-Type": "text/plain; charset=utf-8" });
    res.end(`No fue posible servir el frontend: ${error.message}`);
  }
});

server.listen(port, host, () => {
  console.log(`Frontend ejecutandose en http://${host}:${port}`);
});
