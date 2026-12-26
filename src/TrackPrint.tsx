import "./track.css";
export default function TrackPrint() {
  const bend = (r: number) =>
    `M800 ${220 - r} H224 A${r} ${r} 0 0 0 224 ${220 + r} H800`;
  return (
    <svg className="racePrint" viewBox="0 0 700 440" aria-hidden="true">
      <defs>
        <pattern
          id="raceCheck"
          width="16"
          height="16"
          patternUnits="userSpaceOnUse"
        >
          <rect width="16" height="16" fill="#fff5df" />
          <path d="M0 0h8v8H0zM8 8h8v8H8z" fill="#181615" />
        </pattern>
      </defs>
      <g fill="none">
        <path d={bend(129)} stroke="#c82b28" strokeWidth="160" />
        {Array.from({ length: 6 }, (_, k) => (
          <path
            key={k}
            d={bend(49 + 32 * k)}
            stroke="#fff5df"
            strokeWidth={k === 0 || k === 5 ? 3 : 1.6}
          />
        ))}
      </g>
      <rect x="544" y="269" width="32" height="160" fill="url(#raceCheck)" />
      {[322, 455, 382, 496, 354].map((x, k) => (
        <g key={k} transform={`translate(0 ${285 + 32 * k})`} fill="#fff5df">
          <text
            x="225"
            y="8"
            fontFamily="var(--serif)"
            fontSize="25"
            fontWeight="600"
          >
            {k + 1}
          </text>
          <g transform={`translate(${x} 0)`}>
            <g
              className="trackRunner"
              style={{ transitionDuration: 860 - k * 76 + "ms" }}
            >
              <path d="M-86 -4h61v2h-61zM-58 3h37v2h-37z" fillOpacity=".75" />
              <path d="M-4 -12h8v8h-8zM4 -4h8v8H4zM-12 4h24v8h-24z" />
            </g>
          </g>
        </g>
      ))}
    </svg>
  );
}
