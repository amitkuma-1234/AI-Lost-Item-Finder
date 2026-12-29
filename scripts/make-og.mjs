// Preview picture for shared links. Run: node scripts/make-og.mjs
import sharp from "sharp";
const bg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630"><defs><radialGradient id="g" cx=".3" cy=".4" r=".8"><stop stop-color="#1a2680"/><stop offset="1" stop-color="#03040f"/></radialGradient></defs><rect width="1200" height="630" fill="url(#g)"/><g fill="none" stroke="#25d8ff" stroke-opacity=".16" stroke-width="2"><circle cx="300" cy="315" r="230"/><circle cx="300" cy="315" r="330"/><circle cx="300" cy="315" r="430"/></g></svg>`;
const part = (f, width) => sharp(`public/brand/${f}.svg`, { density: 200 }).resize({ width }).png().toBuffer();
const mark = await part("icon", 420), word = await part("wordmark", 560), h = (await sharp(word).metadata()).height, mh = (await sharp(mark).metadata()).height;
await sharp(Buffer.from(bg)).composite([{ input: mark, left: 90, top: Math.round(315 - mh / 2) }, { input: word, left: 560, top: Math.round(315 - h / 2) }]).png({ palette: true }).toFile("src/app/opengraph-image.png");
