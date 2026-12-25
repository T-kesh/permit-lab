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

// The viewBox matches the native artwork. The orbit disappears behind the sphere.
export function threshold(allowed: boolean) {
  // In orbit coordinates (290,33) is where the track meets the stone ring.
  const approach = "M-120 -68 A325 73 0 1 0 290 33";
  const through = `${approach} A325 73 0 0 0 120 -68`;
  const path = allowed ? through : approach;
  const barrier = [-1, 1]
    .map((side) => {
      const closed = side * 20;
      const open = side * 40;
      return `<g transform="translate(0 ${closed})">
      ${allowed ? `<animateTransform attributeName="transform" type="translate" values="0 ${closed};0 ${closed};0 ${open};0 ${open};0 ${closed};0 ${closed}" keyTimes="0;.53;.62;.78;.88;1" dur="6s" begin="-2.4s" repeatCount="indefinite"/>` : ""}
      <path d="M0 -20V20" stroke="#372016" stroke-width="10"/>
      <path d="M0 -20V20" stroke="#ff621c" stroke-width="7"/>
      <path d="M0 -20V20" stroke="#ffeabe" stroke-width="3"/>
    </g>`;
    })
    .join("");
  const embers = Array.from({ length: 54 }, (_, i) => {
    const x = 970 + ((i * 139) % 970);
    const y = 400 + ((i * 73) % 420);
    const duration = 6 + (i % 7);
    return `<circle cx="${x}" cy="${y}" r="${1 + (i % 3) * 0.55}" fill="${i % 3 ? "#ffd9a0" : "#ff4d00"}">
      <animateTransform attributeName="transform" type="translate" values="0 0; ${42 + i} -208" dur="${duration}s" begin="-${i}s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;.95;0" dur="${duration}s" begin="-${i}s" repeatCount="indefinite"/>
    </circle>`;
  }).join("");
  return `<svg class="orbit" viewBox="0 0 1942 809" aria-hidden="true">
   <defs>
    <radialGradient id="particle"><stop stop-color="white"/><stop offset=".18" stop-color="#fff3b6"/><stop offset=".35" stop-color="#ff711c"/><stop offset="1" stop-color="#ff5c05" stop-opacity="0"/></radialGradient>
   </defs>
   ${embers}
   <g transform="translate(1473 431) rotate(-20)">
    <path d="${through}" stroke="#ff5714" stroke-width="2" opacity=".72" fill="none"/>
    <path d="${through}" stroke="#fff1b3" stroke-width="1" fill="none"/>
    <g class="gate" transform="translate(290 33) rotate(-24)">
     ${barrier}
     ${
       allowed
         ? ""
         : `<circle stroke="#ffdeb1" stroke-width="3" opacity="0" fill="none">
      <animate attributeName="r" values="0;0;60;60" keyTimes="0;.65;.82;1" dur="6s" begin="-2.4s" repeatCount="indefinite"/>
      <animate attributeName="opacity" values="0;0;1;0;0" keyTimes="0;.65;.66;.82;1" dur="6s" begin="-2.4s" repeatCount="indefinite"/>
     </circle>`
     }
    </g>
    <g class="payment">
     <circle r="30" fill="url(#particle)"/><circle r="6" fill="white"/>
     <animateMotion dur="6s" path="${path}" repeatCount="indefinite" begin="-2.4s" calcMode="linear" keyPoints="0;1;1" keyTimes="0;${allowed ? 0.91 : 0.66};1"/>
     <animate attributeName="opacity" values="0;1;1;0;0" keyTimes="0;.06;${allowed ? 0.86 : 0.72};${allowed ? 0.94 : 0.83};1" dur="6s" begin="-2.4s" repeatCount="indefinite"/>
    </g>
   </g>
  </svg>`;
}
