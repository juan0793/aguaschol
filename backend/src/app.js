import compression from "compression";
import cors from "cors";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { getDatabaseStatus } from "./config/db.js";
import { env } from "./config/env.js";
import { getMapTileHandler } from "./controllers/mapTileController.js";
import { requireAdmin, requireAuth, requireMediaAuth, requireRoles } from "./middleware/authMiddleware.js";
import barrioCodeRoutes from "./routes/barrioCodeRoutes.js";
import claveLookupRoutes from "./routes/claveLookupRoutes.js";
import { errorHandler } from "./middleware/errorHandler.js";
import aiRoutes from "./routes/aiRoutes.js";
import authRoutes from "./routes/authRoutes.js";
import inmuebleRoutes from "./routes/inmuebleRoutes.js";
import fieldValidationRoutes from "./routes/fieldValidationRoutes.js";
import mapPointRoutes from "./routes/mapPointRoutes.js";
import planosRoutes from "./routes/planosRoutes.js";
import pozosRoutes from "./routes/pozosRoutes.js";
import profileRoutes from "./routes/profileRoutes.js";
import transportRoutes from "./routes/transportRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import foxProImportRoutes from "./routes/foxProImportRoutes.js";
import clandestinosRoutes from "./routes/clandestinosRoutes.js";
import inspeccionesRoutes from "./routes/inspeccionesRoutes.js";
import entregasRoutes from "./routes/entregasRoutes.js";
import notesRoutes from "./routes/notesRoutes.js";
import railwaySummaryRouter from "./routes/railwayRoutes.js";
import fallasRoutes from "./routes/fallasRoutes.js";
import reclamosRoutes from "./routes/reclamosRoutes.js";
import serviciosReclamosRoutes from "./routes/serviciosReclamosRoutes.js";
import impresionRoutes from "./routes/impresionRoutes.js";
import constanciasRoutes from "./routes/constanciasRoutes.js";
import reclamosComercialRoutes from "./routes/reclamosComercialRoutes.js";
import miDiaRoutes from "./routes/miDiaRoutes.js";
import { capturarFallas } from "./middleware/fallasCapture.js";
import { medirConsumo } from "./middleware/consumoCapture.js";
import { respuestasApi } from "./middleware/respuestasApi.js";
import teamActivityRoutes from "./routes/teamActivityRoutes.js";
import gisRoutes from "./modules/gis/gis.routes.js";
import managerReportRoutes from "./routes/managerReportRoutes.js";
import { readStoredFile } from "./services/fileStorageService.js";

const app = express();
app.disable("x-powered-by");
if (env.isRailway) app.set("trust proxy", 1);
const localOrigins = env.isRailway ? [] : ["http://127.0.0.1:5173", "http://localhost:5173"];
const productionOrigins = env.isRailway ? ["https://www.controlaguas.com", "https://controlaguas.com"] : [];
const allowedOrigins = new Set([...env.frontendUrls, ...localOrigins, ...productionOrigins]);
const frontendDistAvailable = fs.existsSync(env.frontendDistDir);
const frontendAssetsDir = path.join(env.frontendDistDir, "assets");
const frontendAssetsAvailable = fs.existsSync(frontendAssetsDir);
const planosPdfDir = path.resolve(env.dbRoot, "backend", "data", "planos");

const getOriginHost = (value) => {
  if (!value) return "";

  try {
    return new URL(value).host;
  } catch {
    return "";
  }
};

// Los listados del padrón pesan varios MB en JSON y comprimidos bajan a una fracción: sin
// esto el celular los bajaba completos. /api/auth queda fuera porque responde secretos.
app.use(compression({
  filter: (req, res) => !req.originalUrl.startsWith("/api/auth") && compression.filter(req, res)
}));

if (frontendDistAvailable) {
  if (frontendAssetsAvailable) {
    app.use("/assets", express.static(frontendAssetsDir));
  }

  app.use(express.static(env.frontendDistDir));

  app.get(/^\/(?!api(?:\/|$)|uploads(?:\/|$)).*/, (_req, res) => {
    res.sendFile(path.join(env.frontendDistDir, "index.html"));
  });
}

app.use((_req, res, next) => {
  res.set({
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "SAMEORIGIN",
    "Referrer-Policy": "no-referrer",
    "Permissions-Policy": "camera=(self), geolocation=(self), microphone=()"
  });
  next();
});

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const requestHost = String(req.headers["x-forwarded-host"] ?? req.headers.host ?? "")
      .split(",")[0]
      .trim();
    const sameHost = Boolean(origin) && getOriginHost(origin) === requestHost;
    const allowByRailwayFallback = env.isRailway && (allowedOrigins.size === 0 || sameHost);

    if (!origin || allowedOrigins.has(origin) || sameHost || allowByRailwayFallback) {
      // ETag no es un encabezado de respuesta expuesto por defecto en CORS: sin
      // esto el frontend lo leia como null y no podia revalidar (If-None-Match).
      // Solo se expone ese encabezado; los origenes permitidos no cambian.
      // maxAge: el navegador recuerda el permiso dos horas en vez de preguntar (OPTIONS)
      // antes de cada consulta, que en datos moviles era un viaje de mas por peticion.
      callback(null, { origin: true, credentials: true, exposedHeaders: ["ETag"], maxAge: 7200 });
      return;
    }

    callback(new Error("Origen no permitido por CORS."));
  })
);
app.use(medirConsumo);
app.use("/api", respuestasApi);
app.use("/api/integracion/foxpro", foxProImportRoutes);
app.use(express.json({ limit: "8mb" }));
app.use("/api", capturarFallas);
const privateAssetHeaders = (res) => {
  if (!String(res.getHeader("Cache-Control") || "").includes("no-store")) res.setHeader("Cache-Control", "private, max-age=300");
};
const serveUpload = async (req, res, next) => {
  try {
    const file = await readStoredFile(`/uploads/${req.params.fileName}`);
    privateAssetHeaders(res);
    res.type(file.contentType);
    if (file.etag) res.setHeader("ETag", file.etag);
    res.send(file.buffer);
  } catch (error) {
    next(error);
  }
};
app.get("/uploads/:fileName", requireMediaAuth, serveUpload);
app.get("/api/uploads/:fileName", requireMediaAuth, serveUpload);
app.use("/planos-pdf", requireMediaAuth, express.static(planosPdfDir, { setHeaders: privateAssetHeaders }));
app.use("/api/planos-pdf", requireMediaAuth, express.static(planosPdfDir, { setHeaders: privateAssetHeaders }));

app.get("/api/health", (_req, res) => {
  const db = getDatabaseStatus();
  res.json({
    ok: true,
    mode: db.mode,
    dbReady: db.ready,
    dbError: env.isProduction ? undefined : db.lastError
  });
});

app.get("/", (_req, res) => {
  if (env.frontendUrl) {
    res.redirect(302, env.frontendUrl);
    return;
  }

  res.type("html").send(`
    <!doctype html>
    <html lang="es">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>Aguas de Choluteca API</title>
        <style>
          body {
            margin: 0;
            min-height: 100vh;
            display: grid;
            place-items: center;
            font-family: Arial, sans-serif;
            background: #f3f8fd;
            color: #14344f;
          }
          main {
            width: min(620px, calc(100% - 32px));
            padding: 28px;
            border: 1px solid rgba(21, 118, 209, 0.18);
            border-radius: 18px;
            background: #fff;
            box-shadow: 0 18px 42px rgba(16, 55, 91, 0.08);
          }
          h1 { margin: 0 0 10px; font-size: 24px; }
          p { line-height: 1.5; }
          code {
            padding: 2px 6px;
            border-radius: 6px;
            background: #edf5fc;
          }
        </style>
      </head>
      <body>
        <main>
          <h1>Backend de Aguas de Choluteca activo</h1>
          <p>Este dominio corresponde al servicio API. Para abrir la aplicacion web, configura la variable <code>FRONTEND_URL</code> del backend con el dominio del servicio frontend en Railway.</p>
          <p>Estado tecnico: <a href="/api/health">/api/health</a></p>
        </main>
      </body>
    </html>
  `);
});

app.get("/api/map-tiles/:z/:x/:y.png", getMapTileHandler);

app.use("/api/auth", authRoutes);
app.use("/api/reports", requireAuth, managerReportRoutes);
app.use("/api/admin/notes", requireAuth, notesRoutes);
app.use("/api/railway", requireAuth, requireRoles("admin", "gerente"), railwaySummaryRouter);
app.use("/api/fallas", requireAuth, fallasRoutes);
app.use("/api/admin/team-activity", requireAuth, requireRoles("admin", "gerente"), teamActivityRoutes);
app.use("/api/ai", requireAuth, aiRoutes);
app.use("/api/barrios", requireAuth, barrioCodeRoutes);
app.use("/api/claves", requireAuth, claveLookupRoutes);
app.use("/api/inmuebles", requireAuth, inmuebleRoutes);
app.use("/api/clandestinos", requireAuth, clandestinosRoutes);
app.use("/api/field-validation", requireAuth, fieldValidationRoutes);
app.use("/api/inspecciones", requireAuth, inspeccionesRoutes);
app.use("/api/mi-dia", requireAuth, miDiaRoutes);
app.use("/api/entregas/reclamos", requireAuth, reclamosRoutes);
app.use("/api/reclamos-servicio", requireAuth, serviciosReclamosRoutes);
app.use("/api/impresion", requireAuth, impresionRoutes);
app.use("/api/constancias", requireAuth, constanciasRoutes);
app.use("/api/reclamos-comercial", requireAuth, reclamosComercialRoutes);
app.use("/api/entregas", requireAuth, entregasRoutes);
app.use("/api/gis", requireAuth, gisRoutes);
app.use("/api/map-points", requireAuth, mapPointRoutes);
app.use("/api/planos", requireAuth, planosRoutes);
app.use("/api/pozos", requireAuth, pozosRoutes);
app.use("/api/profile", requireAuth, profileRoutes);
app.use("/api/transport", requireAuth, transportRoutes);
app.use("/api/users", requireAuth, requireAdmin, userRoutes);

app.use(errorHandler);

export default app;
