// PNG icons for phones, made from public/brand/app-icon.svg. Run: node scripts/make-icons.mjs
import { mkdirSync } from "node:fs";
import sharp from "sharp";
mkdirSync("public/icons", { recursive: true });
for (const [name, size] of [["icon-192", 192], ["icon-512", 512], ["apple-touch-icon", 180]]) await sharp("public/brand/app-icon.svg", { density: 144 }).resize(size, size).png().toFile(`public/icons/${name}.png`);
