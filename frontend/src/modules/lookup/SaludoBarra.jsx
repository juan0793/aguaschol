import { useEffect, useState } from "react";
import { greetingFor, isWelcomeVisit } from "../../utils/greeting";
import { roleLabel } from "../../utils/formatting";

// Saludo de la barra según la hora de Honduras. Se revisa cada minuto porque la pantalla queda
// abierta todo el día; si el texto no cambia, no se vuelve a dibujar.
export default function SaludoBarra({ user }) {
  const leer = () => greetingFor({ fullName: user.full_name, username: user.username, firstVisit: !user.preview && isWelcomeVisit(user) });
  const [, actualizar] = useState(leer);
  useEffect(() => {
    const reloj = setInterval(() => actualizar(leer()), 60000);
    return () => clearInterval(reloj);
  });
  const saludo = leer();
  // La llave repite la entrada suave solo cuando cambia el saludo.
  return <div className="cc-saludo">
    <p key={saludo} title={user.full_name || user.username}>{saludo}</p>
    <small>{roleLabel(user.role)}</small>
  </div>;
}
