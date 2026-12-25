import { withBarrioFromPrefix } from "../../utils/barrioCodes";

// La consulta ya no llena el formulario legado de App: pide a Clandestinos
// (vista "records") que abra su propia ficha, nueva o existente, con los
// datos precargados. Nada se guarda hasta que el usuario pulse "Guardar ficha".
export function createLookupRecordBridge({
  apiFetch,
  clearSession,
  navigateWithFocus,
  safeBarrioCodes,
  showAlert
}) {
  const startNewRecordFromLookup = (patch = {}, alertMessage = "Ficha nueva preparada desde la consulta.") => {
    const values = withBarrioFromPrefix(patch, safeBarrioCodes);
    navigateWithFocus("records", {
      action: "new",
      clave_catastral: values.clave_catastral || "",
      patch: values
    });
    showAlert(alertMessage);
  };

  const padronFlagToRecordValue = (value = "") => {
    const normalized = String(value ?? "").trim().toUpperCase();
    if (normalized === "S") return "Si";
    if (normalized === "N") return "No";
    return "";
  };

  const buildRecordPatchFromAguasMatch = (match = {}) =>
    withBarrioFromPrefix(
      {
        clave_catastral: match.clave_catastral || "",
        abonado: match.abonado || "",
        nombre_catastral: match.nombre || "",
        inquilino: match.inquilino || "",
        barrio_colonia: match.barrio_colonia || "",
        conexion_agua: padronFlagToRecordValue(match.agua),
        conexion_alcantarillado: padronFlagToRecordValue(match.alcantarillado),
        recoleccion_desechos: padronFlagToRecordValue(match.recoleccion),
        estado_padron: "varios_padrones"
      },
      safeBarrioCodes
    );

  const openLookupMatchInRecord = async (match) => {
    try {
      const response = await apiFetch(`/inmuebles/clave/${encodeURIComponent(match.clave_catastral)}`);

      if (!response.ok) {
        if (response.status === 401) {
          clearSession();
          showAlert("La sesion vencio. Ingresa nuevamente.");
          return;
        }

        if (response.status === 404) {
          startNewRecordFromLookup(
            {
              ...buildRecordPatchFromAguasMatch(match),
              comentarios: "Datos copiados desde padron Aguas"
            },
            `No habia ficha para ${match.clave_catastral}: se preparo una ficha nueva con los datos del padron.`
          );
          return;
        }

        const data = await response.json().catch(() => ({}));
        throw new Error(data.message || "No fue posible abrir la ficha para esta clave.");
      }

      const record = await response.json();
      navigateWithFocus("records", {
        record,
        fichaId: record.id,
        clave_catastral: record.clave_catastral || match.clave_catastral,
        patch: {
          ...buildRecordPatchFromAguasMatch(match),
          comentarios: record.comentarios || "Datos actualizados desde padron Aguas"
        }
      });
      showAlert(`Ficha cargada con datos actualizados del padron para ${record.clave_catastral || match.clave_catastral}. Guarda la ficha para conservarlos.`);
    } catch (error) {
      showAlert(error.message || "No fue posible abrir la ficha para esa clave.");
    }
  };

  const handlePrintLookupMatchReport = async (match) => {
    try {
      const [{ salida }, { hojaConsultaClave }] = await Promise.all([import("../impresion/salida"), import("./consultaHoja")]);
      await salida(hojaConsultaClave(match || {}));
    } catch (error) {
      showAlert(error.message || "No se pudo preparar el documento.");
    }
  };

  return {
    startNewRecordFromLookup,
    buildRecordPatchFromAguasMatch,
    openLookupMatchInRecord,
    handlePrintLookupMatchReport
  };
}
