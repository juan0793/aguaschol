// El sello de Aguas de Choluteca en una sola línea: puente, gota y río, sin letras.
// Solo para Buscar clave; los documentos y la barra siguen con el logo oficial.
// Con `vueltas`, un tramo naranja corre por el aro: una vuelta por cada búsqueda.
export default function SelloLineal({ className = "bc-sello", vueltas = null }) {
  return (
    <svg className={className} viewBox="0 0 200 200" fill="none" stroke="currentColor" strokeWidth="6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle className="is-trazo" pathLength="1" cx="100" cy="100" r="96" />
      <path className="is-trazo" pathLength="1" d="M68 36H132M74 54H126M74 36V143M126 36V143" />
      <path className="is-trazo" pathLength="1" d="M74 54C70 96 54 128 30 145M126 54C130 96 146 128 170 145" />
      <path className="is-gota" d="M100 86C100 86 84 108 84 120A16 16 0 0 0 116 120C116 108 100 86 100 86Z" />
      <path className="is-ola" d="M24 153C48 143 72 145 100 152S152 161 176 152" />
      <path className="is-ola is-segunda" d="M50 174C70 166 88 168 104 173S136 179 150 174" />
      {vueltas == null ? null : <circle className="is-veloz" pathLength="100" cx="100" cy="100" r="96" style={{ transform: `rotate(${vueltas * 360 - 90}deg)` }} />}
    </svg>
  );
}
