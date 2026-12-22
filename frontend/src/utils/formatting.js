import { FILES_URL } from "../config/api.js";
import { formatCurrency } from "./currency.js";

export { formatCurrency };

export const formatLookupAmount = (value) => {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) return "--";
  return formatCurrency(numeric);
};

export const getLookupTotalMeta = (value) => {
  const numeric = Number(value ?? 0);
  if (!Number.isFinite(numeric)) {
    return {
      text: "--",
      helper: "Sin referencia",
      tone: "",
      icon: "activity"
    };
  }

  if (numeric === 0) {
    return {
      text: "Sin saldo",
      helper: "Cuenta al dia",
      tone: "is-zero",
      icon: "success"
    };
  }

  if (numeric < 0) {
    return {
      text: formatCurrency(Math.abs(numeric)),
      helper: "Pago adelantado",
      tone: "is-credit",
      icon: "refresh"
    };
  }

  return {
    text: formatCurrency(numeric),
    helper: "Saldo pendiente",
    tone: "is-debt",
    icon: "activity"
  };
};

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
