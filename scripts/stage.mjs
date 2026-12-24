import { copyFile, mkdir, readdir } from "node:fs/promises";

// Keep runtime paths the same for direct source execution and compiled modules.
for (const directory of ["scripts/deploy-testnet", "examples/payment-account"]) {
  await mkdir(`dist/${directory}`, { recursive: true });
  for (const name of await readdir(directory)) {
    if (name.endsWith(".test.mjs") || !(name.endsWith(".mjs") || name === "permit.yaml")) continue;
    await copyFile(`${directory}/${name}`, `dist/${directory}/${name}`);
  }
}
