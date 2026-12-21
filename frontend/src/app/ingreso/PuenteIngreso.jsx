// El puente colgante de Choluteca, dibujado plano y de perfil: el agua del ingreso es su río.
// Se ve completo a cualquier tamaño; lo que se sale del recuadro (cerros, tablero) sigue de largo.
const TORRES = [250, 750];
const CIMA = 262;
const TABLERO = 640;
const LEJOS = 1700;
const PASO = 25;

// Altura del cable principal: cuelga entre las torres y baja recto hacia los anclajes.
const cable = (x) => {
  if (x < TORRES[0]) return CIMA + (TORRES[0] - x) * 0.82;
  if (x > TORRES[1]) return CIMA + (x - TORRES[1]) * 0.82;
  return 596 - (596 - CIMA) * ((x - 500) / 250) ** 2;
};
const rango = (desde, hasta, paso) => Array.from({ length: Math.floor((hasta - desde) / paso) + 1 }, (_, i) => desde + i * paso);
const vista = rango(-200, 1200, PASO);
const tirantes = vista.filter((x) => cable(x) < TABLERO - 14 && !TORRES.some((t) => Math.abs(t - x) < 34)).map((x) => `M${x} ${cable(x).toFixed(1)}V${TABLERO}`).join("");
const cables = [
  `M${TORRES[0]} ${CIMA}L${TORRES[0] - (TABLERO - CIMA) / 0.82} ${TABLERO}`,
  `M${rango(TORRES[0], TORRES[1], 10).map((x) => `${x} ${cable(x).toFixed(1)}`).join("L")}`,
  `M${TORRES[1]} ${CIMA}L${TORRES[1] + (TABLERO - CIMA) / 0.82} ${TABLERO}`
].join("");
const celosia = rango(-LEJOS, LEJOS + 1000, 50).map((x) => `M${x} ${TABLERO + 40}L${x + 25} ${TABLERO + 8}L${x + 50} ${TABLERO + 40}`).join("");

const Torre = ({ x }) => (
  <g transform={`translate(${x} 0)`}>
    <path fill="#c3dfec" d={`M-46 ${TABLERO + 48}H46L56 860H-56Z`} />
    <path fill="#fff" d={`M-46 ${TABLERO + 48}H14L18 860H-56Z`} />
    {/* Dos patas unidas por arcos, con almenas arriba. */}
    <path fill="#fff" fillRule="evenodd" d={`M-34 ${CIMA}V${CIMA - 12}H-22V${CIMA - 4}H-6V${CIMA - 12}H6V${CIMA - 4}H22V${CIMA - 12}H34V${CIMA}L40 ${TABLERO + 48}H-40Z
      M-16 376V326A16 16 0 0 1 16 326V376Z M-18 500V412A18 18 0 0 1 18 412V500Z M-20 ${TABLERO}V538A20 20 0 0 1 20 538V${TABLERO}Z`} />
    <path fill="#c3dfec" d={`M22 ${CIMA - 12}H34V${CIMA}L40 ${TABLERO + 48}H27Z`} />
  </g>
);

export default function PuenteIngreso() {
  return (
    <svg className="ing-puente" viewBox="0 0 1000 940" preserveAspectRatio="xMidYMax meet" aria-hidden="true" focusable="false">
      <circle cx="560" cy="420" r="88" fill="#fff" opacity=".9" />
      <g fill="#fff" opacity=".55">
        <path className="ing-nube" d="M640 196h150a22 22 0 0 0 0-44h-14a38 38 0 0 0-72-10 30 30 0 0 0-44 14h-20a20 20 0 0 0 0 40Z" />
        <path d="M-150 420h170a20 20 0 0 0 0-40h-30a34 34 0 0 0-64-8 26 26 0 0 0-40 10h-36a19 19 0 0 0 0 38Z" />
        <path d="M900 372h150a17 17 0 0 0 0-34h-26a30 30 0 0 0-56-6 22 22 0 0 0-34 8h-34a16 16 0 0 0 0 32Z" />
      </g>
      <path fill="#8fcfe6" d="M-1700 800V600C-1300 520-900 640-520 590-330 565-200 470-60 480 60 488 130 590 260 600 420 612 520 560 660 566 800 572 850 470 980 440 1110 412 1220 560 1420 590 1800 640 2300 520 2700 600V800Z" />
      <path fill="#58aeca" d="M-1700 800V690C-1200 610-700 720-300 660-120 632 0 590 130 640 280 698 420 690 560 668 740 640 860 640 1000 610 1200 568 1500 700 1900 670 2200 648 2500 690 2700 680V800Z" />
      <path fill="#2f8dae" d="M-1700 830V760C-1000 700-400 770-60 730 120 708 240 770 420 762 620 752 760 770 920 742 1160 700 1700 770 2700 740V830Z" />
      <path fill="#3aa5d3" d="M-1700 800H2700V1400H-1700Z" />
      <g stroke="#8fd6ef" strokeWidth="5" strokeLinecap="round" opacity=".75"><path d="M90 838H210M386 826H500M560 858H700M850 832H950M300 884H420M-150 870H-10M1060 868H1180M680 900H770" /></g>
      <g fill="none" stroke="#fff">
        <path d={tirantes} strokeWidth="3.5" opacity=".9" />
        <path d={cables} strokeWidth="9" strokeLinejoin="round" strokeLinecap="round" />
        <path d={celosia} strokeWidth="5" strokeLinejoin="round" />
      </g>
      <Torre x={TORRES[0]} />
      <Torre x={TORRES[1]} />
      <path fill="#fff" d={`M-${LEJOS} ${TABLERO - 6}H2700V${TABLERO + 10}H-${LEJOS}Z`} />
      <path fill="#c3dfec" d={`M-${LEJOS} ${TABLERO + 38}H2700V${TABLERO + 48}H-${LEJOS}Z`} />
    </svg>
  );
}
