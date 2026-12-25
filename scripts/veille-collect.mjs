#!/usr/bin/env node
/**
 * Veille automatique des offres d'emploi en RD Congo (GitHub Actions).
 *
 * Interroge les sources publiques (ReliefWeb, Emploi.cd, Humanitaires Jobs), calcule un
 * score indicatif à partir du profil Data / DHIS2 / suivi-évaluation, puis produit un JSON
 * importable dans AUBAINE JOB (format `aubaine-veille-emploi/v1`).
 *
 * Aucune candidature n'est envoyée et aucune donnée personnelle n'est transmise aux sites :
 * seules des pages publiques sont lues.
 *
 * Usage : node scripts/veille-collect.mjs [--out veille-rdc.json] [--min-points 0]
 */
import { writeFile } from "node:fs/promises";
import { basename } from "node:path";

const args = process.argv.slice(2);
const argValue = (name, fallback) => {
  const index = args.indexOf(name);
  return index >= 0 && args[index + 1] ? args[index + 1] : fallback;
};
const OUT = argValue("--out", "veille-rdc.json");
const MIN_POINTS = Number(argValue("--min-points", "0")) || 0;

const USER_AGENT =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36";
const FETCH_TIMEOUT_MS = 20_000;

const DRC_CITIES = [
  "kinshasa", "lubumbashi", "goma", "bukavu", "bunia", "butembo", "kolwezi", "mbuji-mayi",
  "kananga", "kisangani", "matadi", "uvira", "beni", "kikwit", "tshikapa", "boma", "kindu",
  "isiro", "gemena", "kalemie", "mbandaka", "kiwanja", "rutshuru", "walikale", "shabunda",
];
const CITY_LABELS = { bukavu: "Bukavu", goma: "Goma", bunia: "Bunia", kinshasa: "Kinshasa", lubumbashi: "Lubumbashi", butembo: "Butembo", uvira: "Uvira", beni: "Beni" };

const STRONG_KEYWORDS = [
  "data manager", "gestionnaire de donnees", "gestionnaire de base de donnees", "data analyst",
  "analyste de donnees", "analyste donnees", "database", "base de donnees", "bases de donnees",
  "dhis2", "kobotoolbox", "odk", "power bi", "powerbi", "sql", "qgis", "sig", "cartographie",
  "geospatial", "gis", "systeme d'information", "systemes d'information", "information systems",
  "information system", "sante numerique", "digital health", "data quality", "qualite des donnees",
  "tableau de bord", "tableaux de bord", "dashboard", "dashboards", "suivi-evaluation",
  "suivi et evaluation", "monitoring and evaluation", "meal", "indicateurs", "reporting",
];
const BROAD_KEYWORDS = [
  "data", "donnees", "evaluation", "suivi", "monitoring", "rapport", "formation", "support",
  "informatique", "statistique", "enquete", "sante", "humanitaire",
];
const EXCLUDED_KEYWORDS = [
  "directeur", "director", "chef de mission", "country director", "p-4", "p-5", "p-3",
  "senior manager", "senior expert", "consultant international", "expatrie", "expatriate",
  "head of", "chief", "president", "program manager", "project manager", "grants manager",
  "finance manager", "brazzaville", "republique du congo", "german", "deutsch", "allemagne",
  "reinforcement learning", "formations gratuites", "appel a candidatures pour des formations",
];

const normalize = (value) =>
  String(value ?? "").toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const entity = (value) =>
  String(value).replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi, (match, code) => {
    const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
    if (named[code.toLowerCase()]) return named[code.toLowerCase()];
    if (code.startsWith("#")) {
      const number = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
      return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff) ? String.fromCodePoint(number) : "";
    }
    return match;
  });

const field = (item, tag) =>
  entity(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"))?.[1] ?? "")
    .replace(/^<!\[CDATA\[|\]\]>$/g, "").trim();
const plainText = (value) => entity(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
const isoDate = (value) => {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
};

function cityFromEmploiCdSlug(url) {
  const slug = url.split("/").filter(Boolean).pop() ?? "";
  for (const city of DRC_CITIES) {
    if (slug.includes(city)) return CITY_LABELS[city] ?? city.replace(/(^|-)([a-z])/g, (_m, _s, l) => ` ${l.toUpperCase()}`).trim();
  }
  if (/rdc|republique-democratique-du-congo|congo/i.test(url)) return "RD Congo";
  return "";
}

const EMPLOI_CD_PATTERN = /^https:\/\/www\.emploi\.cd\/offre-emploi-[a-z0-9-]+/i;

function parseReliefWebFeed(xml, today) {
  if (!/<rss\b/i.test(xml) || !/<channel>/i.test(xml)) throw new Error("Flux ReliefWeb non reconnu.");
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, 40).flatMap((item) => {
    const url = field(item, "link");
    const title = plainText(field(item, "title")).slice(0, 180);
    if (!title || !/^https:\/\/reliefweb\.int\/job\/[0-9]+(?:\/|$)/i.test(url)) return [];
    const description = field(item, "description");
    const organization = plainText(description.match(/Organization:\s*([^<]+)/i)?.[1] ?? "").slice(0, 120);
    const location = plainText(description.match(/Countr(?:y|ies):\s*([^<]+)/i)?.[1] ?? "").slice(0, 180);
    const closing = plainText(description.match(/Closing date:\s*([^<]+)/i)?.[1] ?? "");
    const closingParts = closing.match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/);
    const months = "jan feb mar apr may jun jul aug sep oct nov dec".split(" ");
    const month = closingParts ? months.indexOf(closingParts[2].toLowerCase()) + 1 : 0;
    const closingAt = closingParts && month
      ? `${closingParts[3]}-${String(month).padStart(2, "0")}-${closingParts[1].padStart(2, "0")}` : "";
    if (closingAt && closingAt < today) return [];
    return [{
      title, url, organization, location,
      publishedAt: isoDate(field(item, "pubDate")),
      closingAt,
      summary: plainText(description).slice(0, 900),
      source: "ReliefWeb",
    }];
  });
}

function parseEmploiCdFeed(xml) {
  if (!/<rss\b/i.test(xml) || !/<channel>/i.test(xml)) throw new Error("Flux Emploi.cd non reconnu.");
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, 25).flatMap((item) => {
    const url = field(item, "link").split("?")[0];
    const title = plainText(field(item, "title")).slice(0, 180);
    if (!title || !EMPLOI_CD_PATTERN.test(url)) return [];
    return [{
      title, url, organization: "", location: cityFromEmploiCdSlug(url),
      publishedAt: isoDate(field(item, "pubDate")), closingAt: "",
      summary: plainText(field(item, "description")).slice(0, 900),
      source: "Emploi.cd",
    }];
  });
}

function parseEmploiCdSearchPage(html) {
  if (!/card-job/i.test(html)) throw new Error("Page Emploi.cd non reconnue.");
  const blocks = html.split(/<div class="card card-job/i).slice(1, 24);
  return blocks.flatMap((block) => {
    const url = (block.match(/data-href="(https:\/\/www\.emploi\.cd\/offre-emploi-[^"]+)"/i)?.[1] ?? "").split("?")[0];
    const title = plainText(block.match(/<h3>[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 180);
    if (!title || !EMPLOI_CD_PATTERN.test(url)) return [];
    const organization = plainText(block.match(/class="[^"]*card-job-company[^"]*"[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 120);
    const location = plainText(block.match(/Région de\s*:\s*<strong>([\s\S]*?)<\/strong>/i)?.[1] ?? "") || cityFromEmploiCdSlug(url);
    const summary = plainText(block.match(/class="card-job-description"[\s\S]*?<p>([\s\S]*?)<\/p>/i)?.[1] ?? "");
    const tags = plainText(block.match(/Compétences clés\s*:\s*<strong>([\s\S]*?)<\/strong>/i)?.[1] ?? "");
    return [{
      title, url, organization, location: location.slice(0, 180),
      publishedAt: block.match(/<time datetime="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? "", closingAt: "",
      summary: [summary, tags ? `Compétences clés : ${tags}` : ""].filter(Boolean).join(" ").slice(0, 900),
      source: "Emploi.cd",
    }];
  });
}

function parseHumanitaireJobsPage(html) {
  const articles = html.match(/<article class="job"[\s\S]*?<\/article>/gi) ?? [];
  const jobs = articles.flatMap((article) => {
    const href = article.match(/href="(\/fr\/offre\/[^"]+)"/i)?.[1] ?? "";
    const title = plainText(article.match(/<h3[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 180);
    if (!href || !title) return [];
    const organization = plainText(article.match(/class="job-org"[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 120);
    const tags = plainText(article.match(/<div class="tags">([\s\S]*?)<\/div>/i)?.[1] ?? "");
    return [{
      title, url: `https://humanitairejobs.org${href}`, organization, location: "RD Congo",
      publishedAt: article.match(/data-posted="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? "", closingAt: "",
      summary: tags.slice(0, 900), source: "Humanitaires Jobs",
    }];
  });
  const unique = [...new Map(jobs.map((job) => [job.url, job])).values()];
  if (unique.length) return unique;
  // Repli : liste JSON-LD ItemList.
  const scripts = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  for (const script of scripts) {
    if (!/ItemList/i.test(script)) continue;
    try {
      const data = JSON.parse(script);
      const graph = Array.isArray(data["@graph"]) ? data["@graph"] : [data];
      for (const node of graph) {
        const list = node?.itemListElement;
        if (!Array.isArray(list)) continue;
        const fromList = list.flatMap((entry) => {
          if (typeof entry?.url !== "string" || typeof entry?.name !== "string") return [];
          if (!/^https:\/\/humanitairejobs\.org\/fr\/offre\//i.test(entry.url)) return [];
          const parts = entry.name.split(/\s+[–-]\s+/);
          const organization = parts.length > 1 ? parts.pop() ?? "" : "";
          return [{ title: parts.join(" – ").slice(0, 180), url: entry.url, organization: organization.slice(0, 120), location: "RD Congo", publishedAt: "", closingAt: "", summary: "", source: "Humanitaires Jobs" }];
        });
        if (fromList.length) return fromList;
      }
    } catch {
      // Bloc JSON-LD invalide : le HTML ci-dessus suffit.
    }
  }
  return [];
}

function scoreOffer(job) {
  const haystack = normalize(`${job.title} ${job.organization} ${job.location} ${job.summary}`);
  let points = 0;
  let strongHits = 0;
  for (const keyword of STRONG_KEYWORDS) {
    if (haystack.includes(keyword) && strongHits < 5) {
      points += 3;
      strongHits += 1;
    }
  }
  let broadHits = 0;
  for (const keyword of BROAD_KEYWORDS) {
    if (haystack.includes(keyword) && broadHits < 4) {
      points += 1;
      broadHits += 1;
    }
  }
  const exclusion = EXCLUDED_KEYWORDS.find((keyword) => haystack.includes(keyword));
  if (exclusion) points -= 6;
  const locationText = normalize(`${job.location} ${job.title}`);
  const city = DRC_CITIES.find((name) => locationText.includes(name));
  if (city) points += 3;
  else if (/rdc|rd congo|democratic republic|republique democratique/i.test(locationText)) points += 2;
  return Math.max(0, Math.min(25, points));
}

const today = new Date().toISOString().slice(0, 10);
const sources = [
  { url: "https://humanitairejobs.org/fr/pays/rd-congo/", parse: parseHumanitaireJobsPage },
  { url: "https://reliefweb.int/jobs/rss.xml?search=Democratic%20Republic%20of%20the%20Congo", parse: (content) => parseReliefWebFeed(content, today) },
  { url: "https://reliefweb.int/jobs/rss.xml?search=Data%20manager%20Congo", parse: (content) => parseReliefWebFeed(content, today) },
  { url: "https://reliefweb.int/jobs/rss.xml?search=Bukavu", parse: (content) => parseReliefWebFeed(content, today) },
  { url: "https://www.emploi.cd/rss.xml", parse: parseEmploiCdFeed },
  { url: "https://www.emploi.cd/recherche-jobs-congo-rdc?keywords=data", parse: parseEmploiCdSearchPage },
];

const collected = [];
const report = [];
for (const source of sources) {
  try {
    const response = await fetch(source.url, {
      headers: {
        accept: "application/rss+xml, application/xml;q=0.9, text/html;q=0.8, */*;q=0.7",
        "user-agent": USER_AGENT,
        "accept-language": "fr-FR,fr;q=0.9,en;q=0.8",
      },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      redirect: "follow",
    });
    if (!response.ok) {
      report.push(`${source.url} → HTTP ${response.status} (ignoré)`);
      continue;
    }
    const content = await response.text();
    if (content.length > 1_500_000 || content.length < 200) {
      report.push(`${source.url} → réponse vide ou trop volumineuse (ignorée)`);
      continue;
    }
    const jobs = source.parse(content);
    collected.push(...jobs);
    report.push(`${source.url} → ${jobs.length} offre(s)`);
  } catch (error) {
    report.push(`${source.url} → échec : ${error instanceof Error ? error.message : String(error)}`);
  }
}

const unique = [...new Map(collected.map((job) => [job.url, job])).values()];
const offers = unique
  .map((job) => {
    const points = scoreOffer(job);
    const locationText = normalize(`${job.location} ${job.title}`);
    const city = DRC_CITIES.find((name) => locationText.includes(name));
    return {
      title: job.title.trim(),
      url: job.url,
      source: job.source,
      location: (job.location || (city ? CITY_LABELS[city] ?? city : "RD Congo")).trim(),
      points,
      discoveredAt: job.publishedAt ? `${job.publishedAt}T00:00:00.000Z` : new Date().toISOString(),
    };
  })
  .filter((offer) => offer.title.length >= 8 && /^https:\/\//i.test(offer.url) && offer.points >= MIN_POINTS)
  .sort((a, b) => b.points - a.points || b.discoveredAt.localeCompare(a.discoveredAt))
  .slice(0, 120);

console.log("Sources interrogées :");
for (const line of report) console.log(`  - ${line}`);

if (!offers.length) {
  console.error("Aucune offre collectée : les sources sont peut-être momentanément indisponibles.");
  process.exit(1);
}

const payload = {
  format: "aubaine-veille-emploi/v1",
  exportedAt: new Date().toISOString(),
  count: offers.length,
  offers,
};
await writeFile(OUT, JSON.stringify(payload, null, 2) + "\n", "utf8");

console.log(`\n${offers.length} offre(s) exportée(s) → ${OUT}`);
for (const offer of offers.slice(0, 12)) {
  console.log(`  [${String(offer.points).padStart(2, "0")}] ${offer.source} · ${offer.title} (${offer.location})`);
}
console.log("Aucune candidature envoyée. Importez le fichier JSON dans AUBAINE JOB (Recherche → Importer une veille).");

if (process.env.GITHUB_STEP_SUMMARY) {
  const { appendFile } = await import("node:fs/promises");
  const lines = [
    `## Veille emplois RDC — ${today}`,
    "",
    `**${offers.length} offre(s)** collectée(s) dans \`${basename(OUT)}\` (artifact du workflow).`,
    "",
    "| Score | Source | Poste | Lieu |",
    "|---:|---|---|---|",
    ...offers.slice(0, 20).map((offer) => `| ${offer.points} | ${offer.source} | ${offer.title.replace(/\|/g, "\\|")} | ${offer.location.replace(/\|/g, "\\|")} |`),
    "",
    "Sources :",
    ...report.map((line) => `- ${line}`),
    "",
    "Aucune candidature envoyée.",
  ];
  await appendFile(process.env.GITHUB_STEP_SUMMARY, lines.join("\n") + "\n");
}
