import { useEffect, useRef, useState } from "react";

const ENFOCABLES = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex="0"]';
// Diálogos abiertos, del primero al último: las teclas son solo del de arriba.
const abiertos = [];

// Teclado de un diálogo: el foco entra al abrir, Tab da la vuelta dentro, Escape cierra y
// al cerrar el foco vuelve a donde estaba. No vuelve inerte el resto de la página, porque
// la vista previa de impresión se monta aparte y debe seguir respondiendo.
export function useDialogoModal(ref, onClose, { bloqueado = false } = {}) {
  // Se lee al dibujar: un autoFocus de adentro ya habría movido el foco en el efecto.
  const [origen] = useState(() => document.activeElement);
  const actual = useRef({ onClose, bloqueado });
  actual.current = { onClose, bloqueado };

  useEffect(() => {
    const caja = ref.current;
    if (!caja) return undefined;
    const turno = {};
    abiertos.push(turno);
    if (!caja.contains(document.activeElement)) caja.focus({ preventScroll: true });

    const tecla = (event) => {
      if (event.defaultPrevented || abiertos.at(-1) !== turno) return;
      const foco = document.activeElement;
      // Si el foco está en otra capa (impresión, un aviso), esas teclas no son de aquí.
      if (foco && foco !== document.body && !caja.contains(foco)) return;
      if (event.key === "Escape") {
        // En una lista o fecha desplegada, Escape solo cierra el desplegable.
        if (foco?.tagName === "SELECT" || foco?.type === "date" || actual.current.bloqueado) return;
        event.preventDefault();
        actual.current.onClose();
        return;
      }
      if (event.key !== "Tab") return;
      const lista = [...caja.querySelectorAll(ENFOCABLES)].filter((item) => item.getClientRects().length && !item.closest("fieldset:disabled"));
      if (!lista.length) return;
      const primero = lista[0];
      const ultimo = lista.at(-1);
      const fuera = !lista.includes(foco);
      if (event.shiftKey && (foco === primero || fuera)) { event.preventDefault(); ultimo.focus(); }
      else if (!event.shiftKey && (foco === ultimo || foco === document.body)) { event.preventDefault(); primero.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("keydown", tecla);
      abiertos.splice(abiertos.indexOf(turno), 1);
      if (origen?.isConnected && origen !== document.body) origen.focus({ preventScroll: true });
    };
  }, [ref, origen]);
}
