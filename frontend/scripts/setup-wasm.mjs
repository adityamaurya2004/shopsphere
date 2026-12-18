import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");
const srcDir = path.join(rootDir, "node_modules", "@next", "swc-wasm-nodejs");
const destDir = path.join(rootDir, "node_modules", "next", "wasm", "@next", "swc-wasm-nodejs");

if (fs.existsSync(srcDir)) {
  fs.mkdirSync(path.dirname(destDir), { recursive: true });
  fs.cpSync(srcDir, destDir, { recursive: true, force: true });
  console.log("Prepared @next/swc-wasm-nodejs fallback for Next.js.");
}
