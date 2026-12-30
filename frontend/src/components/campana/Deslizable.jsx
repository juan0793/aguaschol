import { X } from "lucide-react";
import { motion } from "motion/react";
import { useRef } from "react";

const LEJOS = 88; // px que hay que arrastrar para quitar el aviso

// Fila que se quita deslizándola a un lado; con mouse o teclado, con su ✕.
export function Deslizable({ className = "", nombre, quitar, children }) {
  const arrastro = useRef(false);
  if (!quitar) return <li className={`campana-fila ${className}`}>{children}</li>;
  return <motion.li className={`campana-fila ${className}`} exit={{ opacity: 0, transition: { duration: 0.12 } }}>
    <span className="campana-detras" aria-hidden="true"><b>Quitar</b><b>Quitar</b></span>
    <motion.div
      className="campana-frente" drag="x" dragDirectionLock dragSnapToOrigin dragMomentum={false} dragElastic={0.9}
      onPointerDownCapture={() => { arrastro.current = false; }}
      onDragStart={() => { arrastro.current = true; }}
      onDragEnd={(_event, { offset, velocity }) => {
        if (Math.abs(offset.x) > LEJOS || (Math.abs(offset.x) > 36 && Math.abs(velocity.x) > 600)) quitar();
      }}
      // Soltar después de arrastrar no cuenta como un toque.
      onClickCapture={(event) => { if (arrastro.current) { event.preventDefault(); event.stopPropagation(); arrastro.current = false; } }}
    >
      {children}
      <button type="button" className="campana-icono campana-quitar" onClick={quitar} aria-label={`Quitar: ${nombre}`} title="Quitar"><X size={16} /></button>
    </motion.div>
  </motion.li>;
}
