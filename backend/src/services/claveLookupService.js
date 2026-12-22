import fs from "node:fs";
import path from "node:path";
import XLSX from "xlsx";
import { env } from "../config/env.js";
import { createAuditLog } from "./auditService.js";
import { resolveBarrioFromRecord, resolveBarrioNameFromClave, versionCatalogoBarrios } from "./barrioCodeService.js";
import { persistActivePadron } from "./padronSnapshotService.js";
import { r2PadronService } from "./r2PadronService.js";

const maestroPath = path.resolve(env.padronDataDir, "maestro-claves.json");
const maestroMetaPath = path.resolve(env.padronDataDir, "maestro-meta.json");
const maestroSourcePath = path.resolve(env.padronDataDir, "maestro-source-upload.bin");
const alcaldiaPath = path.resolve(env.padronDataDir, "alcaldia-claves.json");
const alcaldiaMetaPath = path.resolve(env.padronDataDir, "alcaldia-meta.json");
const alcaldiaSourcePath = path.resolve(env.padronDataDir, "alcaldia-source-upload.bin");

const excelMimeTypeByExtension = {
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
};

const sortByClave = (items) =>
  [...items].sort((a, b) => a.clave_catastral.localeCompare(b.clave_catastral, "es"));

const normalizeHeader = (value = "") =>
  value
    .toString()
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");

const sanitizeExcelText = (value = "") =>
  String(value ?? "")
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "")
    .trim();

const normalizeWorksheetName = (value = "padron") => {
  const cleaned = sanitizeExcelText(value).replace(/[:\\/?*[\]]/g, " ").trim();
  return (cleaned || "padron").slice(0, 31);
};

const formatLookupKeyFromDigits = (digits = "") => {
  const cleanedDigits = String(digits).replace(/\D/g, "");

  if (![6, 7, 8, 9].includes(cleanedDigits.length)) {
    return "";
  }

  const chunkSizes = [7, 9].includes(cleanedDigits.length) ? [3, 2, 2, 2] : [2, 2, 2, 2];
  const groups = [];
  let cursor = 0;

  for (const size of chunkSizes) {
    if (cursor >= cleanedDigits.length) break;
    groups.push(cleanedDigits.slice(cursor, cursor + size));
    cursor += size;
  }

  return groups.join("-");
};

export const normalizeLookupKey = (value = "") => {
  const raw = value
    .toString()
    .trim();
  const digitsOnly = raw.replace(/\D/g, "");
  const inferred = raw.includes("-") ? "" : formatLookupKeyFromDigits(digitsOnly);
  const cleaned = (inferred || raw)
    .replace(/[^\d-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  const parts = cleaned.split("-").filter(Boolean);

  if (
    ![3, 4].includes(parts.length) ||
    parts.some((part) => !/^\d{2,3}$/.test(part))
  ) {
    const error = new Error("La clave debe tener tres o cuatro bloques de 2 a 3 digitos.");
    error.status = 400;
    throw error;
  }

  return parts.join("-");
};

const buildBaseKey = (clave = "") => {
  const parts = clave.split("-").filter(Boolean);
  return parts.length >= 3 ? parts.slice(0, 3).join("-") : "";
};

const ensureDataDir = () => {
  fs.mkdirSync(path.dirname(maestroPath), { recursive: true });
};

const readJsonFile = (filePath, fallback) => {
  if (!fs.existsSync(filePath)) {
    return fallback;
  }

  try {
    const raw = fs.readFileSync(filePath, "utf8").replace(/^\uFEFF/, "");
    const parsed = JSON.parse(raw);
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
};

const writeJsonFile = (filePath, data) => {
  ensureDataDir();
  fs.writeFileSync(filePath, JSON.stringify(data, null, 2), "utf8");
};

const writeBinaryFile = (filePath, buffer) => {
  ensureDataDir();
  fs.writeFileSync(filePath, buffer);
};

const summarizePadronChanges = (currentRows = [], nextRows = []) => {
  const currentMap = new Map(currentRows.map((item) => [item.clave_catastral, item]));
  const nextMap = new Map(nextRows.map((item) => [item.clave_catastral, item]));

  let added = 0;
  let removed = 0;
  let changed = 0;

  nextMap.forEach((nextItem, clave) => {
    const currentItem = currentMap.get(clave);
    if (!currentItem) {
      added += 1;
      return;
    }

    if (
      (currentItem.inquilino ?? "") !== (nextItem.inquilino ?? "") ||
      (currentItem.nombre ?? "") !== (nextItem.nombre ?? "") ||
      Number(currentItem.total ?? 0) !== Number(nextItem.total ?? 0)
    ) {
      changed += 1;
    }
  });

  currentMap.forEach((_currentItem, clave) => {
    if (!nextMap.has(clave)) {
      removed += 1;
    }
  });

  return {
    added,
    removed,
    changed
  };
};

const summarizeRowsByKey = (currentRows = [], nextRows = [], key = "clave_catastral") => {
  const currentMap = new Map(currentRows.map((item) => [item[key], item]));
  const nextMap = new Map(nextRows.map((item) => [item[key], item]));

  let added = 0;
  let removed = 0;
  let changed = 0;

  nextMap.forEach((nextItem, rowKey) => {
    const currentItem = currentMap.get(rowKey);
    if (!currentItem) {
      added += 1;
      return;
    }

    if (JSON.stringify(currentItem) !== JSON.stringify(nextItem)) {
      changed += 1;
    }
  });

  currentMap.forEach((_currentItem, rowKey) => {
    if (!nextMap.has(rowKey)) {
      removed += 1;
    }
  });

  return {
    added,
    removed,
    changed
  };
};

const parseNumericValue = (value) => {
  if (value == null || value === "") return 0;
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : 0;
  }

  const normalized = String(value)
    .trim()
    .replace(/,/g, "")
    .replace(/\s+/g, "");
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : 0;
};

const importeOpcional = value => {
  const raw = String(value ?? "").trim().replace(/,/g, "");
  return raw && Number.isFinite(Number(raw)) ? Number(raw) : null;
};

const normalizeServiceFlag = (value) => {
  const normalized = String(value ?? "").trim().toUpperCase();
  if (normalized === "S") return "S";
  if (normalized === "N") return "N";
  return normalized || "";
};

const normalizeLookupText = (value = "") =>
  String(value ?? "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ");

const normalizeAlcaldiaKey = (value = "") =>
  String(value ?? "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, "")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

const MASTER_SERVICE_FIELDS = [
  ["agua", "Agua potable"],
  ["alcantarillado", "Alcantarillado"],
  ["barrido", "Barrido"],
  ["recoleccion", "Recoleccion de desechos"],
  ["desechos_peligrosos", "Desechos peligrosos"]
];

const isActiveServiceFlag = (value = "") => String(value ?? "").trim().toUpperCase() === "S";

const tryNormalizeAguasKey = (value = "") => {
  try {
    return normalizeLookupKey(value);
  } catch {
    return "";
  }
};

export const normalizeMasterRecords = (rows = []) =>
  sortByClave(
    rows
      .map((item) => {
        try {
          const rawClave = String(item?.clave_catastral ?? item?.catastral ?? "").trim();
          const abonado = String(item?.abonado ?? "").trim();
          if (!rawClave && !abonado) return null;
          let clave = "";
          if (rawClave) {
            try { clave = normalizeLookupKey(rawClave); } catch {
              if (!abonado) return null;
            }
          }
          const valor = parseNumericValue(item?.valor);
          const intereses = parseNumericValue(item?.intereses);
          const inquilino = String(item?.inquilino ?? item?.nombre ?? "").trim();
          const nombre = String(item?.nombre ?? "").trim();
          const barrioColonia = String(
            item?.des_coloni ??
              item?.barrio_colonia ??
              item?.direccion ??
              item?.domicilio ??
              item?.ubicacion ??
              ""
          ).trim();
          return {
            clave_catastral: clave,
            clave_base: buildBaseKey(clave),
            inquilino,
            nombre,
            abonado,
            barrio_colonia: barrioColonia,
            agua: normalizeServiceFlag(item?.agua),
            alcantarillado: normalizeServiceFlag(item?.alcantarillado ?? item?.alca),
            barrido: normalizeServiceFlag(item?.barrido ?? item?.barr),
            recoleccion: normalizeServiceFlag(item?.recoleccion ?? item?.tren),
            desechos_peligrosos: normalizeServiceFlag(item?.desechos_peligrosos ?? item?.bomb),
            search_name: normalizeLookupText(`${inquilino} ${nombre}`),
            search_abonado: normalizeLookupText(abonado),
            search_barrio: normalizeLookupText(barrioColonia),
            search_target: normalizeLookupText(`${inquilino} ${nombre} ${abonado} ${clave} ${barrioColonia}`),
            valor,
            intereses,
            total: Number((valor + intereses).toFixed(2))
          };
        } catch {
          return null;
        }
      })
      .filter(Boolean)
  );

const detectColumnKey = (columns, candidates) => {
  const normalizedColumns = columns.map((column) => ({
    original: column,
    normalized: normalizeHeader(column)
  }));

  for (const candidate of candidates) {
    const match = normalizedColumns.find((column) => column.normalized === candidate);
    if (match) {
      return match.original;
    }
  }

  return "";
};

const parseWorkbookRows = (buffer) => {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    const error = new Error("El archivo no contiene hojas para procesar.");
    error.status = 400;
    throw error;
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const catastralKey = detectColumnKey(columns, ["catastral", "clave_catastral", "clave", "catastral"]);
  const abonadoKey = detectColumnKey(columns, ["abonado", "abonada", "cuenta", "numero_abonado"]);
  const inquilinoKey = detectColumnKey(columns, ["inquilino", "nombre", "propietario", "abonado"]);
  const nombreKey = detectColumnKey(columns, ["nombre", "propietario", "titular", "razon_social"]);
  const desColoniKey = detectColumnKey(columns, [
    "des_coloni",
    "barrio_colonia",
    "colonia",
    "barrio",
    "direccion",
    "domicilio",
    "ubicacion"
  ]);
  const aguaKey = detectColumnKey(columns, ["agua"]);
  const alcaKey = detectColumnKey(columns, ["alca", "alcantarillado"]);
  const barrKey = detectColumnKey(columns, ["barr", "barrido"]);
  const trenKey = detectColumnKey(columns, ["tren", "recoleccion"]);
  const bombKey = detectColumnKey(columns, ["bomb", "desechos_peligrosos"]);
  const valorKey = detectColumnKey(columns, ["valor", "saldo", "principal"]);
  const interesesKey = detectColumnKey(columns, ["intereses", "mora", "recargo"]);

  if (!catastralKey) {
    const error = new Error("No se encontro una columna de clave catastral en el Excel.");
    error.status = 400;
    throw error;
  }

  const rowsWithClave = rows.filter((row) => String(row[catastralKey] ?? "").trim());
  const discardedMissingClave = rows.length - rowsWithClave.length;
  const normalizedRows = rowsWithClave
    .map((row) => ({
      clave_catastral: row[catastralKey],
      abonado: abonadoKey ? row[abonadoKey] : "",
      inquilino: inquilinoKey ? row[inquilinoKey] : "",
      nombre: nombreKey ? row[nombreKey] : "",
      des_coloni: desColoniKey ? row[desColoniKey] : "",
      agua: aguaKey ? row[aguaKey] : "",
      alca: alcaKey ? row[alcaKey] : "",
      barr: barrKey ? row[barrKey] : "",
      tren: trenKey ? row[trenKey] : "",
      bomb: bombKey ? row[bombKey] : "",
      valor: valorKey ? row[valorKey] : 0,
      intereses: interesesKey ? row[interesesKey] : 0
    }));

  return {
    sheetName: firstSheetName,
    rows: normalizeMasterRecords(normalizedRows),
    stats: {
      source_rows: rows.length,
      discarded_missing_clave: discardedMissingClave
    }
  };
};

const padronRowFingerprint = (row = {}) =>
  JSON.stringify({
    clave_catastral: row.clave_catastral || "",
    clave_base: row.clave_base || "",
    inquilino: row.inquilino || "",
    nombre: row.nombre || "",
    abonado: row.abonado || "",
    barrio_colonia: row.barrio_colonia || "",
    agua: row.agua || "",
    alcantarillado: row.alcantarillado || "",
    barrido: row.barrido || "",
    recoleccion: row.recoleccion || "",
    desechos_peligrosos: row.desechos_peligrosos || "",
    valor: Number(row.valor || 0),
    intereses: Number(row.intereses || 0),
    total: Number(row.total || 0)
  });

const countVerifiedRows = (sourceRows = [], activeRows = []) => {
  const activeCounts = new Map();

  activeRows.forEach((row) => {
    const fingerprint = padronRowFingerprint(row);
    activeCounts.set(fingerprint, (activeCounts.get(fingerprint) || 0) + 1);
  });

  return sourceRows.reduce((total, row) => {
    const fingerprint = padronRowFingerprint(row);
    const count = activeCounts.get(fingerprint) || 0;
    if (!count) return total;
    activeCounts.set(fingerprint, count - 1);
    return total + 1;
  }, 0);
};

const normalizeAlcaldiaRows = (rows = []) =>
  [...rows]
    .map((item) => {
      const claveOriginal = normalizeAlcaldiaKey(item?.clave_catastral ?? item?.clave ?? "");
      if (!claveOriginal) {
        return null;
      }

      const claveAguas = tryNormalizeAguasKey(claveOriginal);
      const nombre = String(item?.nombre ?? item?.propietario ?? "").trim();
      const direccion = String(item?.direccion ?? item?.ubicacion ?? "").trim();
      const caserio = String(item?.caserio ?? item?.descripcion_caserio ?? item?.barrio_colonia ?? "").trim();
      const identificador = String(item?.identificador ?? item?.identidad ?? "").trim();
      const naturaleza = String(item?.naturaleza ?? "").trim();

      return {
        clave_catastral: claveOriginal,
        clave_aguas_formato: claveAguas,
        clave_base: claveAguas ? buildBaseKey(claveAguas) : "",
        nombre,
        identificador,
        naturaleza,
        habita_propietario: String(item?.habita_propietario ?? "").trim(),
        direccion,
        codigo_caserio: String(item?.codigo_caserio ?? "").trim(),
        caserio,
        monto: importeOpcional(item?.monto),
        intereses: importeOpcional(item?.intereses),
        avaluo_terreno: parseNumericValue(item?.avaluo_terreno),
        avaluo_edificacion: parseNumericValue(item?.avaluo_edificacion),
        ultimo_periodo_pagado: String(item?.ultimo_periodo_pagado ?? "").trim(),
        search_target: normalizeLookupText(`${claveOriginal} ${claveAguas} ${nombre} ${identificador} ${direccion} ${caserio}`)
      };
    })
    .filter(Boolean)
    .sort((a, b) => a.clave_catastral.localeCompare(b.clave_catastral, "es"));

export const parseAlcaldiaWorkbookRows = (buffer) => {
  const workbook = XLSX.read(buffer, { type: "buffer", cellDates: true });
  const firstSheetName = workbook.SheetNames[0];

  if (!firstSheetName) {
    const error = new Error("El archivo no contiene hojas para procesar.");
    error.status = 400;
    throw error;
  }

  const worksheet = workbook.Sheets[firstSheetName];
  const rows = XLSX.utils.sheet_to_json(worksheet, { defval: "" });
  const columns = rows.length ? Object.keys(rows[0]) : [];
  const claveKey = detectColumnKey(columns, ["clave_catastral", "clave", "catastral", "cocata1", "clavenueva", "canterior"]);
  const identificadorKey = detectColumnKey(columns, ["identificador", "identidad", "dni", "rtn", "bidenti"]);
  const rtnKey = detectColumnKey(columns, ["brtn"]);
  const nombreKey = detectColumnKey(columns, ["nombre", "propietario", "contribuyente", "bnombre"]);
  const nombreSimpleKey = detectColumnKey(columns, ["bnom"]);
  const apellidoKey = detectColumnKey(columns, ["bape"]);
  const naturalezaKey = detectColumnKey(columns, ["naturaleza", "bdesnatu", "bnatu"]);
  const habitaKey = detectColumnKey(columns, ["habitapropietario", "habita_propietario"]);
  const direccionKey = detectColumnKey(columns, ["direccion", "ubicacion", "domicilio", "bubic", "bdomi"]);
  const codigoCaserioKey = detectColumnKey(columns, ["codigo_caserio", "cod_caserio"]);
  const caserioKey = detectColumnKey(columns, ["descripcion_caserio", "caserio", "barrio", "colonia", "bubic"]);
  const montoKey = detectColumnKey(columns, ["capital", "principal", "monto_principal", "monto"]);
  const interesesMunicipalesKey = detectColumnKey(columns, ["intereses", "interes", "mora"]);
  const terrenoKey = detectColumnKey(columns, ["avaluo_terreno", "avaluo_terr", "impuesto", "impuesto2"]);
  const edificacionKey = detectColumnKey(columns, ["avaluo_edificacion", "avaluo_edif", "constru", "constru1", "constru2"]);
  const periodoKey = detectColumnKey(columns, ["ultimo_periodo_pagado", "periodo_pagado"]);

  if (!claveKey) {
    const error = new Error("No se encontro una columna de clave catastral en el Excel de alcaldia.");
    error.status = 400;
    throw error;
  }

  const rowsWithClave = rows.filter((row) => String(row[claveKey] ?? "").trim());
  const discardedMissingClave = rows.length - rowsWithClave.length;
  const normalizedRows = normalizeAlcaldiaRows(
    rowsWithClave.map((row) => ({
      clave_catastral: row[claveKey],
      identificador: (identificadorKey ? row[identificadorKey] : "") || (rtnKey ? row[rtnKey] : ""),
      nombre:
        (nombreKey ? row[nombreKey] : "") ||
        [nombreSimpleKey ? row[nombreSimpleKey] : "", apellidoKey ? row[apellidoKey] : ""].filter(Boolean).join(" "),
      naturaleza: naturalezaKey ? row[naturalezaKey] : "",
      habita_propietario: habitaKey ? row[habitaKey] : "",
      direccion: direccionKey ? row[direccionKey] : "",
      codigo_caserio: codigoCaserioKey ? row[codigoCaserioKey] : "",
      caserio: caserioKey ? row[caserioKey] : "",
      monto: montoKey ? row[montoKey] : null,
      intereses: interesesMunicipalesKey ? row[interesesMunicipalesKey] : null,
      avaluo_terreno: terrenoKey ? row[terrenoKey] : 0,
      avaluo_edificacion: edificacionKey ? row[edificacionKey] : 0,
      ultimo_periodo_pagado: periodoKey ? row[periodoKey] : ""
    }))
  );

  return {
    sheetName: firstSheetName,
    rows: normalizedRows,
    stats: {
      source_rows: rows.length,
      discarded_missing_clave: discardedMissingClave
    }
  };
};

let masterRecords = normalizeMasterRecords(readJsonFile(maestroPath, []));
let masterMeta = readJsonFile(maestroMetaPath, {
  file_name: fs.existsSync(maestroPath) ? path.basename(maestroPath) : "",
  sheet_name: "",
  total_records: masterRecords.length,
  updated_at: fs.existsSync(maestroPath) ? fs.statSync(maestroPath).mtime.toISOString() : null,
  last_import_summary: {
    added: 0,
    removed: 0,
    changed: 0
  }
});
let alcaldiaRecords = normalizeAlcaldiaRows(readJsonFile(alcaldiaPath, []));
let alcaldiaMeta = readJsonFile(alcaldiaMetaPath, {
  file_name: fs.existsSync(alcaldiaPath) ? path.basename(alcaldiaPath) : "",
  sheet_name: "",
  total_records: alcaldiaRecords.length,
  updated_at: fs.existsSync(alcaldiaPath) ? fs.statSync(alcaldiaPath).mtime.toISOString() : null,
  last_import_summary: {
    added: 0,
    removed: 0,
    changed: 0
  }
});

// El padron de Alcaldia sigue siendo un archivo independiente y se recarga bajo demanda.
// El archivo pesa 29 MB y leerlo detiene todo el servidor: solo se relee si cambio en disco.
let alcaldiaLeida = "";
const reloadAlcaldiaRecords = () => {
  const version = getAlcaldiaVersion();
  if (version === alcaldiaLeida) return;
  try {
    alcaldiaRecords = normalizeAlcaldiaRows(readJsonFile(alcaldiaPath, []));
    alcaldiaMeta = readJsonFile(alcaldiaMetaPath, {
      file_name: fs.existsSync(alcaldiaPath) ? path.basename(alcaldiaPath) : "",
      sheet_name: "",
      total_records: alcaldiaRecords.length,
      updated_at: fs.existsSync(alcaldiaPath) ? fs.statSync(alcaldiaPath).mtime.toISOString() : null,
      last_import_summary: {
        added: 0,
        removed: 0,
        changed: 0
      }
    });
    alcaldiaLeida = version;
  } catch (error) {
    console.error("Error recargando alcaldia records:", error);
  }
};

const buildAguasIndex = () => {
  const exact = new Map();
  const base = new Map();

  masterRecords.forEach((item) => {
    const exactRows = exact.get(item.clave_catastral) ?? [];
    exactRows.push(item);
    exact.set(item.clave_catastral, exactRows);

    if (item.clave_base) {
      const baseRows = base.get(item.clave_base) ?? [];
      baseRows.push(item);
      base.set(item.clave_base, baseRows);
    }
  });

  return { exact, base };
};

const getAguasMatchesForAlcaldia = (alcaldiaItem = {}, aguasIndex = buildAguasIndex()) => {
  const exactMatches = alcaldiaItem.clave_aguas_formato
    ? aguasIndex.exact.get(alcaldiaItem.clave_aguas_formato) ?? []
    : [];

  if (exactMatches.length) {
    return {
      match_type: "exacta",
      matches: sortByClave(exactMatches)
    };
  }

  const baseMatches = alcaldiaItem.clave_base
    ? aguasIndex.base.get(alcaldiaItem.clave_base) ?? []
    : [];

  return {
    match_type: baseMatches.length ? "base" : "sin_coincidencia",
    matches: sortByClave(baseMatches)
  };
};

const decorateAlcaldiaRecord = (item = {}, aguasIndex = buildAguasIndex()) => {
  const aguas = getAguasMatchesForAlcaldia(item, aguasIndex);
  return {
    ...item,
    exists_in_aguas: aguas.matches.length > 0,
    match_type: aguas.match_type,
    aguas_matches: aguas.matches
  };
};

const PADRON_REQUEST_TEMPLATES = [
  {
    id: "apartamentos",
    group: "Vivienda",
    label: "Apartamentos",
    description: "Apartamentos y unidades habitacionales agrupadas por barrio para control administrativo.",
    title: "Reporte general de apartamentos",
    keywords: ["apart", "apartamento", "apartamentos", "apto", "aptos"]
  },
  {
    id: "salud",
    group: "Salud",
    label: "Clínicas y hospitales",
    description: "Clinicas, hospitales, odontologia y laboratorios agrupados por barrio.",
    title: "Listado institucional de establecimientos de salud",
    keywords: [
      "clinica",
      "hospital",
      "odont",
      "dental",
      "laborat",
      "policlinica",
      "salud",
      "medic"
    ]
  },
  {
    id: "tiendas",
    group: "Comercios",
    label: "Tiendas y negocios",
    description: "Tiendas, pulperias, supermercados, ferreterias y negocios agrupados por barrio.",
    title: "Listado institucional de tiendas y negocios",
    keywords: ["tienda", "pulperia", "abarroteria", "supermercado", "minisuper", "mercadito", "ferreteria", "bodega", "negocio", "comercial", "inversiones"]
  },
  {
    id: "plazas_comerciales",
    group: "Comercios",
    label: "Plazas comerciales",
    description: "Locales y plazas comerciales agrupados por barrio para revision institucional.",
    title: "Listado institucional de plazas comerciales",
    keywords: ["plaza", "comercial", "mall", "centro comercial"]
  },
  {
    id: "farmacias",
    group: "Salud",
    label: "Farmacias",
    description: "Farmacias y establecimientos relacionados agrupados por barrio.",
    title: "Listado institucional de farmacias",
    keywords: ["farmacia", "botica", "drogueria"]
  },
  {
    id: "educacion",
    group: "Educación",
    label: "Centros educativos",
    description: "Escuelas, colegios, institutos, universidades y centros educativos.",
    title: "Listado institucional de centros educativos",
    keywords: ["escuela", "colegio", "instituto", "universidad", "kinder", "jardin"]
  },
  {
    id: "hoteles",
    group: "Comercios",
    label: "Hoteles",
    description: "Hoteles, hostales y hospedajes agrupados por barrio.",
    title: "Listado institucional de hoteles y hospedajes",
    keywords: ["hotel", "hostal", "hospedaje"]
  },
  {
    id: "restaurantes",
    group: "Comercios",
    label: "Restaurantes",
    description: "Restaurantes, cafeterias y comedores agrupados por barrio.",
    title: "Listado institucional de restaurantes y cafeterias",
    keywords: ["restaurante", "cafeteria", "comedor", "pollos", "pizzeria"]
  },
  {
    id: "talleres",
    group: "Comercios",
    label: "Talleres",
    description: "Talleres mecanicos, electricos y de servicio tecnico agrupados por barrio.",
    title: "Listado institucional de talleres y servicios tecnicos",
    keywords: ["taller", "mecanica", "mecanico", "electrico", "reparacion"]
  },
  {
    id: "gasolineras",
    group: "Comercios",
    label: "Gasolineras",
    description: "Gasolineras, estaciones de servicio y expendios de combustible.",
    title: "Listado institucional de gasolineras y estaciones de servicio",
    keywords: ["gasolinera", "estacion", "combustible", "bomba"]
  }
];

const buildRequestSearchTarget = (item = {}) =>
  normalizeLookupText([item.inquilino, item.nombre, item.barrio_colonia, item.abonado, item.clave_catastral].filter(Boolean).join(" "));

const REQUEST_FIELD_ALIASES = {
  any: "any",
  texto: "any",
  general: "any",
  nombre: "name",
  inquilino: "name",
  titular: "name",
  abonado: "abonado",
  cuenta: "abonado",
  clave: "clave",
  catastral: "clave",
  barrio: "barrio",
  colonia: "barrio",
  ubicacion: "barrio"
};

const stripWrappedQuotes = (value = "") => {
  const trimmed = String(value ?? "").trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
};

const parseRequestKeyword = (keyword = "") => {
  const raw = String(keyword ?? "").trim();
  if (!raw) {
    return null;
  }

  const isExclude = raw.startsWith("-");
  const unsignedRaw = (isExclude ? raw.slice(1) : raw).trim();
  if (!unsignedRaw) {
    return null;
  }

  const fieldMatch = unsignedRaw.match(/^([a-zA-Z_áéíóúñÁÉÍÓÚÑ]+)\s*:\s*(.+)$/);
  const rawField = fieldMatch?.[1] ? normalizeLookupText(fieldMatch[1]) : "any";
  const field = REQUEST_FIELD_ALIASES[rawField] || "any";
  const rawTerm = fieldMatch?.[2] ?? unsignedRaw;
  const term = normalizeLookupText(stripWrappedQuotes(rawTerm));

  if (term.length < 2) {
    return null;
  }

  return {
    raw,
    mode: isExclude ? "exclude" : "include",
    field,
    term
  };
};

const normalizeRequestKeywords = (keywords = []) => {
  const uniqueMap = new Map();

  (Array.isArray(keywords) ? keywords : []).forEach((keyword) => {
    const parsed = parseRequestKeyword(keyword);
    if (!parsed) {
      return;
    }

    const dedupeKey = `${parsed.mode}:${parsed.field}:${parsed.term}`;
    if (!uniqueMap.has(dedupeKey)) {
      uniqueMap.set(dedupeKey, parsed);
    }
  });

  return Array.from(uniqueMap.values());
};

const matchRequestCriterion = (item, criterion) => {
  const fields = {
    any: item.search_target || buildRequestSearchTarget(item),
    name: item.search_name || normalizeLookupText([item.inquilino, item.nombre].filter(Boolean).join(" ")),
    abonado: item.search_abonado || normalizeLookupText(item.abonado),
    clave: normalizeLookupText(item.clave_catastral),
    barrio: item.search_barrio || normalizeLookupText(item.barrio_colonia)
  };

  const target = fields[criterion.field] || fields.any;
  return target.includes(criterion.term);
};

const buildPadronRequestRows = (keywords = []) => {
  const criteria = normalizeRequestKeywords(keywords);
  const includeCriteria = criteria.filter((criterion) => criterion.mode === "include");
  const excludeCriteria = criteria.filter((criterion) => criterion.mode === "exclude");

  const rows = sortByClave(
    masterRecords
      .map((item) => {
        const matchedIncludeCriteria = includeCriteria.filter((criterion) => matchRequestCriterion(item, criterion));
        if (!matchedIncludeCriteria.length) {
          return null;
        }

        const matchedExcludeCriteria = excludeCriteria.filter((criterion) => matchRequestCriterion(item, criterion));
        if (matchedExcludeCriteria.length) {
          return null;
        }

        return {
          clave_catastral: item.clave_catastral,
          abonado: item.abonado ?? "",
          nombre: item.inquilino ?? "",
          barrio_colonia: resolveBarrioFromRecord(item, "Sin barrio"),
          tarifa: Number(item.valor ?? 0),
          intereses: Number(item.intereses ?? 0),
          total: Number(item.total ?? 0),
          matched_keywords: matchedIncludeCriteria.map((criterion) => criterion.raw),
          excluded_by: matchedExcludeCriteria.map((criterion) => criterion.raw)
        };
      })
      .filter(Boolean)
  );

  return rows;
};

const buildPadronRequestSummary = (rows = []) => {
  const totalsByBarrio = rows.reduce((accumulator, row) => {
    const barrio = row.barrio_colonia || resolveBarrioNameFromClave(row.clave_catastral, "Sin barrio");
    const current = accumulator.get(barrio) ?? {
      barrio_colonia: barrio,
      total_registros: 0,
      tarifa_total: 0,
      total_con_interes: 0,
      rows: []
    };

    current.total_registros += 1;
    current.tarifa_total += Number(row.tarifa ?? 0);
    current.total_con_interes += Number(row.total ?? 0);
    current.rows.push(row);
    accumulator.set(barrio, current);
    return accumulator;
  }, new Map());

  const barrios = Array.from(totalsByBarrio.values()).sort((left, right) =>
    left.barrio_colonia.localeCompare(right.barrio_colonia, "es")
  );

  return {
    total_registros: rows.length,
    total_barrios: barrios.length,
    tarifa_total: Number(rows.reduce((sum, row) => sum + Number(row.tarifa ?? 0), 0).toFixed(2)),
    total_con_interes: Number(rows.reduce((sum, row) => sum + Number(row.total ?? 0), 0).toFixed(2)),
    barrios
  };
};

export const getClaveLookupMeta = async () => {
  return {
    ok: true,
    meta: {
      file_name: masterMeta.file_name || "",
      source_file_name: masterMeta.source_file_name || masterMeta.file_name || "",
      sheet_name: masterMeta.sheet_name || "",
      total_records: Number(masterMeta.total_records) || masterRecords.length,
      updated_at: masterMeta.updated_at || null,
      source_file_available: fs.existsSync(maestroSourcePath),
      last_import_summary: masterMeta.last_import_summary ?? {
        added: 0,
        removed: 0,
        changed: 0
      }
    }
  };
};

export const getMasterRecordsForImport = () => {
  return masterRecords.map((record) => ({ ...record }));
};

// Acceso de solo lectura al padron en memoria. No clona: quien lo use no debe mutar los registros.
// Se expone para que la analitica territorial cruce miles de claves en un solo pase,
// en vez de llamar searchClaveCatastral una vez por clave.
export const getMasterRecords = () => masterRecords;

// Igual que getMasterRecords, para el padron de Alcaldia. `reload` relee el archivo (29 MB),
// asi que solo conviene pedirlo en verificaciones por lote, no por cada clic.
export const getAlcaldiaRecords = ({ reload = false } = {}) => {
  if (reload) reloadAlcaldiaRecords();
  return alcaldiaRecords;
};

// Version liviana del padron de Alcaldia (sin releer los 29 MB): cambia al subir otro archivo.
export const getAlcaldiaVersion = () => {
  try {
    return `${fs.statSync(alcaldiaMetaPath).mtimeMs}:${fs.statSync(alcaldiaPath).mtimeMs}`;
  } catch {
    return "sin-alcaldia";
  }
};
// El padron de Alcaldia no se versiona en git (trae nombres e identidades). R2 es la
// copia que manda: al arrancar se baja de ahi; si R2 aun no lo tiene y hay una copia
// local, se sube una vez para que el siguiente despliegue no lo pierda.
export const syncAlcaldiaWithR2 = async ({ r2 = r2PadronService } = {}) => {
  if (!r2.configured) return { source: alcaldiaRecords.length ? "local" : "none", total_records: alcaldiaRecords.length, r2: false };

  if (await r2.hasAlcaldia()) {
    const loaded = await r2.loadAlcaldia();
    const rows = normalizeAlcaldiaRows(loaded.records);
    const meta = {
      ...(loaded.meta || {}),
      total_records: rows.length,
      updated_at: loaded.meta?.updated_at || new Date().toISOString()
    };
    writeJsonFile(alcaldiaPath, rows);
    writeJsonFile(alcaldiaMetaPath, meta);
    alcaldiaRecords = rows;
    alcaldiaMeta = meta;
    return { source: "r2", total_records: rows.length, r2: true };
  }

  if (!alcaldiaRecords.length) return { source: "none", total_records: 0, r2: true };
  await r2.uploadAlcaldia(alcaldiaRecords, alcaldiaMeta);
  return { source: "local", seeded: true, total_records: alcaldiaRecords.length, r2: true };
};

export const getAlcaldiaMetaInMemory = () =>({ ...alcaldiaMeta, total_records: Number(alcaldiaMeta.total_records) || alcaldiaRecords.length });

// Cambia cuando se importa o reprocesa el padron. Sirve para invalidar indices derivados.
export const getMasterVersion = () =>
  `${masterMeta.updated_at || "sin-fecha"}:${masterRecords.length}`;

export const activateMasterRecordsInMemory = (records, { codigoLote = "" } = {}) => {
  const rows = normalizeMasterRecords(records);
  if (!rows.length) {
    const error = new Error("La importacion no produjo registros validos para el padron.");
    error.status = 400;
    throw error;
  }
  if (rows.length !== records.length) {
    const error = new Error(`El padron normalizado esta incompleto: ${rows.length} de ${records.length} registros son validos.`);
    error.status = 409;
    throw error;
  }

  const importSummary = summarizePadronChanges(masterRecords, rows);
  masterMeta = {
    ...masterMeta,
    file_name: codigoLote ? `Lote FoxPro ${codigoLote}` : masterMeta.file_name || "padron-maestro.json",
    sheet_name: codigoLote ? "maestro.dbf" : masterMeta.sheet_name,
    total_records: rows.length,
    updated_at: new Date().toISOString(),
    last_import_summary: { ...importSummary, source: "FOXPRO_MANUAL", codigo_lote: codigoLote }
  };
  masterRecords = rows;
  return { meta: masterMeta, import_summary: masterMeta.last_import_summary, records: rows };
};

export const replaceMasterRecordsFromImport = (records, options = {}) => {
  const result = activateMasterRecordsInMemory(records, options);
  writeJsonFile(maestroPath, result.records);
  writeJsonFile(maestroMetaPath, result.meta);
  return result;
};

export const verifyClavePadronIntegrity = async () => {

  if (!fs.existsSync(maestroSourcePath)) {
    return {
      ok: false,
      source_file_available: false,
      source_file_name: masterMeta.source_file_name || masterMeta.file_name || "",
      source_rows: 0,
      normalized_source_rows: 0,
      active_records: masterRecords.length,
      verified_records: 0,
      missing_records: 0,
      extra_records: masterRecords.length,
      discarded_missing_clave: 0,
      verified_percent: 0,
      checked_at: new Date().toISOString()
    };
  }

  const buffer = fs.readFileSync(maestroSourcePath);
  const parsed = parseWorkbookRows(buffer);
  const sourceRows = parsed.rows;
  const activeRows = normalizeMasterRecords(readJsonFile(maestroPath, []));
  const verifiedRecords = countVerifiedRows(sourceRows, activeRows);
  const normalizedSourceRows = sourceRows.length;

  return {
    ok: verifiedRecords === normalizedSourceRows && activeRows.length === normalizedSourceRows,
    source_file_available: true,
    source_file_name: masterMeta.source_file_name || masterMeta.file_name || "",
    sheet_name: parsed.sheetName,
    source_rows: parsed.stats?.source_rows ?? normalizedSourceRows,
    normalized_source_rows: normalizedSourceRows,
    active_records: activeRows.length,
    verified_records: verifiedRecords,
    missing_records: Math.max(0, normalizedSourceRows - verifiedRecords),
    extra_records: Math.max(0, activeRows.length - verifiedRecords),
    discarded_missing_clave: parsed.stats?.discarded_missing_clave ?? 0,
    verified_percent: normalizedSourceRows ? Number(((verifiedRecords / normalizedSourceRows) * 100).toFixed(2)) : 0,
    checked_at: new Date().toISOString()
  };
};

export const getAlcaldiaLookupMeta = async () => {
  // Recargar datos desde disco para evitar caché en múltiples procesos
  reloadAlcaldiaRecords();
  
  return {
    ok: true,
    meta: {
      file_name: alcaldiaMeta.file_name || "",
      source_file_name: alcaldiaMeta.source_file_name || alcaldiaMeta.file_name || "",
      sheet_name: alcaldiaMeta.sheet_name || "",
      total_records: Number(alcaldiaMeta.total_records) || alcaldiaRecords.length,
      updated_at: alcaldiaMeta.updated_at || null,
      source_file_available: fs.existsSync(alcaldiaSourcePath),
      last_import_summary: alcaldiaMeta.last_import_summary ?? {
        added: 0,
        removed: 0,
        changed: 0
      }
    }
  };
};

export const getPadronRequestTemplates = async () => ({
  ok: true,
  templates: PADRON_REQUEST_TEMPLATES
});

// El reporte solo cambia con el padrón o con el catálogo de barrios.
let reporteServicios = { registros: null, catalogo: null, datos: null };
export const getAguasServiceReport = async () => {
  const catalogo = versionCatalogoBarrios();
  if (reporteServicios.registros !== masterRecords || reporteServicios.catalogo !== catalogo || reporteServicios.fecha !== masterMeta.updated_at) {
    reporteServicios = { registros: masterRecords, catalogo, fecha: masterMeta.updated_at, datos: calcularReporteServicios() };
  }
  return { ...reporteServicios.datos, generated_at: new Date().toISOString() };
};

const calcularReporteServicios = () => {
  const emptyDebt = () => ({ capital: 0, intereses: 0, total: 0, deudores: 0, criticos: 0 });
  const emptyServiceTotals = () =>
    Object.fromEntries(
      MASTER_SERVICE_FIELDS.map(([field, label]) => [
        field,
        {
          field,
          label,
          active: 0,
          inactive: 0,
          unknown: 0,
          percentage: 0,
          deuda: emptyDebt()
        }
      ])
    );
  const serviceTotals = emptyServiceTotals();
  const debtTotals = emptyDebt();
  const barriosMap = new Map();
  const profiles = {
    all_core_services: 0,
    water_without_sewer: 0,
    sewer_without_water: 0,
    no_core_services: 0
  };

  masterRecords.forEach((record) => {
    const barrio = resolveBarrioFromRecord(record, "Sin barrio");
    const barrioStats = barriosMap.get(barrio) ?? {
      barrio_colonia: barrio,
      total_registros: 0,
      deuda: emptyDebt(),
      servicios: emptyServiceTotals(),
      combinaciones: new Map()
    };

    barrioStats.total_registros += 1;
    const deuda = {
      capital: Number(record.valor || 0),
      intereses: Number(record.intereses || 0),
      total: Number(record.total || 0)
    };
    debtTotals.capital += deuda.capital;
    debtTotals.intereses += deuda.intereses;
    debtTotals.total += deuda.total;
    barrioStats.deuda.capital += deuda.capital;
    barrioStats.deuda.intereses += deuda.intereses;
    barrioStats.deuda.total += deuda.total;
    if (deuda.total > 0) {
      debtTotals.deudores += 1;
      barrioStats.deuda.deudores += 1;
    }
    if (deuda.total >= 1000) {
      debtTotals.criticos += 1;
      barrioStats.deuda.criticos += 1;
    }

    MASTER_SERVICE_FIELDS.forEach(([field]) => {
      const value = String(record[field] ?? "").trim().toUpperCase();
      const status = value === "S" ? "active" : value === "N" ? "inactive" : "unknown";
      serviceTotals[field][status] += 1;
      barrioStats.servicios[field][status] += 1;
      if (status === "active") {
        serviceTotals[field].deuda.capital += deuda.capital;
        serviceTotals[field].deuda.intereses += deuda.intereses;
        serviceTotals[field].deuda.total += deuda.total;
        barrioStats.servicios[field].deuda.capital += deuda.capital;
        barrioStats.servicios[field].deuda.intereses += deuda.intereses;
        barrioStats.servicios[field].deuda.total += deuda.total;
        if (deuda.total > 0) {
          serviceTotals[field].deuda.deudores += 1;
          barrioStats.servicios[field].deuda.deudores += 1;
        }
        if (deuda.total >= 1000) {
          serviceTotals[field].deuda.criticos += 1;
          barrioStats.servicios[field].deuda.criticos += 1;
        }
      }
    });

    const hasWater = isActiveServiceFlag(record.agua);
    const hasSewer = isActiveServiceFlag(record.alcantarillado);
    const hasSweep = isActiveServiceFlag(record.barrido);
    const hasCollection = isActiveServiceFlag(record.recoleccion);

    if (hasWater && hasSewer && hasSweep && hasCollection) profiles.all_core_services += 1;
    if (hasWater && !hasSewer) profiles.water_without_sewer += 1;
    if (!hasWater && hasSewer) profiles.sewer_without_water += 1;
    if (!hasWater && !hasSewer && !hasSweep && !hasCollection) profiles.no_core_services += 1;

    // Usuarios por combinación de servicios ("10000" = solo agua, en el orden de
    // MASTER_SERVICE_FIELDS), con lo que deben. Con esto el cliente responde
    // "con agua y sin los demás" o cualquier otra mezcla, barrio por barrio.
    const combinacion = MASTER_SERVICE_FIELDS.map(([field]) => (isActiveServiceFlag(record[field]) ? "1" : "0")).join("");
    const grupo = barrioStats.combinaciones.get(combinacion) ?? { clave: combinacion, ...emptyDebt(), usuarios: 0 };
    grupo.usuarios += 1;
    grupo.capital += deuda.capital;
    grupo.intereses += deuda.intereses;
    grupo.total += deuda.total;
    if (deuda.total > 0) grupo.deudores += 1;
    if (deuda.total >= 1000) grupo.criticos += 1;
    barrioStats.combinaciones.set(combinacion, grupo);

    barriosMap.set(barrio, barrioStats);
  });

  const withPercentages = (serviceMap, total) =>
    Object.values(serviceMap)
      .map((service) => ({
        ...service,
        percentage: total ? Number(((Number(service.active || 0) / total) * 100).toFixed(1)) : 0,
        deuda: Object.fromEntries(
          Object.entries(service.deuda).map(([key, value]) => [key, ["deudores", "criticos"].includes(key) ? value : Number(value.toFixed(2))])
        )
      }))
      .sort((left, right) => right.active - left.active || left.label.localeCompare(right.label, "es"));

  const barrios = Array.from(barriosMap.values())
    .map((barrio) => ({
      ...barrio,
      deuda: Object.fromEntries(
        Object.entries(barrio.deuda).map(([key, value]) => [key, ["deudores", "criticos"].includes(key) ? value : Number(value.toFixed(2))])
      ),
      servicios: withPercentages(barrio.servicios, barrio.total_registros),
      combinaciones: [...barrio.combinaciones.values()]
        .map((grupo) => ({ ...grupo, capital: Number(grupo.capital.toFixed(2)), intereses: Number(grupo.intereses.toFixed(2)), total: Number(grupo.total.toFixed(2)) }))
        .sort((left, right) => right.usuarios - left.usuarios || left.clave.localeCompare(right.clave))
    }))
    .sort((left, right) => right.total_registros - left.total_registros || left.barrio_colonia.localeCompare(right.barrio_colonia, "es"));

  return {
    ok: true,
    generated_at: new Date().toISOString(),
    source: {
      file_name: masterMeta.file_name || "",
      sheet_name: masterMeta.sheet_name || "",
      updated_at: masterMeta.updated_at || null
    },
    summary: {
      total_records: masterRecords.length,
      total_barrios: barrios.length,
      deuda: Object.fromEntries(
        Object.entries(debtTotals).map(([key, value]) => [key, ["deudores", "criticos"].includes(key) ? value : Number(value.toFixed(2))])
      ),
      profiles,
      services: withPercentages(serviceTotals, masterRecords.length)
    },
    barrios
  };
};

// El reporte de servicios agrega por barrio y responde "cuánto y dónde". Esta
// consulta responde la otra mitad: quién tiene el servicio. Para desechos
// peligrosos, que es un servicio de comercios e industrias, es la lista de
// establecimientos; para el resto, las cuentas con más mora.
export const getServiceAccounts = async ({ field = "", barrio = "", limit = 25 } = {}) => {
  const definicion = MASTER_SERVICE_FIELDS.find(([campo]) => campo === field);
  if (!definicion) {
    const error = new Error("Servicio no reconocido.");
    error.status = 400;
    throw error;
  }

  const [campo, etiqueta] = definicion;
  const barrioBuscado = normalizeLookupText(barrio);

  const coincidencias = masterRecords.filter(
    (record) =>
      isActiveServiceFlag(record[campo]) && (!barrioBuscado || record.search_barrio.includes(barrioBuscado))
  );

  const limiteSolicitado = String(limit ?? "").trim().toLowerCase();
  const tope = limiteSolicitado === "all"
    ? coincidencias.length
    : Math.min(Math.max(Number(limit) || 25, 1), 200);

  const deudaTotal = coincidencias.reduce((suma, record) => suma + Number(record.total || 0), 0);
  const cuentas = [...coincidencias]
    .sort((izquierda, derecha) => Number(derecha.total || 0) - Number(izquierda.total || 0))
    .slice(0, tope)
    .map((record) => ({
      clave_catastral: record.clave_catastral,
      abonado: record.abonado,
      nombre: record.inquilino || record.nombre || "Sin nombre",
      barrio_colonia: record.barrio_colonia || "Sin barrio",
      deuda: Number(Number(record.total || 0).toFixed(2))
    }));

  return {
    ok: true,
    field: campo,
    label: etiqueta,
    total_cuentas: coincidencias.length,
    deuda_total: Number(deudaTotal.toFixed(2)),
    cuentas
  };
};

// Listado de abonados de uno o varios barrios, con el nombre exacto del informe de
// servicios: cada cuenta con sus cinco servicios (S/N) y lo que debe.
export const getBarrioAccounts = async ({ barrios = [] } = {}) => {
  const pedidos = [...new Set((Array.isArray(barrios) ? barrios : [barrios]).map((barrio) => String(barrio ?? "").trim()).filter(Boolean))].slice(0, 40);
  if (!pedidos.length) {
    const error = new Error("Elige al menos un barrio.");
    error.status = 400;
    throw error;
  }

  const porBarrio = new Map(pedidos.map((barrio) => [barrio, []]));
  masterRecords.forEach((record) => {
    const cuentas = porBarrio.get(resolveBarrioFromRecord(record, "Sin barrio"));
    if (!cuentas) return;
    cuentas.push({
      clave_catastral: record.clave_catastral,
      abonado: record.abonado ?? "",
      nombre: record.inquilino || record.nombre || "",
      servicios: Object.fromEntries(MASTER_SERVICE_FIELDS.map(([campo]) => [campo, isActiveServiceFlag(record[campo])])),
      tarifa: Number(record.valor ?? 0),
      intereses: Number(record.intereses ?? 0),
      total: Number(record.total ?? 0)
    });
  });

  return {
    ok: true,
    barrios: pedidos.map((barrio) => ({ barrio_colonia: barrio, rows: sortByClave(porBarrio.get(barrio)) }))
  };
};

export const uploadClavePadron = async ({ buffer, originalName = "" }, options = {}) => {
  if (!buffer || !buffer.length) {
    const error = new Error("Debes seleccionar un archivo de padron maestro.");
    error.status = 400;
    throw error;
  }

  const { sheetName, rows, stats } = parseWorkbookRows(buffer);

  if (!rows.length) {
    const error = new Error("El archivo no contiene claves catastrales validas.");
    error.status = 400;
    throw error;
  }

  const importSummary = summarizePadronChanges(masterRecords, rows);
  await persistActivePadron(rows, originalName || "PADRON_MANUAL");
  writeBinaryFile(maestroSourcePath, buffer);
  writeJsonFile(maestroPath, rows);

  masterMeta = {
    file_name: originalName || "padron-maestro.xlsx",
    source_file_name: originalName || "padron-maestro.xlsx",
    sheet_name: sheetName,
    total_records: rows.length,
    updated_at: new Date().toISOString(),
    last_import_summary: {
      ...importSummary,
      discarded_missing_clave: stats?.discarded_missing_clave ?? 0,
      source_rows: stats?.source_rows ?? rows.length
    }
  };
  writeJsonFile(maestroMetaPath, masterMeta);
  masterRecords = rows;
  try {
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "padron.updated",
      entityType: "padron",
      entityId: "maestro",
      summary: `Padron maestro actualizado con ${rows.length} claves`,
      details: {
        file_name: masterMeta.file_name,
        sheet_name: masterMeta.sheet_name,
        total_records: masterMeta.total_records,
        import_summary: masterMeta.last_import_summary
      }
    });
  } catch {
    // The padrón should still be updated even if audit logging is temporarily unavailable.
  }

  return {
    ok: true,
    meta: masterMeta,
    import_summary: masterMeta.last_import_summary
  };
};

export const uploadAlcaldiaPadron = async ({ buffer, originalName = "" }, options = {}) => {
  if (!buffer || !buffer.length) {
    const error = new Error("Debes seleccionar un archivo de padron de alcaldia.");
    error.status = 400;
    throw error;
  }

  const { sheetName, rows, stats } = parseAlcaldiaWorkbookRows(buffer);

  if (!rows.length) {
    const error = new Error("El archivo de alcaldia no contiene claves catastrales validas.");
    error.status = 400;
    throw error;
  }

  reloadAlcaldiaRecords();
  const importSummary = summarizeRowsByKey(alcaldiaRecords, rows);
  writeBinaryFile(alcaldiaSourcePath, buffer);
  writeJsonFile(alcaldiaPath, rows);

  alcaldiaMeta = {
    file_name: originalName || "padron-alcaldia.xlsx",
    source_file_name: originalName || "padron-alcaldia.xlsx",
    sheet_name: sheetName,
    total_records: rows.length,
    updated_at: new Date().toISOString(),
    last_import_summary: {
      ...importSummary,
      discarded_missing_clave: stats?.discarded_missing_clave ?? 0,
      source_rows: stats?.source_rows ?? rows.length
    }
  };
  writeJsonFile(alcaldiaMetaPath, alcaldiaMeta);
  alcaldiaRecords = rows;

  try {
    await createAuditLog({
      actorUserId: options.actorUserId ?? null,
      action: "padron_alcaldia.updated",
      entityType: "padron",
      entityId: "alcaldia",
      summary: `Padron de alcaldia actualizado con ${rows.length} claves`,
      details: {
        file_name: alcaldiaMeta.file_name,
        sheet_name: alcaldiaMeta.sheet_name,
        total_records: alcaldiaMeta.total_records,
        import_summary: alcaldiaMeta.last_import_summary
      }
    });
  } catch {
    // The padrón should still be updated even if audit logging is temporarily unavailable.
  }

  // Sin la copia en R2 el padron se pierde en el siguiente despliegue: se avisa.
  let r2Warning;
  if (r2PadronService.configured) {
    try {
      await r2PadronService.uploadAlcaldia(rows, alcaldiaMeta);
    } catch (error) {
      console.error("No se pudo guardar el padron de Alcaldia en R2:", error.message);
      r2Warning = "El padrón quedó cargado, pero no se pudo respaldar en R2; se perderá en el próximo despliegue. Vuelve a subirlo.";
    }
  }

  return {
    ok: true,
    meta: alcaldiaMeta,
    import_summary: alcaldiaMeta.last_import_summary,
    ...(r2Warning ? { r2_warning: r2Warning } : {})
  };
};

export const searchAlcaldiaClaveCatastral = async (value, options = {}) => {
  reloadAlcaldiaRecords();
  
  const field = ["clave", "texto"].includes(options.field) ? options.field : "clave";
  const rawQuery = String(value ?? "").trim();
  const alcaldiaQuery = normalizeAlcaldiaKey(rawQuery);
  const aguasQuery = tryNormalizeAguasKey(rawQuery);
  const queryBase = aguasQuery ? buildBaseKey(aguasQuery) : "";
  const textQuery = normalizeLookupText(rawQuery);

  if (field === "texto" && textQuery.length < 3) {
    const error = new Error("Ingresa al menos 3 caracteres para buscar por nombre o barrio en alcaldia.");
    error.status = 400;
    throw error;
  }

  if (field === "clave" && !alcaldiaQuery && !aguasQuery) {
    const error = new Error("Ingresa una clave catastral para buscar en el padron de alcaldia.");
    error.status = 400;
    throw error;
  }

  const aguasIndex = buildAguasIndex();
  const matches = alcaldiaRecords
    .filter((item) => {
      if (field === "texto") {
        return item.search_target?.includes(textQuery);
      }

      if (alcaldiaQuery && item.clave_catastral === alcaldiaQuery) return true;
      if (aguasQuery && item.clave_aguas_formato === aguasQuery) return true;
      if (queryBase && item.clave_base === queryBase) return true;
      return false;
    })
    .map((item) => decorateAlcaldiaRecord(item, aguasIndex));

  return {
    ok: true,
    query: value,
    normalized_query: field === "texto" ? textQuery : alcaldiaQuery || aguasQuery,
    field,
    total_matches: matches.length,
    exists: matches.length > 0,
    matches
  };
};

export const compareAlcaldiaWithAguas = async () => {
  reloadAlcaldiaRecords();
  
  const aguasIndex = buildAguasIndex();
  // barrio_comparacion: el barrio con el que se agrupa la brecha. Viaja en cada
  // fila para que la lista de claves por barrio cuadre con barrio_stats.
  const comparedRows = alcaldiaRecords.map((item) => {
    const row = decorateAlcaldiaRecord(item, aguasIndex);
    row.barrio_comparacion = row.caserio || row.direccion || resolveBarrioNameFromClave(row.clave_catastral || row.clave_alcaldia, "Sin barrio");
    return row;
  });
  const exactMatches = comparedRows.filter((item) => item.match_type === "exacta");
  const baseMatches = comparedRows.filter((item) => item.match_type === "base");
  const candidates = comparedRows.filter((item) => item.match_type === "sin_coincidencia");
  const serviceFields = [
    ["agua", "Agua potable"],
    ["alcantarillado", "Alcantarillado"],
    ["barrido", "Barrido"],
    ["recoleccion", "Recoleccion de desechos"],
    ["desechos_peligrosos", "Desechos peligrosos"]
  ];
  const barrioStatsMap = comparedRows.reduce((accumulator, item) => {
    const barrio = item.barrio_comparacion;
    const current = accumulator.get(barrio) ?? {
      barrio_colonia: barrio,
      alcaldia_total: 0,
      aguas_registradas: 0,
      coincidencia_exacta: 0,
      coincidencia_base: 0,
      candidatas_clandestinas: 0,
      claves_aguas: new Set(),
      servicios: Object.fromEntries(serviceFields.map(([field]) => [field, 0])),
      servicios_sin_duplicar: new Set()
    };

    current.alcaldia_total += 1;
    if (item.match_type === "exacta") current.coincidencia_exacta += 1;
    if (item.match_type === "base") current.coincidencia_base += 1;
    if (item.match_type === "sin_coincidencia") current.candidatas_clandestinas += 1;
    (item.aguas_matches || []).forEach((match) => {
      const matchKey = match.clave_catastral || match.clave_aguas_formato || match.abonado || "";
      if (match.clave_catastral) current.claves_aguas.add(match.clave_catastral);
      if (matchKey && !current.servicios_sin_duplicar.has(matchKey)) {
        current.servicios_sin_duplicar.add(matchKey);
        serviceFields.forEach(([field]) => {
          if (match[field] === "S") current.servicios[field] += 1;
        });
      }
    });
    current.aguas_registradas = current.claves_aguas.size;

    accumulator.set(barrio, current);
    return accumulator;
  }, new Map());
  const barrioStats = Array.from(barrioStatsMap.values())
    .map(({ claves_aguas, servicios_sin_duplicar, ...item }) => {
      const servicioDominante = serviceFields
        .map(([field, label]) => ({ field, label, total: Number(item.servicios?.[field] || 0) }))
        .sort((left, right) => right.total - left.total || left.label.localeCompare(right.label, "es"))[0];

      return {
        ...item,
        brecha_registros: Math.max(0, item.alcaldia_total - item.aguas_registradas),
        cobertura_aguas_pct: item.alcaldia_total
          ? Number(((item.aguas_registradas / item.alcaldia_total) * 100).toFixed(1))
          : 0,
        servicio_dominante: servicioDominante?.total ? servicioDominante.label : "Sin servicio dominante",
        servicio_dominante_campo: servicioDominante?.total ? servicioDominante.field : "",
        servicio_dominante_total: servicioDominante?.total || 0
      };
    })
    .sort((left, right) =>
      right.candidatas_clandestinas - left.candidatas_clandestinas ||
      right.brecha_registros - left.brecha_registros ||
      right.alcaldia_total - left.alcaldia_total ||
      left.barrio_colonia.localeCompare(right.barrio_colonia, "es")
    );

  return {
    ok: true,
    summary: {
      alcaldia_records: alcaldiaRecords.length,
      aguas_records: masterRecords.length,
      exact_matches: exactMatches.length,
      base_matches: baseMatches.length,
      candidate_clandestine: candidates.length,
      compared_at: new Date().toISOString()
    },
    barrio_stats: barrioStats,
    candidates,
    matched_by_base: baseMatches,
    matched_exact: exactMatches
  };
};

// Lo que usa la pestaña "Alcaldía vs Aguas": totales, barrios y las claves sin coincidencia
// con los campos que se muestran. El cruce completo son 42 MB y se arma en unos segundos;
// este se guarda hasta que cambie uno de los dos padrones.
const CAMPOS_CRUCE = ["clave_catastral", "clave_aguas_formato", "nombre", "identificador", "direccion", "caserio", "barrio_comparacion", "ultimo_periodo_pagado"];
let cruceResumido = { version: "", datos: null };
export const resumenCruceAlcaldia = async () => {
  const version = `${getMasterVersion()}|${getAlcaldiaVersion()}`;
  if (cruceResumido.version !== version) {
    const { ok, summary, barrio_stats, candidates } = await compareAlcaldiaWithAguas();
    cruceResumido = {
      version,
      datos: { ok, summary, barrio_stats, candidates: candidates.map((fila) => Object.fromEntries(CAMPOS_CRUCE.map((campo) => [campo, fila[campo]]))) }
    };
  }
  return cruceResumido.datos;
};

export const reprocessClavePadron = async (options = {}) => {
  if (!fs.existsSync(maestroSourcePath)) {
    const error = new Error("No hay un Excel fuente guardado para reprocesar el padron.");
    error.status = 404;
    throw error;
  }

  const buffer = fs.readFileSync(maestroSourcePath);
  return uploadClavePadron(
    {
      buffer,
      originalName: masterMeta.source_file_name || masterMeta.file_name || "padron-maestro.xlsx"
    },
    options
  );
};

// Índice compacto por versión del padrón. Se reemplaza al activar otro lote.
const indicesBusqueda = new WeakMap();
export function sugerenciasPadron(texto, incluirBarrios = false, registros = masterRecords) {
  const q = normalizeLookupText(texto).slice(0, 90);
  if (q.length < 3) return { cuentas: [], barrios: [] };
  if (!indicesBusqueda.has(registros)) {
    const barrios = new Map();
    const filas = registros.map(r => {
      const barrio = String(r.barrio_colonia || "").trim();
      if (barrio) barrios.set(barrio, normalizeLookupText(barrio));
      const cuenta = { abonado: String(r.abonado ?? "").trim(), nombre: r.nombre || r.inquilino || "",
        clave: String(r.clave_catastral || ""), barrio };
      return { cuenta, clave: cuenta.clave.replace(/\D/g, ""), nombre: normalizeLookupText(cuenta.nombre),
        busqueda: r.search_name || normalizeLookupText(cuenta.nombre) };
    });
    indicesBusqueda.set(registros, { filas, barrios });
  }
  const indice = indicesBusqueda.get(registros);
  const digitos = /^[\d -]+$/.test(q) ? q.replace(/\D/g, "") : "";
  const palabras = q.split(" ");
  const exactas = [], prefijos = [], parciales = [];
  for (const { cuenta, clave, nombre, busqueda } of indice.filas) {
    if (digitos.length >= 3) {
      if (cuenta.abonado === q || clave === digitos) exactas.push(cuenta);
      else if (prefijos.length < 6 && (cuenta.abonado.startsWith(q) || clave.startsWith(digitos))) prefijos.push(cuenta);
    } else if (nombre === q) exactas.push(cuenta);
    else if (prefijos.length < 6 && nombre.startsWith(q)) prefijos.push(cuenta);
    else if (parciales.length < 6 && palabras.every(p => busqueda.includes(p))) parciales.push(cuenta);
    if (exactas.length >= 6) break;
  }
  const barrios = incluirBarrios ? [...indice.barrios].filter(([, nombre]) => nombre.includes(q))
    .sort((a,b) => Number(b[1] === q) - Number(a[1] === q)).slice(0, 4).map(([barrio]) => barrio) : [];
  return { cuentas: [...exactas, ...prefijos, ...parciales].slice(0, 6), barrios };
}

export const searchClaveCatastral = async (value, options = {}) => {
  const field = ["clave", "nombre", "abonado"].includes(options.field) ? options.field : "clave";
  let normalized = String(value ?? "").trim();
  let mode = "contains";

  if (field === "clave") {
    normalized = normalizeLookupKey(value);
    const parts = normalized.split("-");
    mode = parts.length === 4 ? "exact" : "base";
  } else if (field === "nombre") {
    normalized = normalizeLookupText(value);
    if (normalized.length < 3) {
      const error = new Error("El nombre debe tener al menos 3 caracteres.");
      error.status = 400;
      throw error;
    }
  } else if (field === "abonado") {
    normalized = String(value ?? "").replace(/\D/g, "").trim();
    if (normalized.length < 3) {
      const error = new Error("El numero de abonado debe tener al menos 3 digitos.");
      error.status = 400;
      throw error;
    }
  }

  const matches = sortByClave(
    masterRecords.filter((item) => {
      if (field === "clave") {
        return mode === "exact" ? item.clave_catastral === normalized : item.clave_base === normalized;
      }

      if (field === "nombre") {
        return item.search_name?.includes(normalized);
      }

      return String(item.abonado ?? "").replace(/\D/g, "") === normalized;
    })
  );

  return {
    ok: true,
    query: value,
    normalized_query: normalized,
    field,
    mode,
    exists: matches.length > 0,
    total_matches: matches.length,
    matches
  };
};

export const generatePadronRequestReport = async (payload = {}) => {
  const presetId = String(payload.preset_id ?? "").trim();
  const template = PADRON_REQUEST_TEMPLATES.find((item) => item.id === presetId) ?? null;
  const providedKeywords = Array.isArray(payload.keywords) ? payload.keywords : [];
  const customKeywords = normalizeRequestKeywords(providedKeywords);
  const templateKeywords = template?.keywords ?? [];
  const keywords = customKeywords.length ? customKeywords.map((item) => item.raw) : templateKeywords;
  const parsedCriteria = normalizeRequestKeywords(keywords);

  if (!parsedCriteria.some((criterion) => criterion.mode === "include")) {
    const error = new Error("Debes indicar al menos una palabra clave para generar la peticion.");
    error.status = 400;
    throw error;
  }

  const rows = buildPadronRequestRows(keywords);
  const summary = buildPadronRequestSummary(rows);

  return {
    ok: true,
    request: {
      preset_id: template?.id || "custom",
      title: String(payload.title ?? template?.title ?? "Peticion de padron").trim() || "Peticion de padron",
      description:
        String(payload.description ?? template?.description ?? "").trim() ||
        "Consulta administrativa filtrada desde el padron maestro.",
      keywords,
      criteria: {
        include: parsedCriteria.filter((criterion) => criterion.mode === "include").map((criterion) => criterion.raw),
        exclude: parsedCriteria.filter((criterion) => criterion.mode === "exclude").map((criterion) => criterion.raw)
      }
    },
    summary,
    rows
  };
};

// Columnas con los nombres del maestro.dbf: el Excel se puede volver a subir como alternativa manual.
const PADRON_EXCEL_COLUMNS = [
  ["catastral", "clave_catastral", 16], ["abonado", "abonado", 11], ["inquilino", "inquilino", 34],
  ["des_coloni", "barrio_colonia", 28], ["agua", "agua", 7], ["alca", "alcantarillado", 7], ["barr", "barrido", 7],
  ["tren", "recoleccion", 7], ["bomb", "desechos_peligrosos", 7], ["valor", "valor", 11], ["intereses", "intereses", 11], ["total", "total", 11]
];
const NUMERIC_EXCEL_FIELDS = new Set(["valor", "intereses", "total"]);

export const buildPadronWorkbook = (records = [], { sheetName = "maestro" } = {}) => {
  const rows = records.map((item) => Object.fromEntries(PADRON_EXCEL_COLUMNS.map(([header, field]) => [
    header,
    NUMERIC_EXCEL_FIELDS.has(field)
      ? Number(item[field] ?? 0)
      : sanitizeExcelText(item[field])
  ])));
  const worksheet = XLSX.utils.json_to_sheet(rows, { header: PADRON_EXCEL_COLUMNS.map(([header]) => header) });
  worksheet["!cols"] = PADRON_EXCEL_COLUMNS.map(([, , width]) => ({ wch: width }));
  if (rows.length) worksheet["!autofilter"] = { ref: worksheet["!ref"] };
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, normalizeWorksheetName(sheetName));
  return XLSX.write(workbook, { type: "buffer", bookType: "xlsx", bookSST: true });
};

export const padronExcelFileName = (label = "maestro") =>
  `padron-${String(label).replace(/[^A-Za-z0-9_-]+/g, "-").replace(/^-+|-+$/g, "") || "maestro"}.xlsx`;

export const exportClavePadronWorkbook = async () => {
  const sourceFileName = sanitizeExcelText(masterMeta.source_file_name || "");
  const sourceExtension = path.extname(sourceFileName).toLowerCase();
  // El Excel guardado solo se entrega si es el padron activo; si despues se activo un lote
  // FoxPro, ese archivo quedo viejo y el Excel se arma con los registros activos.
  const activeIsSourceExcel = Boolean(sourceFileName) && masterMeta.file_name === masterMeta.source_file_name;

  if (activeIsSourceExcel && fs.existsSync(maestroSourcePath) && excelMimeTypeByExtension[sourceExtension]) {
    return {
      fileName: sourceFileName,
      contentType: excelMimeTypeByExtension[sourceExtension],
      buffer: fs.readFileSync(maestroSourcePath)
    };
  }

  const codigoLote = masterMeta.last_import_summary?.codigo_lote || "";
  return {
    fileName: padronExcelFileName(codigoLote || `maestro-${new Date().toISOString().slice(0, 10)}`),
    contentType: excelMimeTypeByExtension[".xlsx"],
    buffer: buildPadronWorkbook(masterRecords)
  };
};
