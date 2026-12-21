// Gota de la marca, plana: silueta blanca con el nivel del agua, que se mece despacio por dentro.
const OLA = "q20 -12 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0";

export default function GotaMarca({ className = "" }) {
  return (
    <svg className={className} viewBox="8 0 84 124" aria-hidden="true" focusable="false">
      <clipPath id="gota-marca"><path d="M50 2C55 17 89 55 89 83c0 23-17 39-39 39S11 106 11 83C11 55 45 17 50 2Z" /></clipPath>
      <g clipPath="url(#gota-marca)">
        <g className="gota-olas">
          <path fill="#fff" d={`M-130 94${OLA}V-20H-130Z`} />
          <path fill="#7fd6f7" d={`M-130 103${OLA}V150H-130Z`} />
        </g>
      </g>
    </svg>
  );
}
