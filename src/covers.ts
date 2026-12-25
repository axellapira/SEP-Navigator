// Miniature editions for the landing page. SVGs stay sharp when a book lifts.
const repeat = (count: number, draw: (i: number) => string) =>
  Array.from({ length: count }, (_, i) => draw(i)).join("");
const cream = "#fff4dc",
  black = "#201e1c",
  red = "#ad1523";
function edition(
  title: string,
  number: number,
  paper: string,
  ink: string,
  drawing: string,
) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="864" viewBox="0 0 300 432">
  <defs>
    <linearGradient id="spine"><stop stop-opacity=".29"/><stop offset=".018" stop-color="white" stop-opacity=".23"/><stop offset=".04" stop-opacity=".03"/><stop offset=".055" stop-opacity=".22"/><stop offset=".062" stop-color="white" stop-opacity=".14"/><stop offset=".086" stop-opacity="0"/></linearGradient>
    <pattern id="linen" width="3" height="3" patternUnits="userSpaceOnUse"><path d="M0 0H3M0 1V3" stroke="#382618" stroke-opacity=".11" stroke-width=".7"/></pattern>
  </defs>
  <rect width="300" height="432" fill="${paper}"/>
  <g fill="${ink}" transform="translate(7 0)">
    <path d="M25 42H275M25 390H275" stroke="${ink}" stroke-width="1.5"/>
    <text x="25" y="30" font-family="monospace" letter-spacing="2" font-size="12">PHILOSOPHY</text>
    <text x="275" y="30" text-anchor="end" font-family="monospace" font-size="13">Nº 0${number}</text>
    <text x="150" y="112" text-anchor="middle" font-family="Georgia,serif" font-size="62" letter-spacing="-3">${title}</text>
    <g transform="translate(150 256)">${drawing}</g>
    <text x="150" y="415" font-family="monospace" font-size="12" letter-spacing="2" text-anchor="middle">SEP NAVIGATOR</text>
  </g>
  <rect width="300" height="432" fill="url(#linen)"/>
  <rect width="300" height="432" fill="url(#spine)"/>
  </svg>`;
  return {
    id: title,
    alt: title,
    src: "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg),
  };
}
export const books = [
  edition(
    "Time",
    1,
    "#a8c9c3",
    black,
    `
    <circle r="108" fill="${cream}"/>
    ${repeat(2, (i) => `<g transform="rotate(${i * 180})"><path d="M-83 -105H83Q83 -43 0 2Q-83 -43 -83 -105"/><path d="M-65 -81H65L0 -3Z" fill="${i ? red : cream}"/></g>`)}
    <circle r="14" cy="-59" fill="${red}"/>`,
  ),
  edition(
    "Beauty",
    2,
    "#f3bf52",
    black,
    `
    ${repeat(23, (i) => `<ellipse cy="-58" rx="14" ry="56" transform="rotate(${(i * 360) / 23})" stroke="#f3bf52" stroke-width="1.8"/>`)}
    <circle r="36" fill="${cream}"/><circle r="24" fill="${red}"/>`,
  ),
  edition(
    "Truth",
    3,
    red,
    cream,
    `
    ${repeat(52, (i) => `<path d="M0 -76V-${i % 2 ? 108 : 119}" stroke="${cream}" stroke-width="2.3" transform="rotate(${(i * 360) / 52})"/>`)}
    <path d="M-127 0Q0 -139 127 0Q0 139 -127 0" stroke="${red}" stroke-width="7"/>
    <circle r="56" fill="${black}"/><circle r="38" fill="${red}"/><circle r="25" fill="${black}"/><circle r="10" cx="16" cy="-18"/>`,
  ),
  edition(
    "Love",
    4,
    "#f5c2be",
    "#821122",
    `
    ${repeat(10, (i) => `<path d="M0 106C-214 -32 -65 -159 0 -74C65 -159 214 -32 0 106" transform="scale(${1 - i * 0.095})" fill="${i % 2 ? "#f5c2be" : red}"/>`)}`,
  ),
  edition(
    "Free Will",
    5,
    "#f2ead8",
    black,
    `
    <circle cy="-12" r="104" fill="${red}"/>
    <path d="M-36 20V-48A36 36 0 0 1 36 -48V20" fill="#f2ead8"/>
    ${repeat(8, (i) => `<path d="M-${36 + 12 * i} ${i * 14}h${72 + 24 * i}v14H-${36 + 12 * i}" fill="${black}"/><path d="M-${36 + 12 * i} ${i * 14}h${72 + 24 * i}" stroke="#f2ead8" stroke-width="3"/>`)}`,
  ),
];
