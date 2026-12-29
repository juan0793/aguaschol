export const formatClaveInput = (value = "", prefixMode = "auto") => {
  const raw = String(value ?? "");
  if (raw.includes("-")) {
    return raw
      .replace(/[^\d-]/g, "")
      .replace(/-+/g, "-")
      .replace(/^-/, "")
      .split("-")
      .slice(0, 4)
      .map((part) => part.slice(0, 3))
      .join("-");
  }
  const digits = raw.replace(/\D/g, "").slice(0, 9);
  const useThreeDigitPrefix =
    prefixMode === "three" ||
    (prefixMode !== "two" && [7, 9].includes(digits.length));
  const chunkSizes = useThreeDigitPrefix ? [3, 2, 2, 2] : [2, 2, 2, 2];
  const groups = [];
  let cursor = 0;

  for (const size of chunkSizes) {
    if (cursor >= digits.length) break;
    groups.push(digits.slice(cursor, cursor + size));
    cursor += size;
  }

  return groups.join("-");
};

export const isLookupKeyComplete = (value = "") => {
  const parts = value.split("-").filter(Boolean);
  return [3, 4].includes(parts.length) && parts.every((part) => /^\d{2,3}$/.test(part));
};

export const extractPadronLookupReferences = (value = "") => {
  const source = String(value ?? "");
  const references = [];
  const seen = new Set();
  const addReference = (field, rawValue, index) => {
    const normalizedValue =
      field === "abonado" ? String(rawValue ?? "").replace(/\D/g, "") : String(rawValue ?? "").trim();
    const key = `${field}:${normalizedValue}`;

    if (!normalizedValue || seen.has(key)) return;
    seen.add(key);
    references.push({
      field,
      value: normalizedValue,
      key,
      label: field === "abonado" ? `Abonado ${normalizedValue}` : normalizedValue,
      index
    });
  };

  for (const match of source.matchAll(/\b\d{2,3}(?:-\d{2,3}){2}(?:-\d{2,3})?\b/g)) {
    addReference("clave", match[0], match.index ?? 0);
  }

  const normalizedSource = source.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const abonadoPattern =
    /\b(?:abonado|codigo\s+(?:de\s+)?abonado|cod\.?\s*(?:de\s+)?abonado|numero\s+(?:de\s+)?abonado|num\.?\s*(?:de\s+)?abonado|no\.?\s*(?:de\s+)?abonado|cuenta)\s*[:#-]?\s*(\d{3,18})\b/gi;

  for (const match of normalizedSource.matchAll(abonadoPattern)) {
    addReference("abonado", match[1], match.index ?? 0);
  }

  const bareAbonado = normalizedSource.trim().match(/^#?\s*(\d{3,18})$/);
  if (!references.length && bareAbonado) {
    addReference("abonado", bareAbonado[1], 0);
  }

  return references.sort((left, right) => left.index - right.index);
};

