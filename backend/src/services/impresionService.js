// Lo que administración cambió en Sistema > Estilos de impresión. El diseño de fábrica vive en
// frontend/src/modules/impresion/areas.js; aquí solo se guarda lo que es distinto.
import { env } from "../config/env.js";
import { getPool } from "../config/db.js";
import { assertOperationalWrite } from "../utils/permissions.js";
import { createAuditLog } from "./auditService.js";

const AREAS = ["administracion", "comercializacion", "reclamos", "gerencia", "campo"];
const DIBUJOS = ["puente", "olas", "gota", "tanques", "terreno", "ninguno"];
const TITULOS = ["source", "jakarta", "figtree", "nunito", "barlowSemi", "barlow", "serif"];
const LETRAS = ["source", "jakarta"];
const PAPELES = ["carta", "oficio", "legal", "a4"];
const MAX_IMAGEN = 400_000; // unos 290 KB: la pantalla ya la manda reducida
const fail = (message, status = 400) => Object.assign(new Error(message), { status });

const imagen = (valor, nombre) => {
  if (!valor) return "";
  if (!/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/]+={0,2}$/.test(valor)) throw fail(`${nombre} debe ser una imagen PNG o JPG.`);
  if (valor.length > MAX_IMAGEN) throw fail(`${nombre} pesa demasiado. Usa una imagen más pequeña.`);
  return valor;
};

// Quién firma las constancias. Sin cambios vale el de frontend/src/modules/constancias/constanciaTexto.js.
const firmaDe = (dato) => {
  if (!dato) return null;
  const [nombre, cargo] = [dato.nombre, dato.cargo].map((valor) => String(valor ?? "").replace(/\s+/g, " ").trim());
  if (nombre.length < 3 || cargo.length < 3) throw fail("Escribe el nombre y el cargo de quien firma.");
  if (nombre.length > 60 || cargo.length > 60) throw fail("El nombre y el cargo de quien firma llevan hasta 60 letras.");
  return { nombre, cargo };
};

export const normalizarAjustes = (cuerpo = {}) => {
  const salida = {};
  const logo = imagen(cuerpo.logo, "El logo"), fondo = imagen(cuerpo.fondo, "El fondo");
  if (logo) salida.logo = logo;
  if (fondo) salida.fondo = fondo;
  if (PAPELES.includes(cuerpo.papel)) salida.papel = cuerpo.papel;
  if (cuerpo.confidencial === "todas") salida.confidencial = "todas";
  const firma = firmaDe(cuerpo.firma);
  if (firma) salida.firma = firma;
  const areas = {};
  for (const clave of AREAS) {
    const dato = cuerpo.areas?.[clave] || {}, area = {};
    if (/^#[0-9a-f]{6}$/i.test(dato.acento)) area.acento = dato.acento.toLowerCase();
    if (DIBUJOS.includes(dato.dibujo)) area.dibujo = dato.dibujo;
    if (TITULOS.includes(dato.titulos)) area.titulos = dato.titulos;
    if (LETRAS.includes(dato.letra)) area.letra = dato.letra;
    if (typeof dato.marca === "boolean") area.marca = dato.marca;
    if (Number(dato.fuerza) >= 0.03 && Number(dato.fuerza) <= 0.2) area.fuerza = Number(dato.fuerza);
    if (Object.keys(area).length) areas[clave] = area;
  }
  if (Object.keys(areas).length) salida.areas = areas;
  return salida;
};

// Cambia muy poco y lo pide cada persona que imprime: se responde de memoria.
let memoria = null;
export const leerAjustesImpresion = async () => {
  if (memoria || env.useMemoryDb) return memoria || {};
  const [[fila]] = await getPool().query("SELECT datos FROM impresion_ajustes WHERE id = 1");
  memoria = fila ? JSON.parse(fila.datos) : {};
  return memoria;
};

export const guardarAjustesImpresion = async (cuerpo, user) => {
  if (user?.role !== "admin") throw fail("Solo administración cambia los estilos de impresión.", 403);
  assertOperationalWrite(user);
  // Una pantalla abierta desde antes no manda la firma: se conserva la que hay.
  const ajustes = normalizarAjustes(cuerpo && "firma" in cuerpo ? cuerpo : { ...cuerpo, firma: (await leerAjustesImpresion()).firma });
  if (!env.useMemoryDb) {
    await getPool().query("INSERT INTO impresion_ajustes (id, datos, updated_by) VALUES (1, ?, ?) ON DUPLICATE KEY UPDATE datos = VALUES(datos), updated_by = VALUES(updated_by)", [JSON.stringify(ajustes), user.id]);
    try {
      await createAuditLog({
        actorUserId: user.id, actorName: user.full_name || user.username, action: "impresion.estilos", entityType: "impresion", entityId: 1, summary: "Cambió los estilos de impresión",
        details: { logo: Boolean(ajustes.logo), fondo: Boolean(ajustes.fondo), papel: ajustes.papel, confidencial: ajustes.confidencial, firma: ajustes.firma, areas: ajustes.areas }
      });
    } catch (error) { console.error("Auditoría de estilos de impresión fallida:", error.message); }
  }
  memoria = ajustes;
  return ajustes;
};
