import fs from "node:fs";
import path from "node:path";

const dir = "dist/assets";
const entry = fs.readdirSync(dir).find((name) => /^index-.*\.js$/.test(name));
if (!entry) {
  console.error("Entrée introuvable dans dist/assets");
  process.exit(1);
}
const source = fs.readFileSync(path.join(dir, entry), "utf8");
const staticDocx = /from\s*["']\.\/vendor-docx/.test(source);
const staticJszip = /from\s*["']\.\/vendor-jszip/.test(source);
const dynamicDocx = /import\(["']\.\/vendor-docx/.test(source);
const dynamicJszip = /import\(["']\.\/vendor-jszip/.test(source);
console.log(JSON.stringify({ entry, staticDocx, staticJszip, dynamicDocx, dynamicJszip }, null, 2));
if (staticDocx || staticJszip) process.exit(1);
