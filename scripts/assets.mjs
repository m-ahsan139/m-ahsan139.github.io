// Copies the fonts and the text reader out of node_modules, so the site needs no outside servers.
import fs from "node:fs"; import path from "node:path";
const NM = "node_modules", out = "public";
const NAMES = { "pt-sans": "PT Sans", "eb-garamond": "EB Garamond", "source-sans-3": "Source Sans 3" };
fs.rmSync(`${out}/fonts`, { recursive: true, force: true }); fs.mkdirSync(`${out}/fonts`, { recursive: true }); fs.mkdirSync(`${out}/ocr`, { recursive: true });
const faces = [];
for (const id of fs.readdirSync(`${NM}/@fontsource`)) {
  const urdu = /urdu|arabic/.test(id), files = fs.readdirSync(`${NM}/@fontsource/${id}/files`);
  const name = NAMES[id] ?? id.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");
  for (const [w, s] of [[400, "normal"], [600, "normal"], [700, "normal"], [900, "normal"], [400, "italic"], [700, "italic"]]) {
    if (urdu && s === "italic") continue;
    const f = `${id}-${urdu ? "arabic" : "latin"}-${w}-${s}.woff2`;
    if (!files.includes(f)) continue;
    fs.copyFileSync(path.join(NM, "@fontsource", id, "files", f), `${out}/fonts/${f}`);
    faces.push({ name, w, s, f, ...(urdu ? { ur: 1 } : {}) });
  }
}
fs.writeFileSync("src/faces.json", JSON.stringify(faces));
for (const f of ["tesseract-core-lstm", "tesseract-core-simd-lstm", "tesseract-core-relaxedsimd-lstm"]) fs.copyFileSync(`${NM}/tesseract.js-core/${f}.wasm.js`, `${out}/ocr/${f}.wasm.js`);
fs.copyFileSync(`${NM}/tesseract.js/dist/worker.min.js`, `${out}/ocr/worker.min.js`);
for (const l of ["eng", "urd"]) fs.copyFileSync(`${NM}/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, `${out}/ocr/${l}.traineddata.gz`);
console.log(faces.length, "font files ready");
