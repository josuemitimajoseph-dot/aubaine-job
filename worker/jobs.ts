export interface FeedJob {
  title: string;
  url: string;
  organization: string;
  location: string;
  publishedAt: string;
  closingAt: string;
  summary: string;
  source: string;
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
    const publishedDate = new Date(field(item, "pubDate"));
    const publishedAt = Number.isNaN(publishedDate.getTime()) ? "" : publishedDate.toISOString().slice(0, 10);
    return [{
      title,
      url,
      organization,
      location,
      publishedAt,
      closingAt,
      summary: plainText(description).slice(0, 900),
      source: "ReliefWeb",
    }];
  });
}

const STOPWORDS = new Set("de des les le la du et en au aux pour sur avec dans une un the and for from plus que qui par chez votre notre cette these this your job emploi rd congo democratic republic congo".split(" "));

export function keywords(value: string): string[] {
  return [...new Set(value.toLocaleLowerCase("fr").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .match(/[\p{L}\p{N}]{3,}/gu)?.filter((token) => !STOPWORDS.has(token)) ?? [])].slice(0, 45);
}

export function rankFeedJobs(
  jobs: FeedJob[],
  profileText: string,
  searchText: string,
  locations = "",
): Array<FeedJob & { relevance: number; matchingTerms: string[] }> {
  const profileTerms = keywords(profileText);
  const searchTerms = keywords(searchText);
  const locationTerms = [...keywords(locations), ...(/congo|rdc/i.test(locations) ? ["congo", "rdc"] : [])];
  return jobs.map((job) => {
    const titleTerms = new Set(keywords(job.title));
    const contentTerms = new Set(keywords(`${job.organization} ${job.location} ${job.summary}`));
    const matchedSearch = searchTerms.filter((term) => titleTerms.has(term) || contentTerms.has(term));
    const matchedProfile = profileTerms.filter((term) => titleTerms.has(term) || contentTerms.has(term));
    const titleMatches = [...new Set([...matchedSearch, ...matchedProfile])].filter((term) => titleTerms.has(term));
    const normalizedLocation = `${job.location} ${job.title}`.toLocaleLowerCase("fr");
    const locationMatch = locationTerms.some((term) => normalizedLocation.includes(term.replace(/[à-ÿ]/g, (c) => c.normalize("NFD")[0])));
    return {
      ...job,
      relevance: Math.min(100, titleMatches.length * 18 + matchedSearch.length * 12 + matchedProfile.length * 5 + (locationMatch ? 45 : 0)),
      matchingTerms: [...new Set([...matchedSearch, ...matchedProfile, ...(locationMatch ? locationTerms.filter((term) => normalizedLocation.includes(term)) : [])])].slice(0, 6),
    };
  }).sort((a, b) => b.relevance - a.relevance || b.publishedAt.localeCompare(a.publishedAt));
}
