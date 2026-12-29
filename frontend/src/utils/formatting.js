import { FILES_URL } from "../config/api.js";
import { formatCurrency } from "./currency.js";

export { formatCurrency };

export const buildPhotoUrl = (photoPath = "", version = "") => {
  if (!photoPath) return "";

  const separator = photoPath.includes("?") ? "&" : "?";
  const versionSuffix = version ? `${separator}v=${encodeURIComponent(version)}` : "";

  if (/^https?:\/\//i.test(photoPath)) {
    return `${photoPath}${versionSuffix}`;
  }

  return `${FILES_URL}${photoPath}${versionSuffix}`;
};

export const roleLabel = (role) =>
  (
    {
      admin: "Administrador",
      comercializacion: "Comercialización",
      reclamos: "Reclamos",
      gerente: "Gerente General",
      transport: "Transporte",
      validadora_campo: "Validación campo",
      operator: "Operador"
    }[role] ?? "Operador"
  );

// Los nombres de los movimientos viven en actionLabels.js (sin dependencias, con pruebas).
export { actionLabel } from "./actionLabels.js";
