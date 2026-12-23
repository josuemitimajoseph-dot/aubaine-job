export interface FeedJob {
  title: string;
  url: string;
  organization: string;
  location: string;
  publishedAt: string;
  closingAt: string;
  summary: string;
  source: string;
  /** true si la source publie une liste d’offres actives : la fraîcheur ne doit pas masquer l’annonce. */
  activeListing?: boolean;
}

const entity = (value: string): string => value.replace(/&(#x[0-9a-f]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/gi, (match, code: string) => {
  const named: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
  if (named[code.toLowerCase()]) return named[code.toLowerCase()];
  if (code.startsWith("#")) {
    const number = code[1]?.toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
    return number > 0 && number <= 0x10ffff && !(number >= 0xd800 && number <= 0xdfff)
      ? String.fromCodePoint(number) : "";
  }
  return match;
});

function field(item: string, tag: string): string {
  return entity(item.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tag}>`, "i"))?.[1] ?? "")
    .replace(/^<!\[CDATA\[|\]\]>$/g, "").trim();
}

function plainText(value: string): string {
  return entity(value).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
}

function isoDate(value: string): string {
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? "" : parsed.toISOString().slice(0, 10);
}

/** Ne lit que les éléments publics du flux syndiqué, sans contenu complet ni HTML externe. */
export function parseReliefWebFeed(xml: string, today: string): FeedJob[] {
  if (!/<rss\b/i.test(xml) || !/<channel>/i.test(xml)) throw new Error("Flux d’offres non reconnu.");
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, 35).flatMap((item) => {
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
      title,
      url,
      organization,
      location,
      publishedAt: isoDate(field(item, "pubDate")),
      closingAt,
      summary: plainText(description).slice(0, 900),
      source: "ReliefWeb",
    }];
  });
}

const DRC_CITIES = [
  "kinshasa", "lubumbashi", "goma", "bukavu", "bunia", "butembo", "kolwezi", "mbuji-mayi",
  "kananga", "kisangani", "matadi", "uvira", "beni", "kikwit", "tshikapa", "boma", "kindu",
  "isiro", "gemena", "kalemie", "mbandaka", "kiwanja", "rutshuru", "walikale", "shabunda",
];

/** Vrai si les préférences mentionnent la RDC, explicitement ou via une de ses villes. */
export function drcRequested(locations: string): boolean {
  const value = locations.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  return /congo|\brdc\b|rd congo|democratique du congo/.test(value)
    || DRC_CITIES.some((city) => value.includes(city));
}

/** Ville lisible à partir du slug d’une offre Emploi.cd (`...-goma-123456`). */
export function cityFromEmploiCdSlug(url: string): string {
  const slug = url.split("/").filter(Boolean).pop() ?? "";
  for (const city of DRC_CITIES) {
    if (slug.includes(city)) {
      return city.replace(/(^|-)([a-z])/g, (_match, _sep, letter: string) => ` ${letter.toUpperCase()}`).trim();
    }
  }
  if (/rdc|republique-democratique-du-congo|congo/i.test(url)) return "RD Congo";
  return "";
}

const EMPLOI_CD_PATTERN = /^https:\/\/www\.emploi\.cd\/offre-emploi-[a-z0-9-]+/i;

/** Flux RSS d’Emploi.cd : liste courte d’offres locales, sans organisme séparé. */
export function parseEmploiCdFeed(xml: string, _today: string): FeedJob[] {
  if (!/<rss\b/i.test(xml) || !/<channel>/i.test(xml)) throw new Error("Flux Emploi.cd non reconnu.");
  const items = xml.match(/<item>[\s\S]*?<\/item>/gi) ?? [];
  return items.slice(0, 20).flatMap((item) => {
    const url = field(item, "link").split("?")[0];
    const title = plainText(field(item, "title")).slice(0, 180);
    if (!title || !EMPLOI_CD_PATTERN.test(url)) return [];
    const description = plainText(field(item, "description"));
    const publishedAt = isoDate(field(item, "pubDate"));
    return [{
      title,
      url,
      organization: "",
      location: cityFromEmploiCdSlug(url),
      publishedAt,
      closingAt: "",
      summary: description.slice(0, 900),
      source: "Emploi.cd",
      activeListing: true,
    }];
  });
}

/** Page de résultats Emploi.cd : cartes d’offres avec entreprise, région et date. */
export function parseEmploiCdSearchPage(html: string): FeedJob[] {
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
      title,
      url,
      organization,
      location: location.slice(0, 180),
      publishedAt: block.match(/<time datetime="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? "",
      closingAt: "",
      summary: [summary, tags ? `Compétences clés : ${tags}` : ""].filter(Boolean).join(" ").slice(0, 900),
      source: "Emploi.cd",
      activeListing: true,
    }];
  });
}

function humanitaireJobsFromJsonLd(html: string): FeedJob[] {
  const scripts = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);
  for (const script of scripts) {
    if (!/ItemList/i.test(script)) continue;
    try {
      const data = JSON.parse(script) as { "@graph"?: unknown[]; itemListElement?: unknown[] };
      const graph = Array.isArray(data["@graph"]) ? data["@graph"] : [data];
      for (const node of graph) {
        const list = (node as { itemListElement?: unknown[] })?.itemListElement;
        if (!Array.isArray(list)) continue;
        const jobs = list.flatMap((entry) => {
          const item = entry as { url?: unknown; name?: unknown };
          if (typeof item?.url !== "string" || typeof item?.name !== "string") return [];
          if (!/^https:\/\/humanitairejobs\.org\/fr\/offre\//i.test(item.url)) return [];
          const parts = item.name.split(/\s+[–-]\s+/);
          const organization = parts.length > 1 ? parts.pop() ?? "" : "";
          return [{
            title: parts.join(" – ").slice(0, 180),
            url: item.url,
            organization: organization.slice(0, 120),
            location: "RD Congo",
            publishedAt: "",
            closingAt: "",
            summary: "",
            source: "Humanitaires Jobs",
            activeListing: true,
          }];
        });
        if (jobs.length) return jobs;
      }
    } catch {
      // Un autre bloc JSON-LD ou le HTML ci-dessous prendra le relais.
    }
  }
  return [];
}

/** Page pays Humanitaires Jobs : articles d’offres actives en RD Congo. */
export function parseHumanitaireJobsPage(html: string): FeedJob[] {
  const articles = html.match(/<article class="job"[\s\S]*?<\/article>/gi) ?? [];
  const jobs = articles.flatMap((article) => {
    const href = article.match(/href="(\/fr\/offre\/[^"]+)"/i)?.[1] ?? "";
    const title = plainText(article.match(/<h3[\s\S]*?<a[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 180);
    if (!href || !title) return [];
    const organization = plainText(article.match(/class="job-org"[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").slice(0, 120);
    const tags = plainText(article.match(/<div class="tags">([\s\S]*?)<\/div>/i)?.[1] ?? "");
    return [{
      title,
      url: `https://humanitairejobs.org${href}`,
      organization,
      location: "RD Congo",
      publishedAt: article.match(/data-posted="(\d{4}-\d{2}-\d{2})"/i)?.[1] ?? "",
      closingAt: "",
      summary: tags.slice(0, 900),
      source: "Humanitaires Jobs",
      activeListing: true,
    }];
  });
  const unique = [...new Map(jobs.map((job) => [job.url, job])).values()];
  if (unique.length) return unique;
  return humanitaireJobsFromJsonLd(html);
}

const STOPWORDS = new Set("de des les le la du et en au aux pour sur avec dans une un the and for from plus que qui par chez votre notre cette these this your job emploi rd congo democratic republic congo".split(" "));

/** Équivalents bilingues utiles pour comparer un profil francophone à des offres en anglais. */
const SYNONYMS: Record<string, string[]> = {
  informatique: ["informatique", "informat", "it", "tic", "digital", "numerique", "data", "donnees", "information", "systeme", "systems"],
  information: ["information", "informatique", "data", "donnees", "it"],
  donnees: ["donnees", "data", "database", "base", "bi", "dashboard", "analytics"],
  data: ["data", "donnees", "database", "bi", "dashboard", "analytics"],
  assistant: ["assistant", "assistante", "assister", "support", "technicien", "helpdesk", "officer"],
  assister: ["assister", "assistant", "support", "helpdesk"],
  sante: ["sante", "health", "medical", "medecin", "epidemiolog", "clinique"],
  health: ["health", "sante", "medical"],
  logistique: ["logistique", "logistics", "supply", "achat", "procurement"],
  finance: ["finance", "financier", "comptable", "accounting", "budget"],
  ressources: ["ressources", "human", "rh", "hr", "people"],
  projet: ["projet", "project", "programme", "program", "coordination"],
  suivi: ["suivi", "monitoring", "evaluation", "me", "mel"],
  communication: ["communication", "media", "social", "plaidoyer"],
  securite: ["securite", "security", "safety"],
  administration: ["administration", "administratif", "admin", "gestion"],
  gestion: ["gestion", "management", "manager", "administration"],
  developpement: ["developpement", "development", "developpeur", "developer"],
};

export function keywords(value: string): string[] {
  return [...new Set(value.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}]{3,}/gu)?.filter((token) => !STOPWORDS.has(token)) ?? [])].slice(0, 45);
}

/** Vrai si un terme du profil ou de la recherche correspond au texte de l’offre. */
function termMatches(term: string, haystack: string, haystackTerms: Set<string>): boolean {
  if (haystackTerms.has(term) || haystack.includes(term)) return true;
  const variants = SYNONYMS[term] ?? [];
  if (variants.some((variant) => variant !== term && (haystackTerms.has(variant) || haystack.includes(variant)))) return true;
  if (term.length >= 6) {
    const stem = term.slice(0, 6);
    for (const candidate of haystackTerms) {
      if (candidate.length >= 6 && candidate.slice(0, 6) === stem) return true;
    }
  }
  return false;
}

export function rankFeedJobs(
  jobs: FeedJob[],
  profileText: string,
  searchText: string,
  locations = "",
): Array<FeedJob & { relevance: number; matchingTerms: string[]; keywordHits: number; locationMatch: boolean }> {
  const profileTerms = keywords(profileText);
  const searchTerms = keywords(searchText);
  const locationTerms = [...keywords(locations), ...(drcRequested(locations) ? ["congo", "rdc"] : [])];
  return jobs.map((job) => {
    const haystack = `${job.title} ${job.organization} ${job.location} ${job.summary}`.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const titleHaystack = `${job.title} ${job.organization}`.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const titleTerms = new Set(keywords(`${job.title} ${job.organization}`));
    const haystackTerms = new Set(keywords(haystack));
    const matchedSearch = searchTerms.filter((term) => termMatches(term, haystack, haystackTerms));
    const matchedProfile = profileTerms.filter((term) => termMatches(term, haystack, haystackTerms));
    const titleMatches = [...new Set([...matchedSearch, ...matchedProfile])].filter((term) => termMatches(term, titleHaystack, titleTerms));
    const keywordHits = new Set([...matchedSearch, ...matchedProfile]).size;
    const normalizedLocation = `${job.location} ${job.title}`.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
    const matchedLocationTerms = locationTerms.filter((term) => normalizedLocation.includes(term));
    const locationMatch = matchedLocationTerms.length > 0;
    return {
      ...job,
      keywordHits,
      locationMatch,
      relevance: Math.min(100, titleMatches.length * 18 + matchedSearch.length * 12 + matchedProfile.length * 5 + (locationMatch ? 45 : 0)),
      matchingTerms: [...new Set([...matchedSearch, ...matchedProfile, ...matchedLocationTerms])].slice(0, 6),
    };
  }).sort((a, b) => Number(b.locationMatch) - Number(a.locationMatch) || b.keywordHits - a.keywordHits || b.relevance - a.relevance || b.publishedAt.localeCompare(a.publishedAt));
}
