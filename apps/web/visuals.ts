// Icons and decorative line work are self contained so reports work offline.
const glyphs = {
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

// Code 39, limited to the hexadecimal prefix printed below the bars.
// Each 9-bit pattern alternates bars and spaces, with set bits twice as wide.
export function barcodePath(prefix: string) {
  const hex = [
    0x034, 0x121, 0x061, 0x160, 0x031, 0x130, 0x070, 0x025, 0x124, 0x064, 0x109, 0x049, 0x148,
    0x019, 0x118, 0x058,
  ];
  const star = 0x094;
  const symbols = [star, ...Array.from(prefix, (digit) => hex[Number.parseInt(digit, 16)]), star];
  let x = 0;
  let bars = "";
  for (const pattern of symbols) {
    for (let bit = 8; bit >= 0; bit--) {
      const width = pattern & (1 << bit) ? 2 : 1;
      if (bit % 2 === 0) bars += `M${x} 0h${width}v24h-${width}Z`;
      x += width;
    }
    x++;
  }
  return { width: x - 1, bars };
}
export function reportBarcode(prefix: string) {
  const { width, bars } = barcodePath(prefix);
  return `<svg class="barcode" aria-hidden="true" viewBox="0 0 ${width} 24"><path d="${bars}" fill="currentColor"/></svg>`;
}
