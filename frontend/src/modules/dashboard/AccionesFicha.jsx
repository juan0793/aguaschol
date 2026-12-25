import { useState } from "react";
import { Download, MessageCircle, Printer } from "lucide-react";

const piezas = () => Promise.all([import("../impresion/salida"), import("./fichaAbonadoHoja.js")]);

export default function AccionesFicha({ datos }) {
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [adjuntar, setAdjuntar] = useState(false);
  async function exportar(accion) {
    setOcupado(true);
    setAviso("");
    try {
      const [{ salida }, { hojaFichaAbonado }] = await piezas();
      const resultado = await salida(hojaFichaAbonado(datos), accion);
      if (accion === "whatsapp") setAdjuntar(resultado === "adjuntar");
    } catch {
      setAviso(accion === "imprimir" ? "No se pudo imprimir. Descarga el PDF para abrirlo en tu lector." : "No se pudo generar el PDF. Intenta de nuevo.");
    } finally {
      setOcupado(false);
    }
  }
  return <>
    {aviso && <p role="alert">{aviso}</p>}
    {adjuntar && <p role="status">Este dispositivo no pudo compartir el archivo directamente. Descarga el PDF y adjúntalo en <a href="https://web.whatsapp.com/" target="_blank" rel="noreferrer">WhatsApp Web</a>.</p>}
    <button type="button" disabled={ocupado} onClick={()=>exportar("imprimir")}><Printer size={16}/>Imprimir</button>
    <button type="button" disabled={ocupado} onPointerEnter={()=>piezas().catch(()=>{})}
      title="Elige WhatsApp y el destinatario en el menú de compartir" onClick={()=>exportar("whatsapp")}><MessageCircle size={16}/>WhatsApp</button>
    <button type="button" disabled={ocupado} onClick={()=>exportar("pdf")}><Download size={16}/>Descargar PDF</button>
  </>;
}
