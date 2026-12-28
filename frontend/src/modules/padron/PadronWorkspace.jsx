import BatchPicker from "../../components/BatchPicker";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Icon } from "../../components/Icon";
import ListaTerceraEdad from "./ListaTerceraEdad";
import { PADRON_SYNC_STEPS } from "../../constants/workspace";
import { formatDateTime } from "../../utils/datesAndBusiness";

const numero = (valor) => Number(valor || 0).toLocaleString("es-HN");
const MAX_CANDIDATAS = 20;

// Lo que hay activo y qué cambió contra el padrón anterior.
function DatosPadron({ fuente, meta, cambios, consultando }) {
  const filas = [
    [fuente, meta?.file_name || "Sin registro"],
    ["Claves activas", numero(meta?.total_records)],
    ["Actualizado", consultando ? "Consultando..." : formatDateTime(meta?.updated_at)]
  ];
  const deltas = [["Nuevas", cambios?.added], ["Removidas", cambios?.removed], ["Cambiadas", cambios?.changed]];
  return (
    <div className="padron-datos">
      <dl>{filas.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>)}</dl>
      {meta?.total_records ? (
        <section>
          <h3>Cambios contra el padrón anterior</h3>
          <dl>{deltas.map(([rotulo, valor]) => <div key={rotulo}><dt>{rotulo}</dt><dd>{numero(valor)}</dd></div>)}</dl>
        </section>
      ) : null}
    </div>
  );
}

export default function PadronWorkspace({ model, apiFetch }) {
  const {
    activatingPadronBatch,
    alcaldiaComparison,
    alcaldiaFile,
    alcaldiaImportSummary,
    alcaldiaMeta,
    alcaldiaSyncState,
    confirmActivatePadronBatch,
    confirmingPadronBatch,
    downloadingPadron,
    downloadingPadronBatch,
    handleActivatePadronBatch,
    handleAlcaldiaFileChange,
    handleDownloadPadron,
    handleDownloadPadronBatch,
    handlePadronFileChange,
    handleReprocessPadron,
    handleUploadAlcaldia,
    handleUploadPadron,
    handleVerifyPadronBatch,
    loadAlcaldiaComparison,
    loadAlcaldiaMeta,
    loadPadronMeta,
    loadingAlcaldiaComparison,
    loadingAlcaldiaMeta,
    loadingPadronBatches,
    loadingPadronMeta,
    padronBatches,
    padronFile,
    padronImportSummary,
    padronMeta,
    padronSyncState,
    reprocessingPadron,
    selectedPadronBatch,
    selectedPadronBatchCode,
    setAlcaldiaFile,
    setConfirmingPadronBatch,
    setPadronFile,
    setSelectedPadronBatchCode,
    uploadingAlcaldia,
    uploadingPadron,
    verifyingPadronBatch
  } = model;
  const candidatas = alcaldiaComparison?.candidates || [];

  return (
    <main className="lookup-layout">
      <section className="lookup-shell no-print">
        {padronSyncState.status === "running" ? (
          <div className="padron-system-overlay" role="status" aria-live="polite">
            <div>
              <span className="padron-system-spinner"><Icon name="refresh" /></span>
              <h2>Actualizando padrón maestro</h2>
              <strong>{padronSyncState.progress}%</strong>
              <div className="padron-system-progress"><span style={{ width: `${padronSyncState.progress}%` }} /></div>
              <p>{padronSyncState.message}</p>
            </div>
          </div>
        ) : null}
        {alcaldiaSyncState.status === "running" ? (
          <div className="padron-system-overlay" role="status" aria-live="polite">
            <div>
              <span className="padron-system-spinner"><Icon name="refresh" /></span>
              <h2>Actualizando padrón de la Alcaldía</h2>
              <strong>{alcaldiaSyncState.progress}%</strong>
              <div className="padron-system-progress"><span style={{ width: `${alcaldiaSyncState.progress}%` }} /></div>
              <p>{alcaldiaSyncState.message}</p>
            </div>
          </div>
        ) : null}

        <Dialog open={Boolean(confirmingPadronBatch)} onOpenChange={(open) => !open && setConfirmingPadronBatch(null)}>
          <DialogContent className="padron-confirm-dialog sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>Activar lote {confirmingPadronBatch?.codigo_lote}</DialogTitle>
              <DialogDescription>
                Pasará a ser el padrón maestro del sistema.
              </DialogDescription>
            </DialogHeader>
            <div className="padron-confirm-body">
              <div className="padron-confirm-summary">
                <span><b>{Number(confirmingPadronBatch?.total_registros || 0).toLocaleString("es-HN")}</b> registros</span>
                <span><b>{Number(confirmingPadronBatch?.registros_error || 0).toLocaleString("es-HN")}</b> errores excluidos</span>
              </div>
              <div className="padron-confirm-effects">
                <strong>Al continuar:</strong>
                <ul>
                  <li>Este lote reemplaza el padrón activo.</li>
                  <li>Se borran las búsquedas, deudas, reportes y comparaciones anteriores.</li>
                  <li>El Excel guardado se conserva.</li>
                </ul>
              </div>
            </div>
            <DialogFooter>
              <button type="button" className="button-secondary" onClick={() => setConfirmingPadronBatch(null)}>
                Cancelar
              </button>
              <button type="button" onClick={confirmActivatePadronBatch}>
                <Icon name="refresh" /> Activar lote
              </button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <form className="lookup-card padron-master-console" onSubmit={handleUploadPadron}>
          <header className="padron-cabeza">
            <h2><Icon name="refresh" className="title-icon" />Padrón de Aguas</h2>
            <div>
              <button
                type="button"
                className="button-secondary"
                onClick={() => {
                  setPadronFile(null);
                  loadPadronMeta();
                }}
                disabled={loadingPadronMeta}
              >
                <Icon name="refresh" />{loadingPadronMeta ? "Consultando..." : "Ver estado actual"}
              </button>
              <button type="button" className="button-secondary" onClick={handleDownloadPadron} disabled={downloadingPadron || !padronMeta?.total_records} title="Excel con el padrón que consulta el sistema ahora">
                <Icon name="download" />{downloadingPadron ? "Preparando Excel..." : "Descargar padrón activo"}
              </button>
            </div>
          </header>

          <DatosPadron fuente="Fuente activa" meta={padronMeta} cambios={padronImportSummary} consultando={loadingPadronMeta} />

          <div className="padron-fuentes">
            <section>
              <BatchPicker batches={padronBatches} selectedCode={selectedPadronBatchCode} loading={loadingPadronBatches} title="Lotes de FoxPro" onSelect={(batch) => setSelectedPadronBatchCode(batch.codigo_lote)} />
              <div className="padron-acciones">
                <button type="button" className="padron-activate-button" onClick={handleActivatePadronBatch} disabled={!selectedPadronBatch || loadingPadronBatches || activatingPadronBatch || !["LISTO", "PARCIALMENTE_APLICADO", "APLICADO"].includes(selectedPadronBatch?.estado)}>
                  <Icon name="refresh" />{activatingPadronBatch ? "Activando lote..." : "Activar lote"}
                </button>
                <button type="button" className="button-secondary" onClick={handleVerifyPadronBatch} disabled={!selectedPadronBatch || verifyingPadronBatch || activatingPadronBatch} title="Compara el lote elegido con el padrón activo">
                  <Icon name="search" />{verifyingPadronBatch ? "Verificando..." : "Verificar lote"}
                </button>
                {/* Los lotes antiguos pierden su detalle al respaldarse; sin bloques no hay registros que exportar. */}
                <button type="button" className="button-secondary" onClick={handleDownloadPadronBatch} disabled={!selectedPadronBatch || downloadingPadronBatch || !Number(selectedPadronBatch?.registros_recibidos)} title={selectedPadronBatch && !Number(selectedPadronBatch.registros_recibidos) ? "Este lote ya no conserva sus registros: el detalle de los lotes antiguos se limpia después de respaldarlo." : "Descarga el lote como padrón en Excel (sin los registros con error)"}>
                  <Icon name="download" />{downloadingPadronBatch ? "Preparando Excel..." : "Descargar lote"}
                </button>
              </div>
            </section>

            <section>
              <h3>Excel alternativo</h3>
              <label className="padron-upload-drop">
                <Icon name="records" />
                <strong>{padronFile ? padronFile.name : "Seleccionar archivo Excel"}</strong>
                <input
                  type="file"
                  accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handlePadronFileChange}
                />
              </label>
              <p className="helper-text">Al usarlo reemplaza el padrón activo y se borran las consultas anteriores.</p>
              <div className="padron-acciones">
                <button type="submit" className="button-secondary" disabled={uploadingPadron || activatingPadronBatch || !padronFile}>
                  <Icon name="refresh" />
                  {uploadingPadron ? "Activando Excel..." : "Usar este Excel"}
                </button>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={handleReprocessPadron}
                  disabled={reprocessingPadron || uploadingPadron || !padronMeta?.source_file_available}
                  title={padronMeta?.source_file_available ? `Vuelve a cargar ${padronMeta?.source_file_name || "el Excel guardado"}` : "Todavía no hay un Excel guardado"}
                >
                  <Icon name="refresh" />
                  {reprocessingPadron ? "Reprocesando..." : "Reprocesar último Excel"}
                </button>
              </div>
            </section>
          </div>

          {padronSyncState.status !== "idle" ? (
            <div className={`padron-sync-panel is-${padronSyncState.status}`}>
              <div className="padron-sync-head">
                <div>
                  <span className="padron-sync-icon">
                    <Icon name={padronSyncState.status === "error" ? "warning" : "refresh"} />
                  </span>
                  <div>
                    <strong>{padronSyncState.message}</strong>
                    <small>
                      {padronSyncState.status === "running"
                        ? "No busques ni verifiques hasta que llegue a 100 %."
                        : padronSyncState.status === "error"
                          ? "Revisa el archivo y vuelve a sincronizar."
                          : "Buscar clave, Verificar deuda, reportes y comparaciones ya consultan esta versión."}
                    </small>
                  </div>
                </div>
                <b>{padronSyncState.progress}%</b>
              </div>
              <div className="padron-sync-bar" aria-hidden="true">
                <span style={{ width: `${padronSyncState.progress}%` }} />
              </div>
              <div className="padron-sync-steps">
                {PADRON_SYNC_STEPS.map((step) => (
                  <span key={step.label} className={padronSyncState.progress >= step.progress ? "is-done" : ""}>
                    {step.label}
                  </span>
                ))}
              </div>
              {padronSyncState.verification ? (
                <div className="padron-sync-verification">
                  <span>{numero(padronSyncState.verification.verified_records)} de {numero(padronSyncState.verification.normalized_source_rows)} registros</span>
                  <strong>{padronSyncState.verification.verified_percent || 0}%</strong>
                  <small>Faltantes: {numero(padronSyncState.verification.missing_records)}</small>
                  <small>De más: {numero(padronSyncState.verification.extra_records)}</small>
                </div>
              ) : null}
            </div>
          ) : null}
        </form>

        <ListaTerceraEdad apiFetch={apiFetch} />

        <div className="padron-dual-grid">
          <form className="lookup-card padron-master-console" onSubmit={handleUploadAlcaldia}>
            <header className="padron-cabeza">
              <h2><Icon name="records" className="title-icon" />Padrón de la Alcaldía</h2>
              <div>
                <button
                  type="button"
                  className="button-secondary"
                  onClick={() => {
                    setAlcaldiaFile(null);
                    loadAlcaldiaMeta();
                  }}
                  disabled={loadingAlcaldiaMeta}
                >
                  <Icon name="refresh" />{loadingAlcaldiaMeta ? "Consultando..." : "Ver estado actual"}
                </button>
              </div>
            </header>

            <DatosPadron fuente="Archivo activo" meta={alcaldiaMeta} cambios={alcaldiaImportSummary} consultando={loadingAlcaldiaMeta} />

            <div className="padron-carga">
              <label className="padron-upload-drop">
                <Icon name="records" />
                <strong>{alcaldiaFile ? alcaldiaFile.name : "Seleccionar archivo Excel"}</strong>
                <input
                  type="file"
                  accept=".xls,.xlsx,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                  onChange={handleAlcaldiaFileChange}
                />
              </label>
              <p className="helper-text">Al actualizar se reemplaza este padrón y se borran las búsquedas, reportes y comparaciones anteriores.</p>
              <div className="padron-acciones">
                <button type="submit" disabled={uploadingAlcaldia || !alcaldiaFile}>
                  <Icon name="refresh" />
                  {uploadingAlcaldia ? "Actualizando..." : "Actualizar padrón"}
                </button>
              </div>
            </div>

            {alcaldiaSyncState.status !== "idle" ? (
              <div className={`padron-sync-panel is-${alcaldiaSyncState.status}`}>
                <div className="padron-sync-head">
                  <div>
                    <span className="padron-sync-icon">
                      <Icon name={alcaldiaSyncState.status === "error" ? "warning" : "refresh"} />
                    </span>
                    <div>
                      <strong>{alcaldiaSyncState.message}</strong>
                      <small>
                        {alcaldiaSyncState.status === "running"
                          ? "No busques ni compares hasta que llegue a 100 %."
                          : alcaldiaSyncState.status === "error"
                            ? "Revisa el archivo y vuelve a sincronizar."
                            : "Búsqueda municipal, fichas, reportes y comparaciones ya consultan esta versión."}
                      </small>
                    </div>
                  </div>
                  <b>{alcaldiaSyncState.progress}%</b>
                </div>
                <div className="padron-sync-bar" aria-hidden="true">
                  <span style={{ width: `${alcaldiaSyncState.progress}%` }} />
                </div>
                <div className="padron-sync-steps">
                  {PADRON_SYNC_STEPS.map((step) => (
                    <span key={step.label} className={alcaldiaSyncState.progress >= step.progress ? "is-done" : ""}>
                      {step.label}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </form>

          <article className="lookup-card padron-compare-card">
            <header className="padron-cabeza">
              <div>
                <h2><Icon name="search" className="title-icon" />Comparar Alcaldía contra Aguas</h2>
                <p>Una clave de la Alcaldía que no aparece en Aguas queda como candidata a clandestina.</p>
              </div>
              <div>
                <button type="button" onClick={loadAlcaldiaComparison} disabled={loadingAlcaldiaComparison}>
                  <Icon name="search" />
                  {loadingAlcaldiaComparison ? "Comparando..." : "Comparar padrones"}
                </button>
              </div>
            </header>
            {alcaldiaComparison?.summary ? (
              <>
                <div className="padron-datos">
                  <dl>
                    <div><dt>Candidatas</dt><dd>{numero(alcaldiaComparison.summary.candidate_clandestine)}</dd></div>
                    <div><dt>Coincidencia exacta</dt><dd>{numero(alcaldiaComparison.summary.exact_matches)}</dd></div>
                  </dl>
                </div>
                {candidatas.length ? (
                  <>
                    <ul className="padron-candidatas">
                      {candidatas.slice(0, MAX_CANDIDATAS).map((item) => (
                        <li key={item.clave_catastral}>
                          <strong>{item.clave_catastral}</strong>
                          <span>{item.nombre || "Sin nombre registrado"}</span>
                          <span>{item.direccion || item.caserio || "Sin dirección registrada"}</span>
                        </li>
                      ))}
                    </ul>
                    {candidatas.length > MAX_CANDIDATAS ? (
                      <p className="helper-text">Se muestran {MAX_CANDIDATAS} de {numero(candidatas.length)}. La lista completa está en Consultas, pestaña Alcaldía vs Aguas.</p>
                    ) : null}
                  </>
                ) : (
                  <p className="helper-text">No hay candidatas con los padrones actuales.</p>
                )}
              </>
            ) : null}
          </article>
        </div>
      </section>
    </main>
  );
}
