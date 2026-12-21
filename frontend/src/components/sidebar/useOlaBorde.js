import { useLayoutEffect, useRef } from "react";
import { avanzarOla, bordeEn, crearOla, olaQuieta, trazoOla } from "./olaBorde";

// Mueve el borde líquido al abrir y cerrar. En reposo el menú se pinta solo con CSS; mientras
// dura la onda (atributo data-ola) lo pinta el SVG, el contenido se recorta con el mismo trazo
// y el botón viaja montado en el filo. Si algo la interrumpe, el CSS ya tiene el estado final.
// En un teléfono lento una animación a saltos es peor que ninguna: si la onda pierde cuadros se
// corta y el menú queda abierto; a la segunda vez (o con 2 GB de memoria o menos) ya no se
// intenta hasta recargar.
const CUADRO_LENTO = 34; // ms: menos de 30 cuadros por segundo
const CUADROS_LENTOS_MAX = 3;
let ondasCortadas = (navigator.deviceMemory ?? 8) <= 2 ? 2 : 0;

const DESLIZAR = { duration: 380, easing: "cubic-bezier(.22, 1, .36, 1)" };

// Un ancestro con transform atrapa a sus elementos fijos: un modal, un cajón o el mapa a
// pantalla completa se correrían o saldrían cortados mientras dura el deslizamiento.
const tieneCapaFija = (nodo) => {
  for (const hijo of nodo.querySelectorAll("*")) {
    if (getComputedStyle(hijo).position === "fixed" && hijo.getClientRects().length) return true;
  }
  return false;
};

// El contenido ya quedó en su sitio final: se dibuja donde estaba y se desliza hasta allí. Con
// una capa fija abierta no se desliza: queda en su sitio de una vez.
const deslizarContenido = (aside, distancia) => {
  const marco = aside.parentElement;
  if ([...marco.children].some((hijo) => hijo !== aside && tieneCapaFija(hijo))) return null;
  const movimientos = [...marco.children]
    .filter((hijo) => hijo !== aside && !["fixed", "absolute"].includes(getComputedStyle(hijo).position))
    .map((hijo) => hijo.animate([{ transform: `translateX(${distancia}px)` }, { transform: "none" }], DESLIZAR));
  marco.classList.add("is-deslizando");
  return () => {
    movimientos.forEach((movimiento) => movimiento.cancel());
    marco.classList.remove("is-deslizando");
  };
};

export function useOlaBorde({ sidebarRef, collapsed, isMobile, mobileOpen }) {
  const trazoRef = useRef(null);
  const cuerpoRef = useRef(null);
  const botonRef = useRef(null);
  const enCurso = useRef(null);
  const previo = useRef(null);

  useLayoutEffect(() => {
    const antes = previo.current;
    previo.current = { collapsed, isMobile, mobileOpen };
    const aside = sidebarRef.current;
    const anterior = enCurso.current;
    enCurso.current = null;
    if (!antes || !aside || antes.isMobile !== isMobile) return undefined;

    const abreCajon = isMobile && mobileOpen && !antes.mobileOpen;
    const cambiaAncho = !isMobile && antes.collapsed !== collapsed;
    const alto = aside.clientHeight;
    if ((!abreCajon && !cambiaAncho) || !alto || document.hidden) return undefined;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    if (ondasCortadas >= 2) {
      aside.dataset.ligero = "";
      return undefined;
    }

    const estilo = getComputedStyle(aside);
    const abierto = parseFloat(estilo.getPropertyValue("--sidebar-expanded-width"));
    const angosto = parseFloat(estilo.getPropertyValue("--sidebar-collapsed-width"));
    const ola = abreCajon
      ? crearOla({ alto, desde: 0, hasta: aside.clientWidth })
      : crearOla({ alto, desde: collapsed ? abierto : angosto, hasta: collapsed ? angosto : abierto, anterior });
    enCurso.current = ola;

    const boton = botonRef.current;
    const alturaBoton = boton.offsetTop + boton.offsetHeight / 2;
    const medioBoton = boton.offsetWidth / 2;
    // La tarjeta flotante se desvanece fuera del filo: mientras exista, no se recorta.
    const tarjeta = cambiaAncho && !collapsed ? cuerpoRef.current?.querySelector(".control-sidebar-flyout") : null;
    let hueco = "";
    if (tarjeta) {
      const base = aside.getBoundingClientRect();
      const caja = tarjeta.getBoundingClientRect();
      const margen = 32;
      hueco = `M${caja.left - base.left} ${caja.top - base.top}h${caja.width + margen}v${caja.height + margen}h${-(caja.width + margen)}z`;
    }
    const quitarDeslizamiento = cambiaAncho ? deslizarContenido(aside, collapsed ? abierto - angosto : angosto - abierto) : null;
    let cuadro = 0;
    let reloj = 0;
    let ultimo = 0;
    let lentos = 0;

    const pintar = () => {
      const d = trazoOla(ola);
      trazoRef.current?.setAttribute("d", d);
      if (cuerpoRef.current) cuerpoRef.current.style.clipPath = `path("${d}${tarjeta?.isConnected ? hueco : ""}")`;
      boton.style.left = `${bordeEn(ola, alturaBoton) - medioBoton}px`;
    };
    const soltar = () => {
      window.cancelAnimationFrame(cuadro);
      window.clearTimeout(reloj);
      quitarDeslizamiento?.();
      delete aside.dataset.ola;
      if (cuerpoRef.current) cuerpoRef.current.style.clipPath = "";
      boton.style.left = "";
    };
    const terminar = () => {
      soltar();
      enCurso.current = null;
    };
    const seguir = (ahora) => {
      if (ultimo && ahora - ultimo > CUADRO_LENTO) lentos += 1;
      if (lentos >= CUADROS_LENTOS_MAX) {
        ondasCortadas += 1;
        aside.dataset.ligero = "";
        return terminar();
      }
      avanzarOla(ola, ultimo ? (ahora - ultimo) / 1000 : 1 / 60);
      ultimo = ahora;
      if (olaQuieta(ola)) return terminar();
      pintar();
      cuadro = window.requestAnimationFrame(seguir);
      return undefined;
    };

    delete aside.dataset.ligero;
    aside.dataset.ola = "";
    pintar();
    cuadro = window.requestAnimationFrame(seguir);
    // Con la pestaña oculta no hay cuadros: no se queda a medias.
    reloj = window.setTimeout(terminar, 1600);
    return soltar;
  }, [collapsed, isMobile, mobileOpen, sidebarRef]);

  return { trazoRef, cuerpoRef, botonRef };
}
