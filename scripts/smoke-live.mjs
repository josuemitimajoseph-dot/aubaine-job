#!/usr/bin/env node
/**
 * Contrôle de santé de la production AUBAINE JOB.
 * Vérifie la page d'accueil, l'asset JS principal, le guide, le manifeste, les en-têtes de
 * sécurité et le refus des endpoints protégés sans session. Sans dépendance externe.
 *
 * Usage : node scripts/smoke-live.mjs [url-de-base]
 */
const BASE = (process.argv[2] || process.env.AUBAINE_JOB_URL || "https://aubaine-job.josuemitimajoseph.workers.dev").replace(/\/$/, "");
const failures = [];
const results = [];

function check(label, condition, detail = "") {
  results.push(`${condition ? "OK " : "ÉCHEC"} ${label}${detail ? ` — ${detail}` : ""}`);
  if (!condition) failures.push(label);
}

async function get(path, init) {
  const response = await fetch(`${BASE}${path}`, { redirect: "follow", ...init });
  return response;
}

try {
  const health = await get("/api/health");
  const healthBody = await health.json().catch(() => null);
  check("/api/health répond 200", health.status === 200, `HTTP ${health.status}`);
  check("/api/health confirme le service", healthBody?.ok === true && healthBody?.service === "aubaine-job");

  const home = await get("/");
  const html = await home.text();
  const csp = home.headers.get("content-security-policy") || "";
  check("/ répond 200", home.status === 200, `HTTP ${home.status}`);
  check("CSP présente sur la page d'accueil", csp.includes("default-src 'self'") && csp.includes("frame-ancestors 'none'"));
  check("X-Frame-Options: DENY", home.headers.get("x-frame-options") === "DENY");
  check("X-Content-Type-Options: nosniff", home.headers.get("x-content-type-options") === "nosniff");
  check("Referrer-Policy présente", Boolean(home.headers.get("referrer-policy")));
  check("Permissions-Policy présente", Boolean(home.headers.get("permissions-policy")));

  const asset = html.match(/assets\/[A-Za-z0-9_.-]+\.js/)?.[0];
  check("Asset JS principal référencé", Boolean(asset), asset || "introuvable");
  let mainScript = "";
  if (asset) {
    const js = await get(`/${asset}`);
    const type = js.headers.get("content-type") || "";
    mainScript = await js.text();
    check(`Asset ${asset} servi en JavaScript`, js.status === 200 && type.includes("javascript"), `HTTP ${js.status}, ${type}`);
  }

  const guide = await get("/guide-aubaine-job.html");
  const guideHtml = await guide.text();
  check("Guide HTML répond 200", guide.status === 200 && guideHtml.includes("AUBAINE JOB"), `HTTP ${guide.status}`);

  const admin = await get("/admin-acces.html");
  const adminHtml = await admin.text();
  check("Espace accès concepteur servi", admin.status === 200 && adminHtml.includes("AUBAINE JOB · ESPACE CONCEPTEUR"), `HTTP ${admin.status}`);
  const adminJs = await get("/admin-acces.js");
  const adminScript = await adminJs.text();
  check("Console concepteur (issue_access_code) servie",
    adminJs.status === 200 && (adminJs.headers.get("content-type") || "").includes("javascript") &&
    adminScript.includes("issue_access_code") && adminScript.includes("is_app_owner"), `HTTP ${adminJs.status}`);

  const manifest = await get("/manifest.webmanifest");
  const manifestBody = await manifest.json().catch(() => null);
  check("Manifeste PWA valide", manifest.status === 200 && Boolean(manifestBody?.name), `HTTP ${manifest.status}`);

  const sw = await get("/sw.js");
  const swType = sw.headers.get("content-type") || "";
  const swText = await sw.text();
  check("Service Worker /sw.js servi en JavaScript",
    sw.status === 200 && swType.includes("javascript") &&
    swText.includes("/offline.html") && swText.includes('addEventListener("fetch"'),
    `HTTP ${sw.status}, ${swType}`);
  const offline = await get("/offline.html");
  const offlineHtml = await offline.text();
  check("Page hors-ligne /offline.html servie",
    offline.status === 200 && offlineHtml.includes("Vous êtes hors ligne") && offlineHtml.includes("AUBAINE JOB"),
    `HTTP ${offline.status}`);
  check("Bundle principal : enregistrement du Service Worker",
    Boolean(asset) && mainScript.includes("serviceWorker") && mainScript.includes("/sw.js"));

  const impactRoute = await get("/impact");
  const impactHtml = await impactRoute.text();
  check("Lien direct /impact servi par l'application", impactRoute.status === 200 && impactHtml.includes("assets/"), `HTTP ${impactRoute.status}`);
  const impactApi = await get("/api/impact/generate", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  check("/api/impact/generate refusé sans session (401)", impactApi.status === 401, `HTTP ${impactApi.status}`);

  const copilotRoute = await get("/copilote");
  const copilotHtml = await copilotRoute.text();
  check("Lien direct /copilote servi par l'application", copilotRoute.status === 200 && copilotHtml.includes("assets/"), `HTTP ${copilotRoute.status}`);
  const copilotChunk = mainScript.match(/assets\/CareerCopilot-[A-Za-z0-9_-]+\.js/)?.[0];
  check("Chunk du Copilote référencé par l'application", Boolean(copilotChunk), copilotChunk || "introuvable");
  if (copilotChunk) {
    const chunk = await get(`/${copilotChunk}`);
    const chunkType = chunk.headers.get("content-type") || "";
    const chunkText = await chunk.text();
    check(`Chunk ${copilotChunk} servi en JavaScript`,
      chunk.status === 200 && chunkType.includes("javascript") &&
      chunkText.includes("Copilote carri") && chunkText.includes("Comparer 2 à 3 offres"),
      `HTTP ${chunk.status}, ${chunkType}`);
  }

  const discovery = await get("/api/jobs/discover", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  check("/api/jobs/discover refusé sans session (401)", discovery.status === 401, `HTTP ${discovery.status}`);
  const parseText = await get("/api/offers/parse-text", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  check("/api/offers/parse-text refusé sans session (401)", parseText.status === 401, `HTTP ${parseText.status}`);

  const offers = await get("/api/org/offers");
  check("/api/org/offers refusé sans session (401)", offers.status === 401, `HTTP ${offers.status}`);
  const importUrl = await get("/api/offers/import-url", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
  check("/api/offers/import-url refusé sans session (401)", importUrl.status === 401, `HTTP ${importUrl.status}`);
  const publishOffer = await get("/api/org/offers", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{}",
  });
  check("/api/org/offers publication refusée sans session (401)", publishOffer.status === 401, `HTTP ${publishOffer.status}`);
} catch (error) {
  check("Exécution du contrôle", false, error instanceof Error ? error.message : String(error));
}

console.log(`Contrôle production : ${BASE}`);
for (const line of results) console.log(`  ${line}`);
if (failures.length) {
  console.error(`\n${failures.length} contrôle(s) en échec : ${failures.join(", ")}`);
  process.exit(1);
}
console.log(`\nTous les contrôles sont passés (${results.length}).`);
