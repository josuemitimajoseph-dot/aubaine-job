import { afterEach, describe, expect, it, vi } from "vitest";
import { handleRequest } from "./index";
import { OFFER_PREFIX, type OrganizationKv, type StoredOrganizationOffer } from "./org-store";
import type { OrganizationOfferInput } from "../src/lib/org-offers";

/** Faux KV en mémoire compatible avec get/put/delete/list et la pagination par curseur. */
class MemoryKv implements OrganizationKv {
  store = new Map<string, string>();

  async get(key: string): Promise<string | null> {
    return this.store.get(key) ?? null;
  }

  async put(key: string, value: string): Promise<void> {
    this.store.set(key, value);
  }

  async delete(key: string): Promise<void> {
    this.store.delete(key);
  }

  async list(options: { prefix?: string; limit?: number; cursor?: string } = {}) {
    const prefix = options.prefix ?? "";
    const all = [...this.store.keys()].filter((key) => key.startsWith(prefix)).sort();
    const start = options.cursor ? Number(options.cursor) : 0;
    const size = options.limit ?? 100;
    const page = all.slice(start, start + size);
    const next = start + size;
    const complete = next >= all.length;
    return {
      keys: page.map((name) => ({ name })),
      list_complete: complete,
      cursor: complete ? undefined : String(next),
    };
  }
}

const validOffer: OrganizationOfferInput = {
  title: "Data Manager DHIS2",
  organization: "ONG Exemple",
  organizationKind: "ngo",
  location: "Goma, RDC",
  sector: "Santé",
  contractType: "CDI",
  workMode: "Présentiel",
  description: "Gestion des données de santé, tableaux de bord Power BI et appui au suivi-évaluation.",
  applyUrl: "https://exemple-ong.org/offre-data",
  applyEmail: "",
  closingAt: "",
};

const auth = (token = "token-user-1") => ({ authorization: `Bearer ${token}` });

function supabaseResponse(url: string, init?: RequestInit): Response | null {
  const header = new Headers(init?.headers).get("authorization") ?? "";
  if (url.startsWith("https://supabase.example/auth/v1/user")) {
    if (header === "Bearer token-user-1") return new Response(JSON.stringify({ id: "user-1", email: "user1@example.com" }), { status: 200 });
    if (header === "Bearer token-user-2") return new Response(JSON.stringify({ id: "user-2", email: "user2@example.com" }), { status: 200 });
    if (header === "Bearer token-user-3") return new Response(JSON.stringify({ id: "user-3", email: "user3@example.com" }), { status: 200 });
    return new Response("{}", { status: 401 });
  }
  if (url.startsWith("https://supabase.example/rest/v1/access_requests")) {
    if (header === "Bearer token-user-1") return new Response(JSON.stringify([{ email: "user1@example.com" }]), { status: 200 });
    if (header === "Bearer token-user-2") return new Response(JSON.stringify([{ email: "user2@example.com" }]), { status: 200 });
    return new Response(JSON.stringify([]), { status: 200 });
  }
  return null;
}

function stubFetch(feed: (url: string, init?: RequestInit) => Response | null = () => null) {
  return vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const user = supabaseResponse(url, init);
    if (user) return user;
    const custom = feed(url, init);
    if (custom) return custom;
    return new Response("indisponible", { status: 503 });
  });
}

function makeEnv(kv?: MemoryKv) {
  return {
    AI: { run: async () => ({}) },
    ASSETS: { fetch: async () => new Response("introuvable", { status: 404 }) },
    SUPABASE_URL: "https://supabase.example",
    SUPABASE_PUBLISHABLE_KEY: "pub-key",
    RATE_LIMIT_KV: kv,
  };
}

function jsonRequest(path: string, method: string, body?: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`https://aubaine-job.example${path}`, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
}

function storedOffer(overrides: Partial<StoredOrganizationOffer>): StoredOrganizationOffer {
  const now = new Date().toISOString();
  return {
    ...validOffer,
    id: crypto.randomUUID(),
    publishedAt: now,
    ownerId: "user-2",
    createdAt: now,
    ...overrides,
  };
}

function pageHtml(entries: Array<{ title: string; slug: string; organization?: string }>): string {
  return `<html><body>${entries.map((entry) => `
    <article class="job" data-pays="COD"><div>
      <h3><a href="/fr/offre/rw-${entry.slug}/">${entry.title}</a></h3>
      <div class="meta"><span><a class="job-org" href="/fr/organisations/ong/">${entry.organization ?? "ONG Exemple"}</a></span><span>RD Congo</span><span data-posted="2026-12-24">Publiée</span></div>
      <div class="tags"><span class="tag">Emploi</span></div>
    </div></article>`).join("")}</body></html>`;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("API des offres des organisations", () => {
  it("réserve la lecture aux comptes approuvés et répond 503 sans stockage configuré", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const anonymous = await handleRequest(new Request("https://aubaine-job.example/api/org/offers"), makeEnv());
    expect(anonymous.status).toBe(401);

    const unapproved = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { headers: auth("token-user-3") }), makeEnv());
    expect(unapproved.status).toBe(401);

    const withoutKv = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { headers: auth() }), makeEnv());
    expect(withoutKv.status).toBe(503);

    const kv = new MemoryKv();
    await kv.put(`${OFFER_PREFIX}${"11111111-1111-4111-8111-111111111111"}`, JSON.stringify(storedOffer({
      id: "11111111-1111-4111-8111-111111111111",
      title: "Offre publique",
    })));
    const response = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { headers: auth() }), makeEnv(kv));
    expect(response.status).toBe(200);
    expect(response.headers.get("access-control-allow-origin")).toBe("*");
    const payload = await response.json() as { offers: Array<Record<string, unknown>>; total: number; storage: string };
    expect(payload).toMatchObject({ total: 1, storage: "kv" });
    expect(payload.offers[0]).toMatchObject({ title: "Offre publique", mine: false });
    expect(payload.offers[0]).not.toHaveProperty("ownerId");
  });

  it("réserve la publication aux comptes connectés et valide les données", async () => {
    const kv = new MemoryKv();
    const env = makeEnv(kv);
    expect((await handleRequest(jsonRequest("/api/org/offers", "POST", validOffer), env)).status).toBe(401);

    vi.stubGlobal("fetch", stubFetch());
    const invalid = await handleRequest(jsonRequest("/api/org/offers", "POST", { ...validOffer, description: "court" }, auth()), env);
    expect(invalid.status).toBe(422);
    const invalidPayload = await invalid.json() as { error: string; errors: string[] };
    expect(invalidPayload.error).toContain("description");
    expect(invalidPayload.errors.length).toBeGreaterThan(0);

    const broken = await handleRequest(jsonRequest("/api/org/offers", "POST", "{pas du json", auth()), env);
    expect(broken.status).toBe(400);
    const huge = await handleRequest(jsonRequest("/api/org/offers", "POST", JSON.stringify({ ...validOffer, title: "x".repeat(12_000) }), auth()), env);
    expect(huge.status).toBe(413);
    const wrongMethod = await handleRequest(jsonRequest("/api/org/offers", "PUT", validOffer, auth()), env);
    expect(wrongMethod.status).toBe(405);
    const options = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { method: "OPTIONS" }), env);
    expect(options.status).toBe(204);
    expect(options.headers.get("access-control-allow-methods")).toContain("DELETE");
  });

  it("publie une offre, masque le propriétaire et calcule « mine » selon le visiteur", async () => {
    const kv = new MemoryKv();
    const env = makeEnv(kv);
    vi.stubGlobal("fetch", stubFetch());

    const created = await handleRequest(jsonRequest("/api/org/offers", "POST", validOffer, auth()), env);
    expect(created.status).toBe(201);
    const createdPayload = await created.json() as { offer: Record<string, unknown> };
    const id = String(createdPayload.offer.id);
    expect(id).toMatch(/^[a-f0-9-]{36}$/i);
    expect(createdPayload.offer).toMatchObject({ title: validOffer.title, mine: true, localOnly: false });
    expect(createdPayload.offer).not.toHaveProperty("ownerId");
    const stored = JSON.parse(kv.store.get(`${OFFER_PREFIX}${id}`) ?? "{}") as StoredOrganizationOffer;
    expect(stored.ownerId).toBe("user-1");

    const anonymous = await handleRequest(new Request("https://aubaine-job.example/api/org/offers"), env);
    expect(anonymous.status).toBe(401);

    const owner = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { headers: auth() }), env);
    expect((await owner.json() as { offers: Array<{ mine: boolean }> }).offers[0].mine).toBe(true);
    const visitor = await handleRequest(new Request("https://aubaine-job.example/api/org/offers", { headers: auth("token-user-2") }), env);
    expect((await visitor.json() as { offers: Array<{ mine: boolean }> }).offers[0].mine).toBe(false);
  });

  it("refuse au-delà de vingt offres par compte", async () => {
    const kv = new MemoryKv();
    for (let index = 0; index < 20; index += 1) {
      const offer = storedOffer({ id: crypto.randomUUID(), ownerId: "user-1" });
      await kv.put(`${OFFER_PREFIX}${offer.id}`, JSON.stringify(offer));
    }
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(jsonRequest("/api/org/offers", "POST", validOffer, auth()), makeEnv(kv));
    expect(response.status).toBe(409);
    expect((await response.json() as { error: string }).error).toContain("limite de 20 offres");
  });

  it("encadre la suppression : session, identifiant, existence, propriété puis suppression", async () => {
    const kv = new MemoryKv();
    const env = makeEnv(kv);
    const offer = storedOffer({ id: "22222222-2222-4222-8222-222222222222", ownerId: "user-1" });
    await kv.put(`${OFFER_PREFIX}${offer.id}`, JSON.stringify(offer));
    vi.stubGlobal("fetch", stubFetch());

    expect((await handleRequest(jsonRequest(`/api/org/offers/${offer.id}`, "DELETE"), env)).status).toBe(401);
    expect((await handleRequest(jsonRequest("/api/org/offers/pas-un-uuid", "DELETE", undefined, auth()), env)).status).toBe(400);
    expect((await handleRequest(jsonRequest("/api/org/offers/33333333-3333-4333-8333-333333333333", "DELETE", undefined, auth()), env)).status).toBe(404);
    const forbidden = await handleRequest(jsonRequest(`/api/org/offers/${offer.id}`, "DELETE", undefined, auth("token-user-2")), env);
    expect(forbidden.status).toBe(403);
    expect(kv.store.has(`${OFFER_PREFIX}${offer.id}`)).toBe(true);

    const deleted = await handleRequest(jsonRequest(`/api/org/offers/${offer.id}`, "DELETE", undefined, auth()), env);
    expect(deleted.status).toBe(200);
    expect(await deleted.json()).toEqual({ deleted: true, id: offer.id });
    expect(kv.store.has(`${OFFER_PREFIX}${offer.id}`)).toBe(false);

    const withoutKv = await handleRequest(jsonRequest(`/api/org/offers/${offer.id}`, "DELETE", undefined, auth()), makeEnv());
    expect(withoutKv.status).toBe(503);
  });
});

describe("recherche approfondie filtrée par le profil", () => {
  const profileFields = {
    headline: "Spécialiste suivi-évaluation",
    summary: "Systèmes d’information géographique et gestion de données de santé.",
    skills: "SIG, cartographie, DHIS2, Power BI",
    experience: "Mise en place de tableaux de bord et bases de données.",
    education: "",
    certifications: "",
    languages: "",
    achievements: "",
  };

  function discoveryRequest(body: Record<string, unknown>, headers: Record<string, string> = auth()): Request {
    return jsonRequest("/api/jobs/discover", "POST", body, headers);
  }

  function feedResponse(url: string): Response | null {
    if (!url.startsWith("https://humanitairejobs.org/")) return null;
    return new Response(pageHtml([
      { title: "Expert SIG / Cartographie", slug: "expert-sig" },
      { title: "Assistant logistique", slug: "assistant-logistique" },
    ]), { status: 200, headers: { "content-type": "text/html; charset=utf-8" } });
  }

  async function seedKv(): Promise<MemoryKv> {
    const kv = new MemoryKv();
    const entries: StoredOrganizationOffer[] = [
      storedOffer({
        id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
        title: "Data Manager DHIS2",
        description: "Tableaux de bord Power BI, bases de données de santé et suivi-évaluation.",
      }),
      storedOffer({
        id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
        title: "Chauffeur poids lourd",
        description: "Conduite et livraison de marchandises.",
      }),
      storedOffer({
        id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
        title: "Data Manager expiré",
        description: "Tableaux de bord Power BI et bases de données de santé.",
        closingAt: "2020-01-01",
      }),
    ];
    for (const entry of entries) await kv.put(`${OFFER_PREFIX}${entry.id}`, JSON.stringify(entry));
    return kv;
  }

  it("exige une session et un profil exploitable", async () => {
    vi.stubGlobal("fetch", stubFetch(feedResponse));
    const anonymous = await handleRequest(discoveryRequest({ targetTitles: "Data Manager", profileFields }, {}), makeEnv(new MemoryKv()));
    expect(anonymous.status).toBe(401);
    const empty = await handleRequest(discoveryRequest({
      targetTitles: "", sectors: "", locations: "Goma", profileFields: {},
    }), makeEnv(new MemoryKv()));
    expect(empty.status).toBe(422);
    expect((await empty.json() as { error: string }).error).toContain("profil");
  });

  it("ne renvoie que les offres liées au profil, jamais celles de la seule localisation", async () => {
    const kv = await seedKv();
    vi.stubGlobal("fetch", stubFetch(feedResponse));
    const response = await handleRequest(discoveryRequest({
      targetTitles: "Expert SIG, Data Manager",
      sectors: "Suivi-évaluation",
      locations: "Goma, RDC",
      recencyDays: 30,
      profileFields,
    }), makeEnv(kv));
    expect(response.status).toBe(200);
    const payload = await response.json() as {
      jobs: Array<{ title: string; profileMatched: boolean; profileReasons: string[]; source: string; relevance: number }>;
      queries: string[];
      totalFound: number;
      excluded: number;
      organizationOffers: number;
      feedsAvailable: number;
      feedsRequested: number;
      method: string;
    };
    const titles = payload.jobs.map((job) => job.title).sort();
    expect(titles).toEqual(["Data Manager DHIS2", "Expert SIG / Cartographie"]);
    expect(payload.jobs.every((job) => job.profileMatched && job.profileReasons.length > 0 && job.relevance >= 45)).toBe(true);
    expect(payload.jobs.some((job) => job.title.includes("Chauffeur") || job.title.includes("Assistant logistique"))).toBe(false);
    expect(payload.jobs.some((job) => job.title.includes("expiré"))).toBe(false);
    expect(payload.totalFound).toBe(4);
    expect(payload.excluded).toBe(2);
    expect(payload.organizationOffers).toBe(2);
    expect(payload.queries).toEqual(expect.arrayContaining(["Expert SIG Goma", "humanitairejobs RD Congo"]));
    expect(payload.feedsAvailable).toBeGreaterThanOrEqual(1);
    expect(payload.feedsRequested).toBeGreaterThanOrEqual(payload.feedsAvailable);
    expect(payload.method).toContain("profil");
  });

  it("retourne zéro offre quand le profil ne contient que des mots de rôle génériques", async () => {
    const kv = await seedKv();
    vi.stubGlobal("fetch", stubFetch(feedResponse));
    const response = await handleRequest(discoveryRequest({
      targetTitles: "Assistant",
      sectors: "",
      locations: "Goma, RDC",
      recencyDays: 30,
      profileFields: { headline: "Assistant administratif", summary: "Expérience polyvalente en bureau." },
    }), makeEnv(kv));
    expect(response.status).toBe(200);
    const payload = await response.json() as { jobs: unknown[]; totalFound: number; excluded: number };
    expect(payload.jobs).toEqual([]);
    expect(payload.totalFound).toBe(4);
    expect(payload.excluded).toBe(4);
  });

  it("reste utilisable avec les seules offres des organisations si les sources publiques échouent", async () => {
    const kv = await seedKv();
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(discoveryRequest({
      targetTitles: "Data Manager",
      sectors: "Santé",
      locations: "Goma, RDC",
      profileFields: { headline: "Data Manager", skills: "DHIS2, Power BI", summary: "Données de santé." },
    }), makeEnv(kv));
    expect(response.status).toBe(200);
    const payload = await response.json() as { jobs: Array<{ title: string; source: string }>; feedsAvailable: number };
    expect(payload.jobs.map((job) => job.title)).toEqual(["Data Manager DHIS2"]);
    expect(payload.jobs[0].source).toBe("Organisations AUBAINE");
    expect(payload.feedsAvailable).toBe(0);
  });

  it("répond 502 si aucune source ne répond et qu’aucune offre n’existe", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(discoveryRequest({
      targetTitles: "Data Manager",
      locations: "Goma, RDC",
      profileFields: { headline: "Data Manager", skills: "DHIS2", summary: "Données de santé." },
    }), makeEnv(new MemoryKv()));
    expect(response.status).toBe(502);
  });
});

describe("Génération IA sans limite horaire", () => {
  it("ne renvoie jamais 429 après 30 requêtes sur l'adaptation de CV, la préparation ou l'analyse d'annonce", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const env = makeEnv(new MemoryKv());
    for (let index = 0; index < 35; index += 1) {
      const cv = await handleRequest(jsonRequest("/api/ai/cv", "POST", { mode: "inconnu" }, auth()), env);
      expect(cv.status, `cv #${index + 1}`).toBe(400);
      const offer = await handleRequest(jsonRequest("/api/offers/parse-text", "POST", { text: "court" }, auth()), env);
      expect(offer.status, `parse-text #${index + 1}`).toBe(422);
    }
  });
});

describe("Adaptation CV robuste", () => {
  it("renvoie une adaptation de secours au lieu d'une erreur 502 si l'IA est indisponible", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const env = makeEnv(new MemoryKv());
    const response = await handleRequest(jsonRequest("/api/ai/cv", "POST", {
      mode: "adapt",
      profile: { fullName: "Grâce Mukendi", headline: "Analyste de données", skills: "Excel, SQL" },
      cvText: "Expérience professionnelle : analyste de données depuis 2022. Compétences : Excel, SQL.",
      job: { title: "Chargé de données", company: "ONG Exemple", description: "Suivi-évaluation et tableaux de bord." },
    }, auth()), env);
    expect(response.status).toBe(200);
    const payload = await response.json() as { provider: string; headline: string; coverLetter: string; warning?: string };
    expect(payload.provider).toBe("profil vérifié");
    expect(payload.headline).toBe("Analyste de données");
    expect(payload.coverLetter).toContain("Chargé de données");
    expect(payload.warning).toContain("secours");
  });
});

describe("AUBAINE IMPACT — API de génération", () => {
  it("exige une session autorisée", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(jsonRequest("/api/impact/generate", "POST", { idea: "Construire des écoles" }), makeEnv(new MemoryKv()));
    expect(response.status).toBe(401);
  });

  it("valide l'idée avant toute génération", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(jsonRequest("/api/impact/generate", "POST", { idea: "court" }, auth()), makeEnv(new MemoryKv()));
    expect(response.status).toBe(422);
  });

  it("structure la réponse Gemini en projet exploitable", async () => {
    const project = {
      title: "Eau saine au Nord-Kivu",
      summary: "Résumé du projet",
      context: "Contexte",
      problem: "Problème",
      generalObjective: "Objectif général",
      specificObjectives: ["Objectif 1", "Objectif 2"],
      results: ["Résultat 1"],
      activities: [{ activity: "Forer", timeline: "M1-M3", indicator: "3 forages" }],
      indicators: ["Nombre de forages"],
      risks: [{ risk: "Panne", mitigation: "Maintenance" }],
      budgetLines: [{ category: "Travaux", label: "Forage", quantity: 1, unitCost: 1000 }],
      fundingPlan: "Plan",
      timeline: "6 mois",
      sustainability: "Pérennité",
      safeguarding: "Protection",
      exitStrategy: "Sortie",
    };
    vi.stubGlobal("fetch", stubFetch((url) => {
      if (url.includes("generativelanguage.googleapis.com")) {
        return new Response(JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify(project) }] } }],
        }), { status: 200 });
      }
      return null;
    }));
    const env = { ...makeEnv(new MemoryKv()), GEMINI_API_KEY: "test-key" };
    const response = await handleRequest(jsonRequest("/api/impact/generate", "POST", {
      idea: "Créer des forages d'eau potable et former des comités de gestion.",
      sector: "Eau, hygiène et assainissement (WASH)",
      province: "Nord-Kivu",
      budget: 1000,
    }, auth()), env);
    expect(response.status).toBe(200);
    const payload = await response.json() as { title: string; provider: string; specificObjectives: string[]; budgetLines: { unitCost: number }[] };
    expect(payload.title).toBe("Eau saine au Nord-Kivu");
    expect(payload.provider).toBe("gemini");
    expect(payload.specificObjectives).toHaveLength(2);
    expect(payload.budgetLines[0].unitCost).toBe(1000);
  });

  it("renvoie un brouillon structuré si l'IA ne répond pas", async () => {
    vi.stubGlobal("fetch", stubFetch());
    const response = await handleRequest(jsonRequest("/api/impact/generate", "POST", {
      idea: "Créer une coopérative agricole à Goma",
      sector: "Agriculture et sécurité alimentaire",
      province: "Nord-Kivu",
      budget: 8000,
    }, auth()), makeEnv(new MemoryKv()));
    expect(response.status).toBe(200);
    const payload = await response.json() as { provider: string; title: string; budgetLines: { unitCost: number }[]; warning?: string };
    expect(payload.provider).toBe("brouillon structuré");
    expect(payload.title).toContain("Créer une coopérative");
    expect(payload.budgetLines[0].unitCost).toBe(8000);
    expect(payload.warning).toContain("brouillon");
  });
});
