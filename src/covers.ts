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
    <text x="275" y="30" text-anchor="end" font-family="monospace" font-size="13">Nº ${String(number).padStart(2, "0")}</text>
    <text x="150" y="112" text-anchor="middle" font-family="Georgia,serif" font-size="${Math.min(62, 440 / title.length)}" letter-spacing="-3">${title}</text>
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
  edition(
    "Machine",
    6,
    "#e5c65b",
    black,
    `
    <rect x="-104" y="-90" width="208" height="170" rx="18"/>
    <rect x="-84" y="-70" width="168" height="99" rx="9" fill="${cream}"/>
    ${repeat(2, (i) => `<circle cx="${i ? 36 : -36}" cy="-20" r="18"/>`)}
    ${repeat(6, (i) => `<rect x="${i * 25 - 69}" y="45" width="14" height="16" fill="${red}"/>`)}
    <path d="M-45 78h90l18 22H-63Z"/>`,
  ),
  edition(
    "Identity",
    7,
    "#393f55",
    cream,
    `
    ${repeat(2, (i) => `<path transform="translate(${i * 73 - 40} 0)" fill="${i ? "#e48468" : cream}" d="M-65 100V45Q-123-68-37-96Q37-120 48-42L72 0H50L46 45H6V100Z"/><circle cx="${i * 73 - 18}" cy="-30" r="8" fill="${black}"/>`)}`,
  ),
  edition(
    "Justice",
    8,
    "#f8deb1",
    black,
    `
    <path d="M-55 100h110L5 78V-70H-5V78Z"/>
    <g transform="rotate(-12)" stroke="${black}" fill="none" stroke-width="4"><path d="M-83-65H83"/>
    ${repeat(2, (i) => `<g transform="translate(${i ? 78 : -78} 0)"><path d="M-45 27L0-65 45 27"/><path fill="${red}" d="M-45 27a45 38 0 0 0 90 0Z"/></g>`)}</g>
    <circle cy="-66" r="14"/>`,
  ),
  edition(
    "Democracy",
    9,
    "#93b3d2",
    black,
    `
    ${repeat(25, (i) => `<circle cx="${((i % 5) - 2) * 43}" cy="${(Math.floor(i / 5) - 2) * 43}" r="18" fill="${i === 12 ? red : i % 2 ? cream : black}"/>`)}`,
  ),
  edition(
    "Death",
    10,
    black,
    cream,
    `
    <circle r="108"/><circle r="99" cx="26" cy="-11" fill="${black}"/>
    <circle r="26" cy="8" fill="${red}"/>`,
  ),
  edition(
    "Friendship",
    11,
    "#efa891",
    black,
    `
    <g stroke-width="23" fill="none" transform="rotate(-38)"><circle cx="-42" r="65" stroke="${black}"/><circle cx="42" r="65" stroke="${cream}"/><path d="M-42 -65a65 65 0 0 1 65 65" stroke="${black}"/></g>`,
  ),
  edition(
    "Privacy",
    12,
    "#62796b",
    cream,
    `
    <path d="M-120 0Q0-146 120 0Q0 146-120 0"/><circle r="63" fill="${black}"/>
    <circle r="18" cy="-12"/><path d="M0-8L-13 36H13Z"/>`,
  ),
  edition(
    "Meaning",
    13,
    red,
    cream,
    `
    ${repeat(8, (i) => `<rect transform="rotate(${i * 8})" x="${-90 + 11 * i}" y="${-90 + 11 * i}" width="${180 - 22 * i}" height="${180 - 22 * i}" fill="none" stroke="${cream}" stroke-width="6"/>`)}`,
  ),
];
