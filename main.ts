// Astral Age Sprint — make.fun entrypoint (Node 22, standard library only).
//
// The video itself (video.mp4) and its judge sheet (keyframes.jpg) are made
// before entry by render.mjs, which drives ffmpeg on the builder's machine:
// every frame and every second of audio is generated procedurally by ffmpeg
// filters (gradients, noise, geq masks, drawtext, aevalsrc pads) — no
// borrowed footage, art, music, logos or characters anywhere.
//
// This program is what make.fun runs in its sandbox: it hands in the sheet
// by copying keyframes.jpg to /output/entry.png and printing that path.

import { copyFileSync, existsSync, mkdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const sheet = join(root, "keyframes.jpg");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";
const out = join(outDir, "entry.png");

if (!existsSync(sheet)) {
  throw new Error(`keyframes.jpg not found next to main.ts (${sheet})`);
}
// The gate refuses a sheet over 1 MiB (1,048,576 bytes) or over 1024 px on
// a side; fail loudly here instead of handing in a sheet that cannot win.
const { size } = statSync(sheet);
if (size > 1_048_576) {
  throw new Error(`keyframes.jpg is ${size} bytes, over the 1 MiB gate`);
}
mkdirSync(outDir, { recursive: true });
copyFileSync(sheet, out);
console.log(out);
