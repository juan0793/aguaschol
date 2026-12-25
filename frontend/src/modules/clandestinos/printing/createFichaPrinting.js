import { buildPhotoUrl } from "../../../utils/formatting";
import { clampPrintCopies } from "../../../utils/recordLabels";
import { emptyForm } from "../../../constants/formsAndUi";
import { fileToDataUrl, fotoParaHoja, urlToDataUrl } from "../../../utils/imageUtils";
import { formatSpanishDate, normalizeRecord } from "../../../utils/datesAndBusiness";
import { etiquetaPlazo } from "../avisoPlazo";
import { hojaAviso, hojaDeFormato, hojaListado } from "./fichaHojas";
import { mapEnOrden, tituloLote } from "./loteImpresion";

const sinAcentos = (valor) => String(valor ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export function createFichaPrinting({
  apiFetch,
  batchPrintSelection,
  filteredPrintBatchRecords,
  form,
  getRecordBarrioName,
  loadRecords,
  manualPrintedSelection,
  printedSaveSelection,
  recordView,
  search,
  selectedFile,
  selectedPhotoUrl,
  setBatchPrintCopies,
  setBatchPrinting,
  setForm,
  setPrintBatchQuickFilter,
  setPrintBatchSearch,
  setPrintBatchStatusView,
  setRecords,
  setShowDashboardAlertsModal,
  setShowPrintBatchModal,
  showAlert
}) {
  const openPrintBatchModalForRecords = (targetRecords = [], documentType = "ficha") => {
    const selectedCopies = {};
    targetRecords.forEach((record) => {
      if (!record?.id) return;
      selectedCopies[record.id] = {
        ficha: documentType === "ficha" ? 1 : 0,
        aviso: documentType === "aviso" ? 1 : 0
      };
    });
    setPrintBatchSearch("");
    setPrintBatchQuickFilter(documentType === "aviso" ? "aviso_selected" : "ficha_selected");
    setPrintBatchStatusView("pending");
    setBatchPrintCopies(selectedCopies);
    setShowPrintBatchModal(true);
  };

  const updateBatchPrintCopies = (recordId, documentType, value) => {
    const nextValue = clampPrintCopies(value);
    setBatchPrintCopies((current) => ({
      ...current,
      [recordId]: {
        ficha: clampPrintCopies(current[recordId]?.ficha ?? 0),
        aviso: clampPrintCopies(current[recordId]?.aviso ?? 0),
        save: Boolean(current[recordId]?.save),
        printed: Boolean(current[recordId]?.printed),
        [documentType]: nextValue
      }
    }));
  };

  const adjustBatchPrintCopies = (recordId, documentType, delta) => {
    setBatchPrintCopies((current) => {
      const currentValue = clampPrintCopies(current[recordId]?.[documentType] ?? 0);
      return {
        ...current,
        [recordId]: {
          ficha: clampPrintCopies(current[recordId]?.ficha ?? 0),
          aviso: clampPrintCopies(current[recordId]?.aviso ?? 0),
          save: Boolean(current[recordId]?.save),
          printed: Boolean(current[recordId]?.printed),
          [documentType]: clampPrintCopies(currentValue + delta)
        }
      };
    });
  };

  const clearBatchPrintCopies = () => {
    setBatchPrintCopies({});
  };

  const selectVisibleBatchPrintCopies = (documentType) => {
    setBatchPrintCopies((current) => {
      const nextCopies = { ...current };
      filteredPrintBatchRecords.forEach((record) => {
        nextCopies[record.id] = {
          ficha: documentType === "ficha" ? 1 : clampPrintCopies(nextCopies[record.id]?.ficha ?? 0),
          aviso: documentType === "aviso" ? 1 : clampPrintCopies(nextCopies[record.id]?.aviso ?? 0),
          save: Boolean(nextCopies[record.id]?.save),
          printed: Boolean(nextCopies[record.id]?.printed)
        };
      });
      return nextCopies;
    });
  };

  const togglePrintedSaveSelection = (recordId) => {
    setBatchPrintCopies((current) => ({
      ...current,
      [recordId]: {
        ficha: clampPrintCopies(current[recordId]?.ficha ?? 0),
        aviso: clampPrintCopies(current[recordId]?.aviso ?? 0),
        save: !current[recordId]?.save,
        printed: Boolean(current[recordId]?.printed)
      }
    }));
  };

  const togglePendingPrintedSelection = (recordId) => {
    setBatchPrintCopies((current) => ({
      ...current,
      [recordId]: {
        ficha: clampPrintCopies(current[recordId]?.ficha ?? 0),
        aviso: clampPrintCopies(current[recordId]?.aviso ?? 0),
        save: Boolean(current[recordId]?.save),
        printed: !current[recordId]?.printed
      }
    }));
  };

  const selectVisiblePrintedForSave = () => {
    setBatchPrintCopies((current) => {
      const nextCopies = { ...current };
      filteredPrintBatchRecords
        .filter((record) => record.estado_padron === "reportada")
        .forEach((record) => {
          nextCopies[record.id] = {
            ficha: clampPrintCopies(nextCopies[record.id]?.ficha ?? 0),
            aviso: clampPrintCopies(nextCopies[record.id]?.aviso ?? 0),
            save: true,
            printed: Boolean(nextCopies[record.id]?.printed)
          };
        });
      return nextCopies;
    });
  };

  const selectVisiblePendingAsPrinted = () => {
    setBatchPrintCopies((current) => {
      const nextCopies = { ...current };
      filteredPrintBatchRecords
        .filter((record) => record.estado_padron !== "reportada")
        .forEach((record) => {
          nextCopies[record.id] = {
            ficha: clampPrintCopies(nextCopies[record.id]?.ficha ?? 0),
            aviso: clampPrintCopies(nextCopies[record.id]?.aviso ?? 0),
            save: Boolean(nextCopies[record.id]?.save),
            printed: true
          };
        });
      return nextCopies;
    });
  };

  const markBatchFichaRecordsAsPrinted = async (entries) => {
    const recordsToMove = entries
      .filter((item) => item.ficha > 0 && item.record?.id)
      .map((item) => item.record);

    if (!recordsToMove.length) return 0;

    const movedIds = new Set(recordsToMove.map((record) => record.id));
    const optimisticRecords = recordsToMove.map((record) =>
      normalizeRecord({
        ...record,
        estado_padron: "reportada",
        printed_at: record.printed_at || new Date().toISOString(),
        comentarios: record.comentarios || "Ficha impresa desde impresion rapida"
      })
    );
    const optimisticById = new Map(optimisticRecords.map((record) => [record.id, record]));

    setRecords((current) =>
      current.map((record) => (optimisticById.has(record.id) ? optimisticById.get(record.id) : record))
    );
    setBatchPrintCopies((current) => {
      const nextCopies = { ...current };
      movedIds.forEach((id) => {
        delete nextCopies[id];
      });
      return nextCopies;
    });

    if (movedIds.has(form.id)) {
      const updatedForm = optimisticById.get(form.id);
      if (updatedForm) {
        setForm({ ...emptyForm, ...updatedForm });
      }
    }

    const updatedRecords = await Promise.all(
      optimisticRecords.map(async (record) => {
        const response = await apiFetch(`/inmuebles/${record.id}/mark-printed`, {
          method: "POST"
        });
        const data = await response.json();

        if (!response.ok) {
          throw new Error(data.message || `No se pudo mover la ficha ${record.clave_catastral}.`);
        }

        return normalizeRecord(data);
      })
    );
    const updatedById = new Map(updatedRecords.map((record) => [record.id, record]));

    setRecords((current) =>
      current.map((record) => (updatedById.has(record.id) ? updatedById.get(record.id) : record))
    );
    if (updatedById.has(form.id)) {
      setForm({ ...emptyForm, ...updatedById.get(form.id) });
    }

    return updatedRecords.length;
  };

  const handleMoveSelectedFichasToPrinted = async () => {
    const manualEntries = manualPrintedSelection.entries.map((record) => ({ record, ficha: 1, aviso: 0 }));
    const entriesToMove = [
      ...batchPrintSelection.entries.filter((item) => item.ficha > 0),
      ...manualEntries.filter(
        (manualItem) => !batchPrintSelection.entries.some((item) => item.record.id === manualItem.record.id && item.ficha > 0)
      )
    ];

    if (!entriesToMove.length) {
      showAlert("Selecciona fichas o marca las que ya fueron impresas.");
      return;
    }

    setBatchPrinting(true);
    try {
      const movedCount = await markBatchFichaRecordsAsPrinted(entriesToMove);
      setPrintBatchStatusView("printed");
      showAlert(`${movedCount} fichas pasaron a impresas.`);
    } catch (error) {
      loadRecords(search, recordView, { silent: true });
      showAlert(error.message || "No fue posible mover las fichas seleccionadas.");
    } finally {
      setBatchPrinting(false);
    }
  };

  const handleMarkSelectedAlertsAsPrinted = async () => {
    const entriesToMove = manualPrintedSelection.entries.map((record) => ({ record, ficha: 1, aviso: 0 }));
    if (!entriesToMove.length) {
      showAlert("Marca al menos una ficha como ya impresa.");
      return;
    }

    setBatchPrinting(true);
    try {
      const movedCount = await markBatchFichaRecordsAsPrinted(entriesToMove);
      setShowDashboardAlertsModal(false);
      setPrintBatchStatusView("printed");
      showAlert(`${movedCount} fichas pasaron a impresas sin reimprimir.`);
    } catch (error) {
      loadRecords(search, recordView, { silent: true });
      showAlert(error.message || "No fue posible marcar las fichas como impresas.");
    } finally {
      setBatchPrinting(false);
    }
  };

  const handleSaveSelectedPrintedRecords = async () => {
    if (!printedSaveSelection.total) {
      showAlert("Marca al menos una ficha impresa para enviarla a guardadas.");
      return;
    }

    setBatchPrinting(true);
    try {
      const selectedRecords = printedSaveSelection.entries;
      await Promise.all(
        selectedRecords.map(async (record) => {
          const response = await apiFetch(`/inmuebles/${record.id}/archive`, {
            method: "POST",
            headers: {
              "Content-Type": "application/json"
            },
            body: JSON.stringify({ archived_reason: "Ficha impresa enviada a guardadas" })
          });
          const data = await response.json();

          if (!response.ok) {
            throw new Error(data.message || `No se pudo guardar la ficha ${record.clave_catastral}.`);
          }

          return normalizeRecord(data);
        })
      );

      const savedIds = new Set(selectedRecords.map((record) => record.id));
      setRecords((current) => current.filter((record) => !savedIds.has(record.id)));
      setBatchPrintCopies((current) => {
        const nextCopies = { ...current };
        savedIds.forEach((id) => {
          delete nextCopies[id];
        });
        return nextCopies;
      });
      if (savedIds.has(form.id)) {
        setForm(emptyForm);
      }
      showAlert(`${selectedRecords.length} fichas impresas pasaron a guardadas.`);
    } catch (error) {
      loadRecords(search, recordView, { silent: true });
      showAlert(error.message || "No fue posible enviar las fichas impresas a guardadas.");
    } finally {
      setBatchPrinting(false);
    }
  };

  const handlePrintBatch = async () => {
    if (!batchPrintSelection.fichas && !batchPrintSelection.avisos) {
      showAlert("Selecciona al menos una ficha o aviso para imprimir.");
      return;
    }

    setBatchPrinting(true);
    setShowPrintBatchModal(false);

    try {
      let movedCount = 0;
      const entradas = batchPrintSelection.entries;
      const fichas = await mapEnOrden(entradas.filter((item) => item.ficha > 0), 4, async (item) => ({ item, hoja: (await armarFicha(item.record, { silent: true })).hoja }));
      if (fichas.length) {
        const hojas = fichas.flatMap(({ item, hoja }) => Array(item.ficha).fill(hoja));
        const records = fichas.map(({ item }) => item.record);
        const printResult = await imprimirVarias(hojas, records, tituloLote({ total: records.length, fichas: true }));
        if (!printResult?.printed) {
          showAlert("Vista previa cerrada. Las fichas no se movieron a reportadas.");
          return;
        }
        movedCount = await markBatchFichaRecordsAsPrinted(entradas);
        if (movedCount) setPrintBatchStatusView("printed");
      }

      const avisos = entradas.filter((item) => item.aviso > 0);
      if (avisos.length) await imprimirVarias(avisos.flatMap((item) => Array(item.aviso).fill(armarAviso(item.record))), avisos.map((item) => item.record), tituloLote({ total: avisos.length, avisos: true }));

      showAlert(
        movedCount
          ? `Lote impreso: ${batchPrintSelection.fichas} fichas y ${batchPrintSelection.avisos} avisos. ${movedCount} fichas pasaron a reportadas.`
          : `Lote preparado: ${batchPrintSelection.fichas} fichas y ${batchPrintSelection.avisos} avisos.`
      );
    } catch (error) {
      loadRecords(search, recordView, { silent: true });
      showAlert(error.message || "No fue posible preparar el lote de impresion.");
    } finally {
      setBatchPrinting(false);
    }
  };

  // La hoja se baja junto con el motor de impresión, al tocar el botón.
  const imprimir = async (...args) => (await import("../../impresion/salida")).salida(...args);
  // En Auditoría queda la lista del lote, no las hojas con sus fotos: el lote pasaba el límite de 8 MB.
  const imprimirVarias = (hojas, records, titulo, plazo = "") => imprimir(hojas, "imprimir", hojas.length > 1 ? { titulo, resumen: { ...hojaListado(records, { titulo, plazo }), reportType: "lote-avisos-fichas" } } : {});

  // La foto va en JPEG y con sus medidas; si el navegador no la abre, la hoja sale sin ella.
  const leerFoto = async (targetRecord, original) => {
    if (!original && selectedFile) return fotoParaHoja(await fileToDataUrl(selectedFile));
    const url = original ? original.foto_path && buildPhotoUrl(original.foto_path, original.updated_at || Date.now()) : selectedPhotoUrl;
    return url ? fotoParaHoja(await urlToDataUrl(url, apiFetch)) : null;
  };

  // silent: en un lote no se avisa ficha por ficha si falta la foto; se devuelve
  // photoMissing y el lote da un solo mensaje al final.
  const armarFicha = async (recordOverride = null, { silent = false, formato = "technical_sheet" } = {}) => {
    const targetRecord = recordOverride ? { ...emptyForm, ...normalizeRecord(recordOverride) } : form;
    let foto = null;
    let photoMissing = false;
    try {
      foto = await leerFoto(targetRecord, recordOverride);
    } catch (_error) {
      photoMissing = true;
      if (!silent) showAlert("La ficha sale sin foto porque no se pudo cargar a tiempo.");
    }
    const barrio = getRecordBarrioName(targetRecord, "");
    const alcaldia = formato === "technical_sheet" ? await buscarEnAlcaldia(targetRecord, recordOverride) : null;
    return { photoMissing, hoja: hojaDeFormato[formato](targetRecord, { alcaldia, barrio, foto }) };
  };

  const buscarEnAlcaldia = async (targetRecord, recordOverride) => {
    let alcaldiaFichaMatch = null;
    // La clave escrita en el formulario solo sirve para la ficha abierta; en un lote
    // todas las fichas sin clave tomaban esa misma.
    const visibleClaveInput = recordOverride ? "" : document.querySelector('input[name="clave_catastral"]')?.value?.trim() || "";
    const recordClaveCatastral = String(targetRecord.clave_catastral || visibleClaveInput || "").trim();

    const fetchAlcaldiaMatches = async (query, field = "clave") => {
      if (!String(query ?? "").trim()) return [];
      const response = await apiFetch(
        `/claves/alcaldia/search?field=${encodeURIComponent(field)}&clave=${encodeURIComponent(query)}`
      );
      if (!response.ok) return [];
      const data = await response.json();
      return Array.isArray(data.matches) ? data.matches : [];
    };

    if (recordClaveCatastral) {
      try {
        const matches = await fetchAlcaldiaMatches(recordClaveCatastral, "clave");
        alcaldiaFichaMatch = matches[0] ?? null;
      } catch {
        alcaldiaFichaMatch = null;
      }
    }

    if (alcaldiaFichaMatch) return alcaldiaFichaMatch;
    // Sin la clave, solo vale un predio a nombre de la misma persona (o con su identidad): por el
    // barrio salía el primero de la lista, con el nombre de otro.
    for (const candidate of [targetRecord.nombre_catastral, targetRecord.inquilino, targetRecord.identidad]) {
      const buscado = sinAcentos(candidate);
      if (buscado.length < 5) continue;
      try {
        const matches = (await fetchAlcaldiaMatches(candidate, "texto")).filter((item) => sinAcentos(item.nombre).includes(buscado) || sinAcentos(item.identificador) === buscado);
        const match = matches.find((item) => !item.exists_in_aguas) ?? matches[0];
        if (match) return { ...match, por_nombre: true };
      } catch { /* sin red, la ficha sale con sus propios datos */ }
    }
    return null;
  };

  const handlePrintFicha = async (recordOverride = null) => {
    const printResult = await imprimir((await armarFicha(recordOverride)).hoja);
    const targetRecord = recordOverride || form;
    if (printResult?.printed && targetRecord?.id) {
      await markBatchFichaRecordsAsPrinted([{ record: targetRecord, ficha: 1, aviso: 0 }]);
      setPrintBatchStatusView("printed");
      showAlert(`Ficha ${targetRecord.clave_catastral || ""} impresa y retirada de alertas.`);
    }
  };

  const armarAviso = (record = form) => {
    const targetRecord = { ...emptyForm, ...normalizeRecord(record) };
    return hojaAviso(targetRecord, { barrio: getRecordBarrioName(targetRecord, ""), formatoFecha: formatSpanishDate });
  };
  const handlePrintAviso = (recordOverride = null) => imprimir(armarAviso(recordOverride || form));

  // Orden de inspección, evidencias o el listado, desde Impresiones. No cambian el estado de la ficha.
  const printFormato = async (records = [], formato = "batch_list") => {
    if (formato === "batch_list") return imprimir(hojaListado(records.map((record) => ({ ...record, barrio_colonia: getRecordBarrioName(record, "") }))));
    const armadas = await mapEnOrden(records, 4, (record) => armarFicha(record, { silent: true, formato }));
    const result = await imprimirVarias(armadas.map(({ hoja }) => hoja), records, `${armadas[0].hoja.titulo} · ${tituloLote({ total: records.length }).split(" · ")[1]}`);
    return { ...result, missingPhotos: armadas.filter(({ photoMissing }) => photoMissing).length };
  };

  // Avisos y/o fichas técnicas de varias fichas en una sola vista previa, intercalados por
  // inmueble (la ficha y enseguida su aviso, listos para engrapar). Solo cuando se confirma la
  // impresión se marcan las fichas como impresas y los avisos como entregados a imprenta.
  // Los registros deben venir frescos de la API.
  const printLote = async (records = [], { avisos = true, fichas = true, onProgress } = {}) => {
    const lista = records.filter((record) => record?.id);
    if (!lista.length || (!avisos && !fichas)) return { printed: false };
    const armadas = fichas ? await mapEnOrden(lista, 4, (record) => armarFicha(record, { silent: true }), onProgress) : [];
    const missingPhotos = armadas.filter((ficha) => ficha.photoMissing).length;
    const hojas = lista.flatMap((record, i) => [fichas && armadas[i].hoja, avisos && armarAviso(record)].filter(Boolean));
    const result = await imprimirVarias(hojas, lista, tituloLote({ total: lista.length, avisos, fichas }), avisos ? etiquetaPlazo(lista[0], formatSpanishDate) : "");
    if (!result?.printed) return { printed: false, missingPhotos };

    const ids = lista.map((record) => record.id);
    let fichasMarked = 0;
    let markError = "";
    if (fichas) {
      const marked = await mapEnOrden(lista, 4, async (record) => {
        const response = await apiFetch(`/inmuebles/${record.id}/mark-printed`, { method: "POST" });
        return response.ok;
      });
      fichasMarked = marked.filter(Boolean).length;
      if (fichasMarked < lista.length) markError = `${lista.length - fichasMarked} fichas no se pudieron marcar como impresas.`;
    }
    if (avisos) {
      const response = await apiFetch("/clandestinos/fichas/avisos-impresos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids })
      });
      if (!response.ok) markError = [markError, "No se pudo registrar la impresión de los avisos."].filter(Boolean).join(" ");
    }
    return { printed: true, fichasMarked, missingPhotos, markError };
  };

  return {
    printLote,
    printFormato,
    openPrintBatchModalForRecords,
    updateBatchPrintCopies,
    adjustBatchPrintCopies,
    clearBatchPrintCopies,
    selectVisibleBatchPrintCopies,
    togglePrintedSaveSelection,
    togglePendingPrintedSelection,
    selectVisiblePrintedForSave,
    selectVisiblePendingAsPrinted,
    markBatchFichaRecordsAsPrinted,
    handleMoveSelectedFichasToPrinted,
    handleMarkSelectedAlertsAsPrinted,
    handleSaveSelectedPrintedRecords,
    handlePrintBatch,
    handlePrintFicha,
    handlePrintAviso
  };
}
