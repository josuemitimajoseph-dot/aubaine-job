#!/usr/bin/env node
/**
 * Contrôle anti-tics d'écriture IA pour les documents AUBAINE JOB.
 *
 * Usage :
 *   node scripts/check-ai-writing.mjs [--fix] [--strict] [--json] <fichiers…>
 *
 * Fichiers acceptés : .txt, .md, .html/.htm, .docx (lecture seule).
 * --fix nettoie les tics sûrs dans les fichiers texte (pas les .docx).
 * --strict renvoie le code de sortie 1 si des tics subsistent.
 */
import { readFile, writeFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
import { detectAiWriting, rewriteAiWriting } from "../src/lib/ai-writing.ts";

const args = process.argv.slice(2);
const flags = new Set(args.filter((arg) => arg.startsWith("--")));
const files = args.filter((arg) => !arg.startsWith("--"));
const shouldFix = flags.has("--fix");
const strict = flags.has("--strict");
const asJson = flags.has("--json");

if (!files.length) {
  console.error("Usage : node scripts/check-ai-writing.mjs [--fix] [--strict] [--json] <fichiers…>");
  process.exit(2);
}

function decodeXml(value) {
  return value
    .replace(/<w:tab\s*\/>/g, "\t")
    .replace(/<w:br\s*\/>/g, "\n")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&amp;/g, "&")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

async function readDocument(path) {
  const extension = extname(path).toLowerCase();
  if (extension === ".docx") {
    const { default: JSZip } = await import("jszip");
    const zip = await JSZip.loadAsync(await readFile(path));
    const entry = zip.file("word/document.xml");
    if (!entry) throw new Error("document.xml introuvable dans le .docx");
    return { text: decodeXml(await entry.async("string")), fixable: false };
  }
  const raw = await readFile(path, "utf8");
  if (extension === ".html" || extension === ".htm") {
    const text = raw
      .replace(/<script[\s\S]*?<\/script>/gi, " ")
      .replace(/<style[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/[ \t]+/g, " ")
      .replace(/\n\s*\n+/g, "\n")
      .trim();
    return { text, fixable: false };
  }
  return { text: raw, fixable: true };
}

const LEVEL_LABELS = {
  clean: "AUCUN TIC",
  light: "LÉGER",
  moderate: "À CORRIGER",
  strong: "MARQUÉ",
};

const results = [];
let hasFindings = false;
let totalReplacements = 0;

for (const file of files) {
  const path = resolve(file);
  try {
    const document = await readDocument(path);
    let report = detectAiWriting(document.text, { markdown: [".md", ".markdown"].includes(extname(path).toLowerCase()) });
    let replacements = 0;
    if (shouldFix && document.fixable && report.findings.length) {
      const rewritten = rewriteAiWriting(document.text);
      if (rewritten.changed) {
        await writeFile(path, rewritten.text, "utf8");
        replacements = rewritten.replacements;
        totalReplacements += replacements;
        report = rewritten.report;
      }
    }
    if (report.findings.length) hasFindings = true;
    results.push({ file, level: report.level, score: report.score, words: report.words, replacements, findings: report.findings });
  } catch (error) {
    results.push({ file, error: error instanceof Error ? error.message : String(error) });
    hasFindings = true;
  }
}

if (asJson) {
  console.log(JSON.stringify({ files: results, totalReplacements }, null, 2));
} else {
  for (const result of results) {
    if (result.error) {
      console.log(`✗ ${result.file} : ${result.error}`);
      continue;
    }
    const label = LEVEL_LABELS[result.level] ?? result.level;
    const fixed = result.replacements ? ` · ${result.replacements} remplacement(s) appliqué(s)` : "";
    console.log(`${result.level === "clean" ? "✓" : "!"} ${result.file} — ${label} (score ${result.score}/100, ${result.words} mots)${fixed}`);
    for (const finding of result.findings.slice(0, 12)) {
      console.log(`   • [${finding.category}/${finding.severity}] « ${finding.match.slice(0, 70)} » — ${finding.message}`);
    }
    if (result.findings.length > 12) console.log(`   … ${result.findings.length - 12} autre(s) tic(s).`);
  }
  if (shouldFix) console.log(`\n${totalReplacements} remplacement(s) effectué(s) au total.`);
}

if (strict && hasFindings) process.exit(1);
