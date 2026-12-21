import { useEffect, useRef } from "react";
import { avanzarAgua, crearAgua, empujar, NIVEL_BASE, superficieEn } from "./nivelAgua";

const CORTE = 14; // píxeles entre puntos del trazo
const quieto = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// El panel es otra masa de líquido, blanca: en computadora entra por la derecha y su filo es
// vertical; en el teléfono sube desde abajo y su filo es la superficie.
const medir = (lienzo, panel) => {
  const { clientWidth: ancho, clientHeight: alto } = lienzo;
  const lateral = panel.offsetTop < 2;
  return { ancho, alto, lateral, parte: lateral ? 1 - panel.offsetLeft / ancho : 1 - panel.offsetTop / alto };
};

// En el teléfono el agua azul asoma por encima del panel; si no, quedaría tapada.
const nivelVisible = (nivel, { lateral, parte }) => (lateral || nivel > 1 ? nivel : parte + 0.012 + (nivel - NIVEL_BASE) * 0.4);

const dibujar = (lienzo, panel, agua, blanco) => {
  const { ancho, alto, lateral } = medir(lienzo, panel);
  if (!ancho || !alto) return;
  const ctx = lienzo.getContext("2d");
  const escala = Math.min(1.5, window.devicePixelRatio || 1);
  if (lienzo.width !== Math.round(ancho * escala) || lienzo.height !== Math.round(alto * escala)) {
    lienzo.width = Math.round(ancho * escala);
    lienzo.height = Math.round(alto * escala);
  }
  ctx.setTransform(escala, 0, 0, escala, 0, 0);
  ctx.clearRect(0, 0, ancho, alto);

  const trazo = (baja = 0, fase = 0) => {
    ctx.beginPath();
    for (let x = 0; x <= ancho + CORTE; x += CORTE) ctx.lineTo(x, superficieEn(agua, x / ancho, alto, ancho, fase) + baja);
  };
  const llenar = (estilo) => {
    ctx.lineTo(ancho + CORTE, alto);
    ctx.lineTo(0, alto);
    ctx.closePath();
    ctx.fillStyle = estilo;
    ctx.fill();
  };
  const cresta = alto * (1 - agua.nivel);
  trazo(-16, 2.2);
  llenar("rgba(126, 208, 240, .45)");
  trazo();
  const fondo = ctx.createLinearGradient(0, cresta - 10, 0, Math.max(alto, cresta + alto * 0.45));
  fondo.addColorStop(0, "rgba(22, 146, 205, .8)");
  fondo.addColorStop(0.35, "rgba(8, 104, 164, .9)");
  fondo.addColorStop(1, "rgba(4, 48, 82, .97)");
  llenar(fondo);
  trazo(1);
  ctx.lineWidth = 2.5;
  ctx.strokeStyle = "rgba(224, 247, 255, .9)";
  ctx.stroke();

  if (blanco.nivel < 0.005) return;
  const [largo, fondoPanel] = lateral ? [alto, ancho] : [ancho, alto];
  [[-15, 1.7, "rgba(127, 214, 247, .6)"], [0, 0.4, "#fbfdfe"]].forEach(([corrido, fase, color]) => {
    ctx.beginPath();
    for (let s = 0; s <= largo + CORTE; s += CORTE) {
      const filo = superficieEn(blanco, s / largo, fondoPanel, largo, fase) + corrido;
      if (lateral) ctx.lineTo(filo, s);
      else ctx.lineTo(s, filo);
    }
    ctx.lineTo(ancho + CORTE, alto + CORTE);
    if (lateral) ctx.lineTo(ancho + CORTE, 0);
    else ctx.lineTo(0, alto + CORTE);
    ctx.closePath();
    ctx.fillStyle = color;
    ctx.fill();
  });
};

export default function AguaIngreso({ nivel, agitada, abriendo, panelRef }) {
  const lienzoRef = useRef(null);
  const aguaRef = useRef(null);
  const blancoRef = useRef(null);
  const estado = useRef({});
  if (!aguaRef.current) { aguaRef.current = crearAgua(0); blancoRef.current = crearAgua(0); }

  useEffect(() => {
    const lienzo = lienzoRef.current;
    const panel = panelRef.current;
    const agua = aguaRef.current;
    const blanco = blancoRef.current;
    const metas = () => {
      const medidas = medir(lienzo, panel);
      agua.meta = nivelVisible(estado.current.nivel, medidas);
      blanco.meta = estado.current.abriendo ? -0.25 : medidas.parte;
      return medidas;
    };
    if (quieto()) {
      const fijar = () => {
        metas();
        agua.nivel = agua.meta;
        blanco.nivel = Math.max(0, blanco.meta);
        dibujar(lienzo, panel, agua, blanco);
      };
      estado.current.fijar = fijar;
      window.addEventListener("resize", fijar);
      return () => window.removeEventListener("resize", fijar);
    }
    let cuadro = 0;
    let antes = performance.now();
    const paso = (ahora) => {
      const segundos = (ahora - antes) / 1000;
      antes = ahora;
      metas();
      avanzarAgua(agua, segundos);
      avanzarAgua(blanco, segundos);
      if (estado.current.agitada) empujar(agua, 0.5 + 0.45 * Math.sin(agua.tiempo * 2.4), 26 * Math.sin(agua.tiempo * 11), 5);
      dibujar(lienzo, panel, agua, blanco);
      cuadro = requestAnimationFrame(paso);
    };
    cuadro = requestAnimationFrame(paso);

    // Las dos superficies responden al puntero que las cruza y a cada toque.
    let ultimo = null;
    const lugar = (evento) => {
      const caja = lienzo.getBoundingClientRect();
      return { x: evento.clientX - caja.left, y: evento.clientY - caja.top };
    };
    const mover = (evento) => {
      const p = lugar(evento);
      if (ultimo) {
        const { ancho, alto, lateral } = medir(lienzo, panel);
        const dx = p.x - ultimo.x;
        const dy = p.y - ultimo.y;
        const cerca = 1 - Math.abs(p.y - superficieEn(agua, p.x / ancho, alto, ancho)) / 70;
        if (cerca > 0) empujar(agua, p.x / ancho, cerca * Math.min(34, Math.max(-30, dy) + Math.abs(dx) * 0.35) * 5, 2);
        const [largo, hondo, s, d, cruce] = lateral ? [alto, ancho, p.y, p.x, dx] : [ancho, alto, p.x, p.y, dy];
        const junto = 1 - Math.abs(d - superficieEn(blanco, s / largo, hondo, largo)) / 60;
        if (junto > 0) empujar(blanco, s / largo, junto * Math.max(-26, Math.min(26, cruce)) * 5, 2.6);
      }
      ultimo = p;
    };
    const tocar = (evento) => {
      const { ancho } = medir(lienzo, panel);
      empujar(agua, lugar(evento).x / ancho, 210, 2.4);
    };
    // Al escribir, el filo del panel late a la altura del campo.
    const escribir = (evento) => {
      const { alto, lateral } = medir(lienzo, panel);
      const campo = evento.target.getBoundingClientRect();
      const y = campo.top + campo.height / 2 - lienzo.getBoundingClientRect().top;
      empujar(blanco, lateral ? y / alto : 0.5, -85, 3);
    };
    // Al enviar (Enter o botón) el botón se hunde, suelta una onda y empuja las dos aguas.
    const enviar = () => {
      const boton = panel.querySelector(".ing-boton");
      const { ancho, alto, lateral } = medir(lienzo, panel);
      const caja = boton.getBoundingClientRect();
      const y = caja.top + caja.height / 2 - lienzo.getBoundingClientRect().top;
      boton.animate([{ transform: "none" }, { transform: "scale(.965, .88)", offset: 0.22 }, { transform: "scale(1.015, 1.04)", offset: 0.6 }, { transform: "none" }], { duration: 460, easing: "ease-out" });
      boton.animate([{ boxShadow: "0 0 0 0 rgba(10, 124, 189, .55)" }, { boxShadow: "0 0 0 26px rgba(10, 124, 189, 0)" }], { duration: 620, easing: "cubic-bezier(.2, .7, .3, 1)" });
      empujar(blanco, lateral ? y / alto : (caja.left + caja.width / 2) / ancho, -330, 4);
      empujar(agua, lateral ? 0.6 : 0.5, -420, 5);
    };
    panel.addEventListener("submit", enviar);
    window.addEventListener("pointermove", mover, { passive: true });
    window.addEventListener("pointerdown", tocar, { passive: true });
    panel.addEventListener("input", escribir);
    return () => {
      cancelAnimationFrame(cuadro);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerdown", tocar);
      panel.removeEventListener("input", escribir);
      panel.removeEventListener("submit", enviar);
    };
  }, [panelRef]);

  useEffect(() => {
    const cambio = Math.max(-0.25, Math.min(0.25, nivel - (estado.current.nivel ?? 0)));
    Object.assign(estado.current, { nivel, agitada, abriendo });
    if (estado.current.fijar) estado.current.fijar();
    else if (cambio) {
      // Lo que entra o sale mueve la superficie desde los lados.
      empujar(aguaRef.current, 0.08, -900 * cambio, 7);
      empujar(aguaRef.current, 0.8, 1100 * cambio, 6);
    }
  }, [nivel, agitada, abriendo]);

  return <canvas ref={lienzoRef} className="ing-agua" aria-hidden="true" />;
}
