// Reglas de una contraseña nueva: las mismas que revisa el servidor (changeOwnPassword).
// El servidor quita los espacios de los extremos, así que aquí tampoco cuentan.
export const LARGO_CLAVE = 8;
const limpia = (texto) => String(texto ?? "").trim();

export const reglasClave = ({ current_password, new_password, confirm_password }, temporal = false) => {
  const nueva = limpia(new_password);
  return [
    { id: "largo", texto: `${LARGO_CLAVE} caracteres o más`, cumple: nueva.length >= LARGO_CLAVE, error: `La contraseña nueva debe tener al menos ${LARGO_CLAVE} caracteres.` },
    { id: "distinta", texto: temporal ? "Distinta de la temporal" : "Distinta de la actual", cumple: Boolean(nueva) && nueva !== limpia(current_password), error: `La contraseña nueva debe ser distinta de la ${temporal ? "temporal" : "actual"}.` },
    { id: "iguales", texto: "Escrita igual las dos veces", cumple: Boolean(nueva) && nueva === limpia(confirm_password), error: "Las dos contraseñas nuevas no son iguales." }
  ];
};

// Lo primero que falta, en palabras; vacío si ya se puede guardar.
export const errorClave = (formulario, temporal = false) => {
  if (!limpia(formulario.current_password)) return `Escribe la contraseña ${temporal ? "temporal" : "actual"}.`;
  return reglasClave(formulario, temporal).find((regla) => !regla.cumple)?.error ?? "";
};
