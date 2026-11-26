import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { resolve } from "node:path";

const candidates = [
  resolve("node_modules/pdfjs-dist/build/pdf.worker.min.mjs"),
  resolve("node_modules/pdfjs-dist/build/pdf.worker.mjs"),
];
const source = candidates.find((candidate) => existsSync(candidate));
const target = resolve("public/pdf.worker.min.mjs");

if (!source) {
  console.warn("[VivaCheck] PDF.js worker was not found. Run `npm install` again to prepare PDF uploads.");
  process.exit(0);
}

mkdirSync(resolve("public"), { recursive: true });
copyFileSync(source, target);
console.log("[VivaCheck] PDF.js worker copied to public/pdf.worker.min.mjs");
