// Icons and decorative line work are self contained so reports work offline.
const glyphs = {
  pause: "M8 5v14M16 5v14",
  play: "M6 4v16l13-8Z",
  arrow: "M4 12h16m-7-7 7 7-7 7",
  upRight: "M5 19 19 5M5 5h14v14",
  file: "M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 12h8M8 16h6",
  run: "M3 4h18v16H3zm4 5 3 3-3 3m6 0h4",
  check: "m5 12 4 4 10-10",
  cross: "m6 6 12 12M6 18 18 6",
  open: "M9 4H4v16h16v-5M12 12 21 3M13 3h8v8",
  book: "M12 6Q7 2 2 5v15q5-3 10 1 5-4 10-1V5q-5-3-10 1v15",
  down: "m6 9 6 6 6-6",
  upload: "M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 16V3M6 9l6-6 6 6",
  download: "M3 15v4a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-4M12 3v13m-6-6 6 6 6-6",
  lab: "M9 3h6M10 3v7l-6 10q0 1 1 1h14q1 0 1-1l-6-10V3M7 15h10",
  network: "M2 12a10 10 0 1 0 20 0 10 10 0 1 0-20 0m0 0h20M12 2q-9 10 0 20 9-10 0-20",
  history: "M3 5v5h5M3 10a9 9 0 1 1 1 7M12 7v6l3 2",
  copy: "M9 8h11v13H9zM5 16H3V3h11v2",
};
export const glyph = (name: keyof typeof glyphs, size = 17) =>
  `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="${glyphs[name]}"/></svg>`;

// Two bundles of fine paths fan out from the same crossing on each side.
export function waves() {
  const strokes = Array.from({ length: 54 }, (_, i) => {
    const t = i / 53;
    // Keep the endpoints aligned as the crossing rolls along the curve.
    const curve = (offset: number) =>
      `M-25 ${92 + 322 * t + offset} C${187 + offset} ${34 + 498 * t - offset} ${206 + offset} ${598 - 415 * t + offset} 404 ${465 + 103 * t - offset * 0.55} S615 ${560 + offset} 772 670`;
    const start = curve(0);
    return `<path d="${start}" opacity="${0.18 + 0.65 * t}">
      <animate attributeName="d" dur="12s" repeatCount="indefinite" calcMode="spline"
        keyTimes="0;0.25;0.5;0.75;1"
        keySplines=".33 .52 .66 1;.34 0 .67 .48;.33 .52 .66 1;.34 0 .67 .48"
        values="${start};${curve(44)};${start};${curve(-44)};${start}"/>
    </path>`;
  }).join("");
  return `<svg class="waves" aria-hidden="true" viewBox="0 0 1600 610" preserveAspectRatio="none" fill="none" stroke="currentColor">
 <defs><linearGradient id="ink"><stop stop-color="#244dff"/><stop offset=".5" stop-color="#3459ff" stop-opacity=".76"/><stop offset=".9" stop-color="#658aff" stop-opacity="0"/></linearGradient>
 <g id="stream" stroke="url(#ink)" stroke-width="1.1">${strokes}</g></defs>
 <use href="#stream"/><use href="#stream" transform="translate(1600 -32) scale(-1 1.07)"/>
 </svg>`;
}
