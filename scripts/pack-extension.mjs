import fs from "node:fs";
import path from "node:path";
import JSZip from "jszip";

const sourceDir = "extension";
const output = path.join("public", "aubaine-job-extension.zip");
const rootName = "aubaine-job-extension";
const excluded = /(\.test\.[cm]?[jt]sx?$|\.map$|^\.DS_Store$)/i;

const zip = new JSZip();
let count = 0;

function addDirectory(dir, relative = "") {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
    const absolute = path.join(dir, entry.name);
    const rel = relative ? `${relative}/${entry.name}` : entry.name;
    if (excluded.test(entry.name)) continue;
    if (entry.isDirectory()) {
      addDirectory(absolute, rel);
    } else if (entry.isFile()) {
      zip.file(`${rootName}/${rel}`, fs.readFileSync(absolute), { binary: true });
      count += 1;
    }
  }
}

addDirectory(sourceDir);
const buffer = await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE", compressionOptions: { level: 9 } });
fs.mkdirSync(path.dirname(output), { recursive: true });
fs.writeFileSync(output, buffer);
console.log(`${output} : ${count} fichiers, ${buffer.length} octets`);
