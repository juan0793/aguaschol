import { useEffect, useRef, useState } from "react";
import { leerJson } from "./reclamosFormato";

// El personal de campo activo; se pide solo cuando hace falta elegir a alguien.
export default function usePersonal(apiFetch, pedir) {
  const [personal, setPersonal] = useState([]);
  const api = useRef(apiFetch);
  api.current = apiFetch;
  useEffect(() => {
    if (!pedir) return undefined;
    let vigente = true;
    api.current("/entregas/personal?activo=1").then((respuesta) => leerJson(respuesta, "")).then((lista) => {
      if (vigente && Array.isArray(lista)) setPersonal(lista.filter((persona) => persona.activo));
    }).catch(() => {});
    return () => { vigente = false; };
  }, [pedir]);
  return personal;
}
