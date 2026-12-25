// Import d'offres depuis l'extérieur : pages web (y compris rendues par
// JavaScript via un service de lecture) et fichiers PDF envoyés par le
// candidat. Aucune candidature n'est envoyée : le texte sert uniquement à
// préparer le dossier.

export interface ImportedOffer {
  url: string;
  title: string;
  company: string;
  location?: string;
  description: string;
  /** Meilleure adresse e-mail de candidature trouvée dans l'annonce (vide si aucune). */
  contactEmail: string;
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

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,24}/gi;
const EMAIL_BLOCKED_DOMAIN =
  /(?:^|\.)(?:example\.(?:com|org|net)|domain\.com|email\.com|votre-domaine\.[a-z]+|mondomaine\.[a-z]+|test\.com|localhost|sentry\.(?:io|dev)|wixpress\.com|googleapis\.com|gstatic\.com)$/i;
const EMAIL_BLOCKED_LOCAL =
  /^(?:noreply|no-reply|no_reply|donotreply|do-not-reply|mailer-daemon|postmaster|webmaster|abuse|privacy|dpo|unsubscribe|bounce|notifications?|alerts?)(?:[+._-].*)?$/i;
const EMAIL_PLACEHOLDER_LOCAL =
  /^(?:nom|prenom|prénom|votre|votrenom|your|yourname|name|email|e-mail|adresse|user|username|utilisateur|john\.doe|johndoe|jane\.doe|firstname|lastname|xxx)(?:[._+-].*)?$/i;
const EMAIL_STRONG_CONTEXT =
  /(candidature|postuler|postulez|envoyer|adresser|transmettre|recrutement|recruteur|ressources humaines|\brh\b|apply|application|resume|résumé|recruitment|recruiter|\bhr\b|hiring|vacanc|offre d['’]emploi)/i;
const EMAIL_GENERIC_CONTEXT = /\bcontact\b/i;
const EMAIL_LOCAL_HINT =
  /(?:^|[._+-])(?:rh|hr|recrut[a-z]*|recruit[a-z]*|career[s]?|carriere[s]?|jobs?|emplois?|candidat[a-z]*|apply|talent|people|personnel)(?:[._+-]|$)/i;
const EMAIL_ASSET_EXTENSION = /\.(?:png|jpe?g|gif|webp|svg|ico|css|js|map|woff2?|ttf|eot|pdf|docx?|xlsx?|zip)$/i;

/**
 * Retrouve l'adresse e-mail de candidature la plus probable dans un texte d'annonce.
 * Ignore les adresses techniques (noreply, exemples, fichiers d'images) et privilégie
 * celles placées près de « candidature », « postuler », « recrutement » ou « contact ».
 */
export function extractContactEmail(text: string): string {
  const source = (text ?? "").slice(0, 200_000);
  const candidates = new Map<string, number>();
  for (const match of source.matchAll(EMAIL_PATTERN)) {
    const raw = match[0].replace(/^[._%+-]+|[._%+-]+$/g, "");
    if (!raw || raw.length > 160) continue;
    const lower = raw.toLowerCase();
    if (EMAIL_ASSET_EXTENSION.test(lower)) continue;
    const at = lower.lastIndexOf("@");
    if (at <= 0) continue;
    const local = lower.slice(0, at);
    const domain = lower.slice(at + 1);
    if (!domain.includes(".")) continue;
    if (EMAIL_BLOCKED_DOMAIN.test(domain)) continue;
    if (EMAIL_BLOCKED_LOCAL.test(local)) continue;
    if (EMAIL_PLACEHOLDER_LOCAL.test(local)) continue;
    const start = Math.max(0, (match.index ?? 0) - 160);
    const end = Math.min(source.length, (match.index ?? 0) + lower.length + 160);
    const context = source.slice(start, end);
    let score = 1;
    if (EMAIL_STRONG_CONTEXT.test(context)) score += 4;
    else if (EMAIL_GENERIC_CONTEXT.test(context)) score += 2;
    if (EMAIL_LOCAL_HINT.test(local)) score += 3;
    if (/[a-z]+\.[a-z]+/.test(local)) score += 0.5;
    // Léger avantage aux adresses présentes plusieurs fois (en-tête + pied de l'annonce).
    const previous = candidates.get(lower);
    if (previous === undefined) candidates.set(lower, score);
    else candidates.set(lower, previous + 0.25);
  }
  let best = "";
  let bestScore = 0;
  for (const [email, score] of candidates) {
    if (score > bestScore) {
      best = email;
      bestScore = score;
    }
  }
  return best;
}

/** Adresses présentes dans les liens mailto: d'une page (souvent invisibles dans le texte). */
function mailtoAddresses(html: string): string {
  const values = [...html.matchAll(/mailto:([^"'?>\s]+)/gi)].map((match) => {
    try {
      return decodeURIComponent(match[1]);
    } catch {
      return match[1];
    }
  });
  return values.join(" ");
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

/** Extrait l'objet JobPosting d'un bloc JSON-LD (schema.org) quand le site en publie un. */
export function jobPostingFromJsonLd(html: string): { title: string; company: string; location: string; description: string } | null {
  const scripts = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((match) => match[1]);
  for (const script of scripts) {
    if (!/JobPosting/i.test(script)) continue;
    try {
      const data = JSON.parse(script) as { "@graph"?: unknown[] } & Record<string, unknown>;
      const nodes = Array.isArray(data["@graph"]) ? [data, ...data["@graph"]] : [data];
      for (const node of nodes) {
        const job = node as Record<string, unknown>;
        const rawType = job["@type"];
        const types = Array.isArray(rawType) ? rawType : [rawType];
        if (!types.includes("JobPosting")) continue;
        const organization = job.hiringOrganization as { name?: unknown } | undefined;
        const locations = Array.isArray(job.jobLocation) ? job.jobLocation : [job.jobLocation];
        const locality = locations.flatMap((entry) => {
          const address = (entry as { address?: Record<string, unknown> } | undefined)?.address;
          if (!address) return [];
          return [address.addressLocality, address.addressRegion, address.addressCountry]
            .map((value) => typeof value === "string" ? value.trim() : "")
            .filter(Boolean);
        });
        const description = typeof job.description === "string" ? htmlToText(job.description) : "";
        const title = typeof job.title === "string" ? job.title.trim() : "";
        if (!title && !description) continue;
        return {
          title: title.slice(0, 200),
          company: typeof organization?.name === "string" ? organization.name.trim().slice(0, 120) : "",
          location: [...new Set(locality)].join(", ").slice(0, 180),
          description: description.slice(0, MAX_DESCRIPTION),
        };
      }
    } catch {
      // Un JSON-LD invalide n'empêche pas la lecture du HTML visible.
    }
  }
  return null;
}

/** Extrait titre, organisation et description d'une page d'offre. */
export function extractOfferFromHtml(html: string, pageUrl: string): ImportedOffer {
  const clean = html.slice(0, MAX_HTML_BYTES);
  const structured = jobPostingFromJsonLd(clean);
  const title = metaContent(clean, [
    /property=["']og:title["']\s+content=["']([^"']+)["']/i,
    /content=["']([^"']+)["']\s+property=["']og:title["']/i,
    /name=["']twitter:title["']\s+content=["']([^"']+)["']/i,
    /<title[^>]*>([^<]+)<\/title>/i,
  ]) || structured?.title || "";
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
  if (structured?.description) description = structured.description;
  description = description.slice(0, MAX_DESCRIPTION);

  const metaOrg = metaDescription.match(/Offre d['’]emploi\s+([^:]{2,80})\s*:/i)?.[1]?.trim();
  let company = structured?.company || metaOrg || siteName;
  // Certaines pages (Humanitaires Jobs) ne mettent l'employeur que dans la
  // meta description ; les liens « job-org » visibles sont des offres liées.
  if (!structured?.company && !metaOrg) {
    const jobOrg = htmlToText(clean.match(/class="job-org"[^>]*>([\s\S]*?)<\/a>/i)?.[1] ?? "").trim();
    if (jobOrg) company = jobOrg;
  }
  if (!company) {
    // Pages d'annonce locales (ex. Emploi.cd) : bloc « Entreprise » dans le texte visible.
    const inline = (mainText || bodyText).match(/Entreprise\s*:?\s*\n+\s*([^\n]{2,80})/i)?.[1] ?? "";
    if (inline && !/^(description|secteur|site|offres?)\b/i.test(inline.trim())) company = inline.trim();
  }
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
  let location = structured?.location || "";
  if (!location) {
    const metaBlock = clean.match(/class="meta"[^>]*>([\s\S]*?)<\/div>/i)?.[1] ?? "";
    const spans = [...metaBlock.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/gi)]
      .map((match) => htmlToText(match[1]).trim()).filter(Boolean);
    location = spans.find((value) => /congo|\brdc\b|rd congo/i.test(value)) ?? "";
  }
  return {
    url: pageUrl,
    title: finalTitle.slice(0, 200),
    company: company.slice(0, 120),
    location: location.slice(0, 180),
    description,
    contactEmail: extractContactEmail(`${description}\n${mailtoAddresses(clean)}`),
    thin: description.length < 400 || looksLikeShell(description),
  };
}

/** Lecture d'une page via un service qui exécute le JavaScript (secours). */
export function jinaUrl(pageUrl: string): string {
  return `https://r.jina.ai/${pageUrl}`;
}

/**
 * Miroir public d'une page via le proxy de traduction Google. Utile quand le
 * site refuse les requêtes de l'hébergeur (Cloudflare) : le proxy lit la page
 * depuis ses propres serveurs et renvoie le HTML complet.
 */
export function translateProxyUrl(pageUrl: string): string | null {
  try {
    const url = new URL(pageUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    const host = `${url.hostname.replace(/-/g, "--").replace(/\./g, "-")}.translate.goog`;
    const params = new URLSearchParams(url.search);
    params.delete("_x_tr_sl");
    params.delete("_x_tr_tl");
    params.delete("_x_tr_hl");
    params.set("_x_tr_sl", "fr");
    params.set("_x_tr_tl", "fr");
    params.set("_x_tr_hl", "fr");
    const path = url.pathname.replace(/^\//, "");
    return `https://${host}/${path}?${params.toString()}`;
  } catch {
    return null;
  }
}

/** Analyse la sortie Markdown du service de lecture (Titre: … puis contenu). */
export function parseReaderOutput(text: string, pageUrl: string): ImportedOffer {
  const limited = text.slice(0, 400_000);
  const titleMatch = limited.match(/^Title:\s*(.+)$/m);
  const contentMatch = limited.match(/Markdown Content:\s*([\s\S]*)/i);
  let content = (contentMatch?.[1] ?? limited).trim();
  // Les lecteurs Markdown ajoutent souvent toute la navigation du site avant
  // l'annonce : on démarre au premier grand titre suivi d'un contenu substantiel.
  const headings = [...content.matchAll(/^#\s+(.+)$/gm)];
  const mainHeading = headings.find((heading) => heading.index !== undefined
    && heading[1].trim().length <= 200
    && content.length - heading.index > 600);
  if (mainHeading?.index !== undefined) content = content.slice(mainHeading.index);
  content = content
    .replace(/\[!\[[^\]]*\]\([^)]*\)\]\([^)]*\)/g, "")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, "");
  const jobTitle = mainHeading?.[1].trim().slice(0, 200) || titleMatch?.[1].trim().slice(0, 200) || "";
  const description = content.replace(/\n{3,}/g, "\n\n").slice(0, MAX_DESCRIPTION);
  let company = content.match(/##\s*Entreprise[\s\S]{0,400}?###\s*\[([^\]]{2,80})\]/i)?.[1]
    ?? content.match(/##\s*Entreprise[\s\S]{0,200}?\n\s*###\s*([^\n]{2,80})/i)?.[1]
    ?? "";
  if (!company) {
    try {
      const host = new URL(pageUrl).hostname.replace(/^www\./, "");
      company = host.replace(/^(careers|jobs|emploi|recrutement)\./, "").split(".")[0];
      company = company.charAt(0).toUpperCase() + company.slice(1);
    } catch {
      company = "";
    }
  }
  const location = content.match(/##\s*Résumé du poste[\s\S]{0,500}?\*\s+([^\n]{3,80})/i)?.[1] ?? "";
  return {
    url: pageUrl,
    title: jobTitle,
    company: company.slice(0, 120),
    location: location.trim().slice(0, 180),
    description,
    contactEmail: extractContactEmail(`${content}\n${mailtoAddresses(limited)}`),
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
        "- Recopie dans contactEmail l'adresse e-mail de candidature ou de contact si elle figure dans le document, sinon laisse une chaîne vide.\n" +
        "- N'invente rien et n'ajoute aucun commentaire.\n" +
        "- Réponds uniquement avec un JSON valide : " +
        "{\"title\":\"\",\"company\":\"\",\"description\":\"\",\"contactEmail\":\"\"}.",
    },
    {
      role: "user",
      content: "Extrais l'offre d'emploi de ce document PDF.",
    },
  ];
}

/** Messages IA pour structurer une annonce collée en texte. */
export function buildOfferTextMessages(text: string): Array<{ role: string; content: string }> {
  return [
    {
      role: "system",
      content:
        "Tu structures une offre d'emploi rédigée en français pour AUBAINE JOB.\n" +
        "Règles strictes :\n" +
        "- N'invente aucune information : laisse une chaîne vide si le texte ne la contient pas.\n" +
        "- Ne modifie pas le sens de l'annonce et n'ajoute aucun commentaire.\n" +
        "- Recopie dans contactEmail l'adresse e-mail de candidature ou de contact si elle figure dans le texte, sinon laisse une chaîne vide.\n" +
        "- Réponds uniquement avec un JSON valide : " +
        '{"title":"","company":"","location":"","url":"","description":"","contractType":"","workMode":"","salary":"","source":"","contactEmail":""}.',
    },
    {
      role: "user",
      content: `Voici l'annonce à structurer :\n\n${text.slice(0, 24000)}`,
    },
  ];
}

export interface ParsedOfferText {
  title: string;
  company: string;
  location: string;
  url: string;
  description: string;
  contractType: string;
  workMode: string;
  salary: string;
  source: string;
  contactEmail: string;
}

/** Nettoie la réponse IA sans fabriquer de donnée absente du texte source. */
export function parseOfferTextExtraction(raw: unknown): ParsedOfferText | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const clean = (value: unknown, max: number) =>
    String(value ?? "").replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  const parsed: ParsedOfferText = {
    title: clean(source.title, 200),
    company: clean(source.company, 160),
    location: clean(source.location, 160),
    url: clean(source.url, 500),
    description: clean(source.description, 20000),
    contractType: clean(source.contractType, 120),
    workMode: clean(source.workMode, 120),
    salary: clean(source.salary, 160),
    source: clean(source.source, 160),
    contactEmail: extractContactEmail(clean(source.contactEmail, 160)) || extractContactEmail(clean(source.description, 20_000)),
  };
  if (!parsed.title && !parsed.company && !parsed.description) return null;
  return parsed;
}

/** Valide et nettoie la réponse d'extraction PDF. */
export function parseOfferExtraction(raw: unknown): { title: string; company: string; description: string; contactEmail: string } | null {
  if (!raw || typeof raw !== "object") return null;
  const source = raw as Record<string, unknown>;
  const clean = (value: unknown, max: number) =>
    String(value ?? "").replace(/\u0000/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, max);
  const title = clean(source.title, 200);
  const company = clean(source.company, 120);
  const description = clean(source.description, MAX_DESCRIPTION);
  if (!description && !title) return null;
  const contactEmail = extractContactEmail(clean(source.contactEmail, 160)) || extractContactEmail(description);
  return { title, company, description, contactEmail };
}
