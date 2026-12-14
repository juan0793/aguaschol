const saveStateLabel = {
  saving: "Guardando...",
  dirty: "Cambios sin guardar",
  local: "Borrador local pendiente de subir",
  error: "Error al guardar"
};

export function CroquisSyncStatus({ saveState }) {
  if (!saveStateLabel[saveState]) return null;
  return <span className={`planos-save-state is-${saveState}`}>{saveStateLabel[saveState]}</span>;
}
