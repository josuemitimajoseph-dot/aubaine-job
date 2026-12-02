// Import d'offres depuis l'extérieur : pages web (y compris rendues par
// JavaScript via un service de lecture) et fichiers PDF envoyés par le
// candidat. Aucune candidature n'est envoyée : le texte sert uniquement à
// préparer le dossier.

export interface ImportedOffer {
  url: string;
  title: string;
  company: string;
  description: string;
  /** true si la page est trop pauvre en HTML (souvent rendu par JavaScript). */
  thin: boolean;
}

const MAX_HTML_BYTES = 1_500_000;
const MAX_DESCRIPTION = 14_000;

/** Valide une URL publique http(s). Refuse les schémas dangereux. */
export function safeHttpUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const value = raw.trim();
  if (!value || value.length > 2000) return null;
  try {
    const url = new URL(value);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function decodeEntities(value: string): string {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#0?39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)));
}

function metaContent(html: string, patterns: RegExp[]): string {
  for (const pattern of patterns) {
    const match = html.match(pattern);
    if (match?.[1]) return decodeEntities(match[1]).replace(/\s+/g, " ").trim();
  }
  return "";
}

/** Texte lisible d'un HTML : supprime scripts/styles, garde les sauts de ligne des blocs. */
export function htmlToText(html: string): string {
  return decodeEntities(
    html
      .replace(/<!--[\s\S]*?-->/g, " ")
      .replace(/<(script|style|noscript|svg|head)[\s\S]*?<\/\1>/gi, " ")
      .replace(/<\/(p|div|li|tr|h[1-6]|br|section|article)>/gi, "\n")
      .replace(/<br\s*\/?>/gi, "\n")
      .replace(/<[^>]+>/g, " "),
  )
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Signes d'une page « coque » : navigation/session sans contenu d'offre. */
const CHROME_PATTERNS: RegExp[] = [
  /sign\s?in/i,
  /inactivit|inactivity/i,
  /your session|session (will|is set)/i,
  /return to (the )?(home|previous)/i,
  /printable format/i,
  /refer a (friend|candidate)/i,
  /beginning of the main content/i,
  /my (account|jobpage|submissions|saved searches)/i,
  /cookie/i,
];

/** Vrai si le texte extrait est surtout de la navigation (offre rendue par JS). */
export function looksLikeShell(description: string): boolean {
  const chrome = CHROME_PATTERNS.filter((pattern) => pattern.test(description)).length;
  if (chrome < 3) return false;
  const substance = description
    .split(/[.!?\n]/)
    .map((sentence) => sentence.trim())
    .filter((sentence) => sentence.length > 60)
    .join(" ")
    .length;
  return substance < 400;
}

/**
 * Extrait le contenu embarqué dans les états sérialisés (plateformes type
 * Taleo) : blocs HTML encodés URL entre séparateurs `!|!` dans les scripts.
 */
export function extractEmbeddedContent(html: string): string {
  if (!html.includes("!|!")) return "";
  let best = "";
  for (const segment of html.split(/!\|!/)) {
    if (!/%3c/i.test(segment)) continue;
    const decoded = segment.replace(/(?:%[0-9A-Fa-f]{2})+/g, (run) => {
      try {
        return decodeURIComponent(run);
      } catch {
        return run;
      }
    });
    if (!/<(p|h[1-6]|li|ul|table|div)[\s>]/i.test(decoded)) continue;
    const text = htmlToText(decoded.replace(/!\*!/g, "\n")).trim();
    if (text.length > best.length) best = text;
  }
  return best;
}

/** Extrait titre, organisation et description d'une page d'offre. */
export function extractOfferFromHtml(html: string, pageUrl: string): ImportedOffer {
  const clean = html.slice(0, MAX_HTML_BYTES);
  const title = metaContent(clean, [
    /property=["']og:title["']\s+content=["']([^"']+)["']/i,
    /content=["']([^"']+)["']\s+property=["']og:title["']/i,
    /name=["']twitter:title["']\s+content=["']([^"']+)["']/i,
    /<title[^>]*>([^<]+)<\/title>/i,
  ]);
  const h1Match = clean.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i);
  const h1 = h1Match ? htmlToText(h1Match[1]).replace(/\s+/g, " ").trim() : "";
  const siteName = metaContent(clean, [
    /property=["']og:site_name["']\s+content=["']([^"']+)["']/i,
    /content=["']([^"']+)["']\s+property=["']og:site_name["']/i,
  ]);
  const metaDescription = metaContent(clean, [
    /name=["']description["']\s+content=["']([^"']+)["']/i,
    /content=["']([^"']+)["']\s+name=["']description["']/i,
    /property=["']og:description["']\s+content=["']([^"']+)["']/i,
  ]);

  const bodyMatch = clean.match(/<body[^>]*>([\s\S]*)<\/body>/i);
  const bodyText = htmlToText(bodyMatch?.[1] ?? clean);

  // La description privilégie le contenu principal (main/article), sinon le corps.
  const mainMatch = clean.match(/<(main|article)[^>]*>([\s\S]*)<\/\1>/i);
  const mainText = mainMatch ? htmlToText(mainMatch[2]) : "";
  let description = (mainText.length >= 300 ? mainText : bodyText);

  // Si le HTML visible ne contient que la navigation, on remonte le contenu
  // embarqué dans les états sérialisés des scripts (offres rendues par JS).
  if (description.length < 400 || looksLikeShell(description)) {
    const embedded = extractEmbeddedContent(clean);
    if (embedded.length > description.length) description = embedded;
  }
  description = description.slice(0, MAX_DESCRIPTION);

  let company = siteName;
  if (!company) {
    try {
      const host = new URL(pageUrl).hostname.replace(/^www\./, "");
      company = host.replace(/^(careers|jobs|emploi|recrutement)\./, "").split(".")[0];
      company = company.charAt(0).toUpperCase() + company.slice(1);
    } catch {
      company = "";
    }
  }

  const finalTitle = (h1 && h1.length <= 200 ? h1 : title) || h1 || title;
  return {
    url: pageUrl,
    title: finalTitle.slice(0, 200),
    company: company.slice(0, 120),
    description,
    thin: description.length < 400 || looksLikeShell(description),
  };
}

/** Lecture d'une page via un service qui exécute le JavaScript (secours). */
export function jinaUrl(pageUrl: string): string {
  return `https://r.jina.ai/${pageUrl}`;
}

/** Analyse la sortie Markdown du service de lecture (Titre: … puis contenu). */
export function parseReaderOutput(text: string, pageUrl: string): ImportedOffer {
  const limited = text.slice(0, 400_000);
  const titleMatch = limited.match(/^Title:\s*(.+)$/m);
  const contentMatch = limited.match(/Markdown Content:\s*([\s\S]*)/i);
  const content = (contentMatch?.[1] ?? limited).trim();
  const description = content.replace(/\n{3,}/g, "\n\n").slice(0, MAX_DESCRIPTION);
  let company = "";
  try {
    const host = new URL(pageUrl).hostname.replace(/^www\./, "");
    company = host.replace(/^(careers|jobs|emploi|recrutement)\./, "").split(".")[0];
    company = company.charAt(0).toUpperCase() + company.slice(1);
  } catch {
    company = "";
  }
  return {
    url: pageUrl,
    title: (titleMatch?.[1] ?? "").trim().slice(0, 200),
    company,
    description,
    thin: description.length < 200,
  };
}

/** Messages IA pour extraire le texte d'une offre PDF. */
export function buildOfferPdfMessages(): Array<{ role: string; content: string }> {
  return [
    {
      role: "system",
      content:
        "Tu extrais le texte d'une offre d'emploi reçue en PDF pour AUBAINE JOB.\n" +
        "Règles strictes :\n" +
        "- Transcris fidèlement l'annonce : missions, compétences, profil, conditions, dates limites.\n" +
        "- N'invente rien et n'ajoute aucun commentaire.\n" +
        "- Réponds uniquement avec un JSON valide : " +
        "{\"title\":\"\",\"company\":\"\",\"description\":\"\"}.",
    },
    {
      role: "user",
      content: "Extrais l'offre d'emploi de ce document PDF.",
    },
  ];
}

/** Valide et nettoie la réponse d'extraction PDF. */
export function parseOfferExtraction(raw: unknown): { title: string; company: string; description: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const clean = (value: unknown, max: number) =>
    String(value ?? "").replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  const title = clean(source.title, 200);
  const company = clean(source.company, 120);
  const description = clean(source.description, MAX_DESCRIPTION);
  if (!description && !title) return null;
  return { title, company, description };
}
