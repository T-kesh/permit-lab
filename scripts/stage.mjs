import { copyFile, mkdir, readdir } from "node:fs/promises";

// Keep runtime paths the same for direct source execution and compiled modules.
for (const directory of ["scripts/deploy-testnet", "examples/payment-account", "examples/regression-demo"]) {
  await mkdir(`dist/${directory}`, { recursive: true });
  for (const name of await readdir(directory)) {
    if (name.endsWith(".test.mjs") || !(name.endsWith(".mjs") || name === "permit.yaml" ||
        (directory === "examples/regression-demo" && ["raised.json", "corrected.json"].includes(name)))) continue;
    await copyFile(`${directory}/${name}`, `dist/${directory}/${name}`);
  }
}
