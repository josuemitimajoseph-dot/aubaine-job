import { readFileSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS } from "./security";

const ORIGIN = "https://app.test";
const SHELL_CACHE = "aubaine-job-shell-v1-shell";
const ASSET_CACHE = "aubaine-job-shell-v1-assets";

/** Réponse minimale avec `type: "basic"` (les Response Node ont le type "default", non cacheable par le SW). */
class BasicResponse {
  ok: boolean;
  status: number;
  type = "basic";
  headers: Headers;
  private body: string;

  constructor(body: string, init: { status?: number; headers?: Record<string, string> } = {}) {
    this.body = body;
    this.status = init.status ?? 200;
    this.ok = this.status >= 200 && this.status < 300;
    this.headers = new Headers(init.headers);
  }

  clone(): BasicResponse {
    return new BasicResponse(this.body, { status: this.status, headers: Object.fromEntries(this.headers.entries()) });
  }

  async text(): Promise<string> {
    return this.body;
  }
}

function cacheKey(request: unknown): string {
  const raw = typeof request === "string"
    ? request
    : String((request as { url?: string }).url ?? "");
  const url = new URL(raw, ORIGIN);
  return url.pathname;
}

class FakeCache {
  entries = new Map<string, BasicResponse>();

  async match(request: unknown): Promise<BasicResponse | undefined> {
    return this.entries.get(cacheKey(request));
  }

  async put(request: unknown, response: BasicResponse): Promise<void> {
    this.entries.set(cacheKey(request), response);
  }
}

function createHarness(fetchImpl: (input: unknown) => Promise<unknown>) {
  const code = readFileSync(path.resolve(process.cwd(), "public/sw.js"), "utf8");
  const listeners = new Map<string, Array<(event: unknown) => void>>();
  const stores = new Map<string, FakeCache>();
  const caches = {
    async open(name: string) {
      if (!stores.has(name)) stores.set(name, new FakeCache());
      return stores.get(name)!;
    },
    async keys() {
      return [...stores.keys()];
    },
    async delete(name: string) {
      return stores.delete(name);
    },
  };
  let claimed = false;
  let skipped = false;
  const self = {
    location: new URL(`${ORIGIN}/sw.js`),
    addEventListener(type: string, listener: (event: unknown) => void) {
      listeners.set(type, [...(listeners.get(type) ?? []), listener]);
    },
    async skipWaiting() {
      skipped = true;
    },
    clients: {
      async claim() {
        claimed = true;
      },
    },
  };
  vm.runInNewContext(code, {
    self,
    caches,
    fetch: fetchImpl,
    URL,
    Request,
    Response,
    Headers,
    console,
  });

  async function install() {
    const waits: Promise<unknown>[] = [];
    for (const listener of listeners.get("install") ?? []) {
      listener({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    }
    await Promise.all(waits);
  }

  async function activate() {
    const waits: Promise<unknown>[] = [];
    for (const listener of listeners.get("activate") ?? []) {
      listener({ waitUntil: (promise: Promise<unknown>) => waits.push(promise) });
    }
    await Promise.all(waits);
  }

  async function dispatch(request: { url: string; method?: string; mode?: string }): Promise<BasicResponse | Response | null> {
    let responded: Promise<BasicResponse | Response> | null = null;
    const event = {
      request: { method: "GET", mode: "cors", ...request },
      respondWith(promise: Promise<BasicResponse | Response>) {
        responded = promise;
      },
    };
    for (const listener of listeners.get("fetch") ?? []) listener(event);
    return responded ? await responded : null;
  }

  return {
    install,
    activate,
    dispatch,
    stores,
    caches,
    isClaimed: () => claimed,
    isSkipped: () => skipped,
  };
}

async function bodyText(response: BasicResponse | Response | null): Promise<string> {
  return response ? response.text() : "";
}

describe("Service Worker AUBAINE JOB", () => {
  it("précache la coquille et la page hors-ligne, sans échouer si une ressource manque", async () => {
    const requested: string[] = [];
    const harness = createHarness(async (input) => {
      const url = new URL(String((input as { url?: string }).url ?? input), ORIGIN);
      requested.push(url.pathname);
      if (url.pathname === "/favicon.svg") throw new Error("réseau indisponible");
      return new BasicResponse(`contenu:${url.pathname}`);
    });
    await harness.install();
    expect(requested).toEqual(expect.arrayContaining(["/", "/offline.html", "/manifest.webmanifest", "/aubaine-service-mark.png"]));
    expect(harness.isSkipped()).toBe(true);
    const shell = harness.stores.get(SHELL_CACHE);
    expect(shell?.entries.get("/offline.html")?.type).toBe("basic");
    expect(shell?.entries.has("/")).toBe(true);
    expect(shell?.entries.has("/favicon.svg")).toBe(false);
    expect(harness.stores.has(ASSET_CACHE)).toBe(false);
  });

  it("active le nouveau cache et supprime les anciennes versions", async () => {
    const harness = createHarness(async () => new BasicResponse("ok"));
    harness.stores.set("aubaine-job-shell-v0-shell", new FakeCache());
    harness.stores.set("autre-cache", new FakeCache());
    await harness.install();
    await harness.activate();
    expect([...harness.stores.keys()]).toEqual([SHELL_CACHE]);
    expect(harness.isClaimed()).toBe(true);
  });

  it("sert les navigations en ligne, les met en cache puis bascule sur le cache ou la page hors-ligne", async () => {
    let online = true;
    const harness = createHarness(async (input) => {
      const url = new URL(String((input as { url?: string }).url ?? input), ORIGIN);
      if (!online) throw new Error("offline");
      return new BasicResponse(`page:${url.pathname}`);
    });
    await harness.install();

    const onlineResponse = await harness.dispatch({ url: `${ORIGIN}/copilote`, mode: "navigate" });
    expect(await bodyText(onlineResponse)).toBe("page:/copilote");
    expect(await bodyText(harness.stores.get(SHELL_CACHE)?.entries.get("/") ?? null)).toBe("page:/copilote");

    online = false;
    const offlineResponse = await harness.dispatch({ url: `${ORIGIN}/radar`, mode: "navigate" });
    expect(await bodyText(offlineResponse)).toBe("page:/copilote");
  });

  it("affiche la page hors-ligne précachée quand la coquille n'est pas encore en cache", async () => {
    // Seule la page hors-ligne est précachée : la coquille « / » échoue.
    const shellOnlyOffline = createHarness(async (input) => {
      const url = new URL(String((input as { url?: string }).url ?? input), ORIGIN);
      if (url.pathname === "/offline.html") return new BasicResponse("<html>page hors-ligne</html>");
      throw new Error("offline");
    });
    await shellOnlyOffline.install();
    const fallback = await shellOnlyOffline.dispatch({ url: `${ORIGIN}/inconnu`, mode: "navigate" });
    expect(await bodyText(fallback)).toBe("<html>page hors-ligne</html>");

    const empty = createHarness(async () => {
      throw new Error("offline");
    });
    const unavailable = await empty.dispatch({ url: `${ORIGIN}/`, mode: "navigate" });
    expect(unavailable?.status).toBe(503);
    expect(await bodyText(unavailable)).toBe("Hors ligne");
  });

  it("n'intercepte jamais les API, le Service Worker, les requêtes non-GET ni les origines externes", async () => {
    const harness = createHarness(async () => new BasicResponse("ok"));
    await harness.install();
    expect(await harness.dispatch({ url: `${ORIGIN}/api/health` })).toBeNull();
    expect(await harness.dispatch({ url: `${ORIGIN}/sw.js` })).toBeNull();
    expect(await harness.dispatch({ url: `${ORIGIN}/assets/index-abc.js`, method: "POST" })).toBeNull();
    expect(await harness.dispatch({ url: "https://rqfmlnxkrnbldcktoeph.supabase.co/rest/v1/access_requests" })).toBeNull();
    expect(await harness.dispatch({ url: "https://accounts.google.com/gsi/client" })).toBeNull();
    expect(harness.stores.get(ASSET_CACHE)).toBeUndefined();
    expect(harness.stores.get(SHELL_CACHE)?.entries.has("/api/health")).toBe(false);
  });

  it("sert les assets versionnés en cache d'abord puis hors-ligne", async () => {
    let online = true;
    const calls: string[] = [];
    const harness = createHarness(async (input) => {
      const url = new URL(String((input as { url?: string }).url ?? input), ORIGIN);
      calls.push(url.pathname);
      if (!online) throw new Error("offline");
      return new BasicResponse(`asset:${url.pathname}`);
    });

    const first = await harness.dispatch({ url: `${ORIGIN}/assets/index-abc.js` });
    expect(await bodyText(first)).toBe("asset:/assets/index-abc.js");
    const second = await harness.dispatch({ url: `${ORIGIN}/assets/index-abc.js` });
    expect(await bodyText(second)).toBe("asset:/assets/index-abc.js");
    expect(calls.filter((item) => item === "/assets/index-abc.js")).toHaveLength(1);

    online = false;
    const cached = await harness.dispatch({ url: `${ORIGIN}/assets/index-abc.js` });
    expect(await bodyText(cached)).toBe("asset:/assets/index-abc.js");
    const missing = await harness.dispatch({ url: `${ORIGIN}/assets/inconnu.js` });
    expect(missing?.status).toBe(503);
  });

  it("sert les autres fichiers same-origin en réseau puis cache", async () => {
    let online = true;
    const harness = createHarness(async (input) => {
      const url = new URL(String((input as { url?: string }).url ?? input), ORIGIN);
      if (!online) throw new Error("offline");
      return new BasicResponse(`fichier:${url.pathname}`);
    });

    const logo = await harness.dispatch({ url: `${ORIGIN}/aubaine-service-mark.png` });
    expect(await bodyText(logo)).toBe("fichier:/aubaine-service-mark.png");
    online = false;
    const cachedLogo = await harness.dispatch({ url: `${ORIGIN}/aubaine-service-mark.png` });
    expect(await bodyText(cachedLogo)).toBe("fichier:/aubaine-service-mark.png");
    const missing = await harness.dispatch({ url: `${ORIGIN}/guide-inconnu.html` });
    expect(missing?.status).toBe(503);
  });
});

describe("ressources PWA hors-ligne", () => {
  it("fournit une page hors-ligne lisible, en français et en anglais, sans script", () => {
    const html = readFileSync(path.resolve(process.cwd(), "public/offline.html"), "utf8");
    expect(html).toContain('<html lang="fr">');
    expect(html).toContain("Vous êtes hors ligne");
    expect(html).toContain("Try again");
    expect(html).toContain("AUBAINE JOB");
    expect(html).not.toMatch(/<script/i);
  });

  it("conserve un manifeste installable et une CSP compatible Service Worker", () => {
    const manifest = JSON.parse(readFileSync(path.resolve(process.cwd(), "public/manifest.webmanifest"), "utf8"));
    expect(manifest.start_url).toBe("/");
    expect(manifest.display).toBe("standalone");
    expect(Array.isArray(manifest.icons) && manifest.icons.length).toBeGreaterThan(0);
    const csp = SECURITY_HEADERS["content-security-policy"];
    expect(csp).toContain("worker-src 'self' blob:");
    expect(csp).toContain("manifest-src 'self'");
    expect(csp).toContain("default-src 'self'");
  });
});
