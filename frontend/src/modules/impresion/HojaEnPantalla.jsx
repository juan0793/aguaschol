import { useEffect, useState } from "react";
import logoImpresion from "../../assets/logo-impresion.png";
import { areaDeHoja, leerAjustes } from "./ajustes";
import { imprimible } from "./hojaHtml";
import { LETRAS } from "./letras";

// Un documento dentro de la pantalla, con el mismo contenido que sale en papel. `encajar`: en un
// espacio angosto se ve la hoja entera más pequeña, en vez de deslizarla.
export default function HojaEnPantalla({ doc, ajustes: puestos = null, encajar = false }) {
  const [leidos, setAjustes] = useState(null), ajustes = puestos || leidos;
  const [alto, setAlto] = useState(600);
  useEffect(() => { let vivo = true; leerAjustes().then((valor) => { if (vivo) setAjustes(valor); }); return () => { vivo = false; }; }, []);
  if (!ajustes) return null;
  const { cuerpo } = imprimible(doc, { area: areaDeHoja(doc.reportType, ajustes, LETRAS), logo: ajustes.logo || new URL(logoImpresion, window.location.href).href, letras: LETRAS, marca: ajustes.fondo });
  const medir = (evento) => {
    const marco = evento.currentTarget, { documentElement: raiz, body, fonts } = marco.contentDocument;
    if (encajar && marco.clientWidth < 720) Object.assign(body.style, { boxSizing: "border-box", width: "720px", zoom: marco.clientWidth / 720 });
    // scrollHeight nunca baja del alto del marco: encajada, dejaba un hueco blanco al final.
    const poner = () => setAlto(encajar ? Math.ceil(raiz.getBoundingClientRect().height) : raiz.scrollHeight);
    poner(); fonts?.ready.then(poner);
  };
  return <iframe title={doc.titulo} className="hoja-en-pantalla" style={{ width: "100%", minWidth: encajar ? 0 : 720, height: alto, border: 0, background: "#fff" }} onLoad={medir}
    srcDoc={`<!doctype html><html lang="es"><head><meta charset="utf-8"><style>body{margin:0;padding:28px 32px}</style></head><body class="hj-body">${cuerpo}</body></html>`} />;
}
