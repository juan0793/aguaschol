const ETAPAS = ["draft", "pending", "visit", "confirmed", "regularization", "regularized", "discarded"];
const CONEXIONES_LENTAS = new Set(["slow-2g", "2g"]);

export const permitirPrecargaFichas = (connection) =>
  !connection?.saveData && !CONEXIONES_LENTAS.has(connection?.effectiveType);

export const precargarEtapasFichas = ({ counts, state, query, barrio, page, hasCached, request, connection }) => {
  if (!permitirPrecargaFichas(connection)) return 0;

  const pendientes = ["", ...ETAPAS].filter((etapa) => etapa !== state && (etapa === "" || Number(counts?.[etapa] || 0) > 0));
  let solicitadas = 0;
  for (const etapa of pendientes) {
    const params = { query, state: etapa, barrio, page: 1 };
    if (hasCached(params)) continue;
    solicitadas += 1;
    request(params).catch(() => {});
  }
  return solicitadas;
};
