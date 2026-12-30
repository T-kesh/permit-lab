import { type Report, verifyReport } from "../../packages/evidence/index.ts";
import { barcodePath } from "./visuals.ts";

function amount(s: string) {
  const n = s.padStart(8, "0");
  return `${n.slice(0, -7)}.${n.slice(-7)}`.replace(/0+$/, "").replace(/\.$/, "");
}

// Draw an allowlisted summary instead of taking a screenshot of the user's tab.
// No URLs, addresses, signer material, timestamps or full evidence are embedded.
export async function saveReceipt(input: Report, signal?: AbortSignal): Promise<void> {
  const r = await verifyReport(JSON.stringify(input));
  if (
    r.origin !== "local" ||
    r.results.length > 8 ||
    r.results.some((x) => x.verdict !== "PASS" && x.verdict !== "FAIL")
  )
    throw new Error("Incomplete test");
  await document.fonts.ready;
  signal?.throwIfAborted();
  const n = r.results.length;
  const canvas = document.createElement("canvas");
  const width = 760,
    height = 610 + n * 53;
  canvas.width = width * 2;
  canvas.height = height * 2;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas unavailable");
  ctx.scale(2, 2);
  const ink = "#29221c",
    muted = "#6b594b",
    red = "#bc1e34",
    green = "#06734b",
    accent = "#d63800";
  const print = (
    text: string,
    x: number,
    y: number,
    size = 23,
    weight = 500,
    align: CanvasTextAlign = "left",
    color = ink,
    mono = true,
  ) => {
    ctx.fillStyle = color;
    ctx.font = `${weight} ${size}px ${mono ? "GeistMono,monospace" : "Geist,Arial,sans-serif"}`;
    ctx.textAlign = align;
    ctx.fillText(text, x, y);
  };
  const line = (y: number) => {
    ctx.fillStyle = "#b7a28e";
    for (let x = 80; x < 680; x += 11) ctx.fillRect(x, y, 6, 1.5);
  };
  ctx.fillStyle = "#f3e4d3";
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = "#fffcf7";
  ctx.fillRect(46, 42, 668, height - 92);
  ctx.beginPath();
  for (let x = 46; x < 714; x += 16) {
    ctx.moveTo(x, height - 51);
    ctx.lineTo(x + 8, height - 43);
    ctx.lineTo(x + 16, height - 51);
  }
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(46, 42, 668, 10);
  print("PermitLab", 80, 114, 41, 750, "left", ink, false);
  print("LOCAL SOROBAN", 678, 111, 21, 600, "right", accent);
  print("Signed spending test  /  Test asset in XLM units", 80, 158, 19, 500, "left", muted);
  line(185);
  const pair = (label: string, value: string, y: number) => {
    print(label, 80, y);
    print(value, 678, y, 24, 650, "right");
  };
  pair("Expected budget", `${amount(r.spec.limit)} XLM`, 230);
  pair("Wallet limit", `${amount(r.fixtureLimit)} XLM`, 273);
  line(301);
  print("PAYMENT", 80, 341, 20, 550, "left", muted);
  print("EXPECTED", 463, 341, 20, 550, "right", muted);
  print("ACTUAL", 678, 341, 20, 550, "right", muted);
  r.results.forEach((entry, i) => {
    const y = 390 + i * 53;
    const bad = entry.verdict === "FAIL";
    if (bad) {
      ctx.fillStyle = "#ffece3";
      ctx.fillRect(68, y - 32, 624, 48);
    }
    print(amount(r.run.steps[i].amount), 80, y);
    print(entry.expected.toUpperCase(), 463, y, 23, 500, "right");
    print(r.run.steps[i].observed.toUpperCase(), 678, y, 23, 650, "right", bad ? red : ink);
  });
  const end = 371 + n * 53;
  line(end);
  pair("Total spent", `${amount(r.run.steps[n - 1].after.spent)} XLM`, end + 45);
  const passed = r.results.filter((x) => x.verdict === "PASS").length;
  print(`${passed} of ${n} checks passed`, 80, end + 85, 21);
  const prefix = r.hash.slice(0, 8);
  ctx.save();
  ctx.translate(80, end + 107);
  ctx.scale(2, 1.3);
  ctx.fillStyle = ink;
  ctx.fill(new Path2D(barcodePath(prefix).bars));
  ctx.restore();
  print(`REPORT ${prefix.toUpperCase()}`, 80, end + 165, 18, 500, "left", muted);
  const color = passed === n ? green : red;
  ctx.translate(580, end + 125);
  ctx.rotate(-0.085);
  ctx.strokeStyle = color;
  ctx.lineWidth = 3;
  ctx.strokeRect(-92, -39, 184, 78);
  ctx.strokeRect(-86, -33, 172, 66);
  print(passed === n ? "PASS" : "FAIL", 0, 16, 47, 800, "center", color);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/png"));
  signal?.throwIfAborted();
  if (!blob) throw new Error("Receipt encoding failed");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = `permitlab-receipt-${prefix}.png`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}
