import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Sections de l’espace et titre principal attendu. */
const sections = [
  { nav: "Vue d’ensemble", heading: "Bonjour." },
  { nav: "Copilote carrière", heading: "Copilote carrière" },
  { nav: "Mes CVs", heading: "Mes CVs" },
  { nav: "Mes candidatures", heading: "Candidatures" },
  { nav: "Profil maître", heading: "Profil Maître" },
  { nav: "Recherche", heading: "Recherche" },
  { nav: "Organisations & communautés", heading: "Organisations & communautés" },
  { nav: "Préparation", heading: "Préparation" },
  { nav: "Rapports", heading: "Rapports" },
  { nav: "Paramètres", heading: "Paramètres" },
  { nav: "Formation gratuite", heading: "Espace AUBAINE Formation gratuit" },
  { nav: "Boussole carrière", heading: "Boussole de carrière" },
  { nav: "Aubaine Talent", heading: "Les RH ont enfin" },
  { nav: "Impact & financements", heading: "AUBAINE IMPACT & Financement" },
] as const;

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(`console: ${message.text()}`);
  });
  return errors;
}

async function openSection(page: Page, nav: string, heading: string) {
  await page.locator("nav.main-nav button", { hasText: nav }).click();
  await expect(page.locator("main h1").first()).toContainText(heading);
}

test("parcours complet des sections, pages différées et mode local", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.locator("main h1")).toContainText("Bonjour.");
  await expect(page.getByText("Mode de démonstration.")).toBeVisible();
  await expect(page.locator(".connection-card")).toContainText("Mode local");

  const loadedBefore = await page.evaluate(() =>
    performance.getEntriesByType("resource").map((entry) => entry.name),
  );
  expect(loadedBefore.some((name) => /CareerCompass/.test(name))).toBe(false);
  expect(loadedBefore.some((name) => /TalentHub/.test(name))).toBe(false);
  expect(loadedBefore.some((name) => /CareerCopilot/.test(name))).toBe(false);

  for (const section of sections) {
    await openSection(page, section.nav, section.heading);
    await expect(page.locator("main h1")).toHaveCount(1);
  }

  await page.locator("nav.main-nav button", { hasText: "Vue d’ensemble" }).click();
  await expect(page.locator(".talent-tile-formation")).toContainText("AUBAINE FORMATION GRATUIT");
  await page.locator(".talent-tile-formation").click();
  await expect(page.locator("main h1").first()).toContainText("Espace AUBAINE Formation gratuit");

  const loadedAfter = await page.evaluate(() =>
    performance.getEntriesByType("resource").map((entry) => entry.name),
  );
  expect(loadedAfter.some((name) => /CareerCompass/.test(name))).toBe(true);
  expect(loadedAfter.some((name) => /TalentHub/.test(name))).toBe(true);

  await page.locator("nav.main-nav button", { hasText: "Paramètres" }).click();
  await expect(page.locator("main")).toContainText("AUBAINE JOB v1.8.0");
  await expect(page.locator(".connection-card")).toContainText("Enregistré sur cet appareil");
  expect(errors).toEqual([]);
});

test("ajout d’une offre, refus des doublons et persistance locale", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator("nav.main-nav button", { hasText: "Mes candidatures" }).click();

  const addOffer = async (role: string, company: string) => {
    await page.getByRole("button", { name: "Ajouter une offre" }).click();
    const dialog = page.getByRole("dialog", { name: "Ajouter une offre" });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel("Intitulé du poste").fill(role);
    await dialog.getByLabel("Entreprise").fill(company);
    await dialog.getByLabel("Contact recruteur").fill("recrutement@exemple-ong.org");
    await dialog.getByRole("button", { name: "Enregistrer", exact: true }).click();
    return dialog;
  };

  await addOffer("Data Manager DHIS2", "ONG Test RDC");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.locator("main")).toContainText("Data Manager DHIS2");
  await expect(page.locator("main")).toContainText("ONG Test RDC");

  await page.reload();
  await page.locator("nav.main-nav button", { hasText: "Mes candidatures" }).click();
  await expect(page.locator("main")).toContainText("Data Manager DHIS2");
  await expect(page.locator("main")).toContainText("ONG Test RDC");

  const dialog = await addOffer("Data Manager DHIS2", "ONG Test RDC");
  await expect(dialog.getByRole("alert")).toContainText("Ce dossier existe déjà");
  await expect(dialog).toBeVisible();
  expect(errors).toEqual([]);
});

test("import d’un export de veille filtré par le profil, sans envoi de candidature", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");

  // Un profil sans aucun rapport avec les offres de la veille : rien n’est ajouté.
  await page.locator("nav.main-nav button", { hasText: "Recherche" }).click();
  const veilleFile = JSON.stringify({
    format: "aubaine-veille-emploi/v1",
    offers: [
      {
        title: "Expert SIG / Cartographie (RD Congo)",
        url: "https://humanitairejobs.org/fr/offre/rw-4242874-expert-sig-cartographie/",
        source: "Humanitaires Jobs",
        location: "RD Congo",
        points: 12,
        discoveredAt: "2026-12-25T06:00:00.000Z",
      },
      {
        title: "Chauffeur poids lourd (Goma)",
        url: "https://humanitairejobs.org/fr/offre/rw-4242875-chauffeur-poids-lourd/",
        source: "Humanitaires Jobs",
        location: "Goma, RDC",
        points: 6,
        discoveredAt: "2026-12-25T06:00:00.000Z",
      },
      {
        title: "Offre d’un domaine non autorisé",
        url: "https://exemple.invalid/offre",
        source: "Inconnu",
        location: "RDC",
        points: 5,
        discoveredAt: "2026-12-25T06:00:00.000Z",
      },
    ],
  });
  const veilleInput = page.getByLabel("Fichier d’export de la veille locale");
  await veilleInput.setInputFiles({
    name: "veille-rdc.json",
    mimeType: "application/json",
    buffer: Buffer.from(veilleFile, "utf8"),
  });
  // Le profil de démonstration ne correspond à aucune offre : aucune fiche créée, message explicite.
  await expect(page.locator("p.backup-note")).toContainText("hors profil");
  await expect(page.locator("p.backup-note")).toContainText("Aucune candidature envoyée");

  // Profil correspondant au poste SIG : seule l’offre en rapport est retenue.
  await page.locator("nav.main-nav button", { hasText: "Profil maître" }).click();
  await page.getByLabel("Titre professionnel").fill("Expert SIG / Cartographie");
  await page.getByLabel("Compétences vérifiées").fill("SIG, cartographie, tableaux de bord");
  await page.getByRole("button", { name: "Enregistrer mon profil" }).click();
  await expect(page.locator("main")).toContainText("Profil enregistré");

  await page.locator("nav.main-nav button", { hasText: "Recherche" }).click();
  await veilleInput.setInputFiles({
    name: "veille-rdc.json",
    mimeType: "application/json",
    buffer: Buffer.from(veilleFile, "utf8"),
  });
  await expect(page.locator("p.backup-note")).toContainText("1 offre de la veille locale enregistrée pour relecture");
  await expect(page.locator("p.backup-note")).toContainText("1 offre hors profil ignorée");
  await expect(page.locator("p.backup-note")).toContainText("Aucune candidature envoyée");

  await page.locator("nav.main-nav button", { hasText: "Mes candidatures" }).click();
  await expect(page.locator("main")).toContainText("Expert SIG / Cartographie (RD Congo)");
  await expect(page.locator("main")).not.toContainText("Chauffeur poids lourd");
  await expect(page.locator("main")).not.toContainText("domaine non autorisé");
  expect(errors).toEqual([]);
});

test("organisations : publication locale et ajout au suivi seulement si le profil correspond", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await page.locator("nav.main-nav button", { hasText: "Organisations & communautés" }).click();
  await expect(page.locator("main h1")).toContainText("Organisations & communautés");

  // Profil correspondant au poste publié ci-dessous.
  await page.locator("nav.main-nav button", { hasText: "Profil maître" }).click();
  await page.getByLabel("Titre professionnel").fill("Data Manager DHIS2");
  await page.getByLabel("Compétences vérifiées").fill("DHIS2, Power BI, SQL");
  await page.getByRole("button", { name: "Enregistrer mon profil" }).click();
  await expect(page.locator("main")).toContainText("Profil enregistré");

  await page.locator("nav.main-nav button", { hasText: "Organisations & communautés" }).click();
  await page.getByRole("button", { name: "Publier une offre" }).click();
  const publishOffer = async (title: string, organization: string, description: string) => {
    await page.getByLabel("Intitulé du poste").fill(title);
    await page.getByLabel(/^Organisation/).fill(organization);
    await page.getByLabel("Type d’organisation").selectOption("company");
    await page.getByLabel("Ville et pays").fill("Kinshasa, RDC");
    await page.getByLabel("Secteur (optionnel)").fill("Santé");
    await page.getByLabel("Date limite (optionnel)").fill("2027-06-30");
    await page.getByLabel("Lien de candidature (optionnel)").fill("https://exemple-entreprise.cd/carrieres");
    await page.getByLabel("Description du poste").fill(description);
    await page.getByRole("button", { name: "Publier l’offre", exact: true }).click();
  };

  await publishOffer(
    "Chauffeur poids lourd",
    "Transport Kinshasa SARL",
    "Conduite et livraison de marchandises pour les clients de l’entreprise.",
  );
  await expect(page.locator(".organization-notice")).toContainText("Offre enregistrée dans ce navigateur");
  const chauffeur = page.locator("article.organization-offer", { hasText: "Chauffeur poids lourd" });
  await expect(chauffeur).toBeVisible();
  await expect(chauffeur).toContainText("Hors profil : non ajoutée à votre suivi");
  await expect(chauffeur.getByRole("button", { name: "Enregistrer et préparer" })).toHaveCount(0);

  await publishOffer(
    "Data Manager DHIS2",
    "ONG Santé Plus",
    "Gestion des données de santé avec DHIS2, tableaux de bord Power BI et requêtes SQL.",
  );
  const dataOffer = page.locator("article.organization-offer", { hasText: "Data Manager DHIS2" });
  await expect(dataOffer).toContainText("Correspond à votre profil");
  await dataOffer.getByRole("button", { name: "Enregistrer et préparer" }).click();
  await expect(page.locator("main h1")).toContainText("Préparation");

  await page.locator("nav.main-nav button", { hasText: "Mes candidatures" }).click();
  await expect(page.locator("main")).toContainText("Data Manager DHIS2");
  await expect(page.locator("main")).toContainText("ONG Santé Plus");
  await expect(page.locator("main")).not.toContainText("Chauffeur poids lourd");

  // L’offre locale est conservée dans ce navigateur et peut être supprimée par son auteur.
  await page.locator("nav.main-nav button", { hasText: "Organisations & communautés" }).click();
  const ownOffer = page.locator("article.organization-offer", { hasText: "Chauffeur poids lourd" });
  await ownOffer.getByRole("button", { name: "Supprimer" }).click();
  await expect(page.locator("main")).not.toContainText("Chauffeur poids lourd");
  expect(errors).toEqual([]);
});

test("lien d’évitement et navigation clavier", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("main h1")).toContainText("Bonjour.");
  await page.keyboard.press("Tab");
  const skipLink = page.locator("a.skip-link");
  await expect(skipLink).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();

  const reportsNav = page.locator("nav.main-nav button", { hasText: "Rapports" });
  await reportsNav.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("main h1")).toContainText("Rapports");
  await expect(reportsNav).toHaveAttribute("aria-current", "page");
});

test("export HTML du rapport généré dans le navigateur", async ({ page }) => {
  await page.goto("/");
  await openSection(page, "Rapports", "Rapports");
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "Exporter HTML" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^aubaine-job-rapport.*\.html$/);
  const filePath = await download.path();
  const html = await readFile(filePath, "utf8");
  expect(html).toContain("<!doctype html>");
  expect(html).toContain("Rapport des candidatures");
  expect(html).toContain("Entreprise exemple A");
});

test.describe("affichage mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("menu mobile, navigation et absence de débordement horizontal", async ({ page }) => {
    const errors = collectErrors(page);
    await page.goto("/");
    await expect(page.locator("main h1")).toContainText("Bonjour.");
    await expect(page.locator(".sidebar")).not.toHaveClass(/sidebar-open/);

    await page.getByRole("button", { name: "Ouvrir le menu" }).click();
    await expect(page.locator(".sidebar")).toHaveClass(/sidebar-open/);
    await page.locator("nav.main-nav button", { hasText: "Recherche" }).click();
    await expect(page.locator("main h1")).toContainText("Recherche");
    await expect(page.locator(".sidebar")).not.toHaveClass(/sidebar-open/);
    await expect(page.getByRole("button", { name: "Ouvrir le menu" })).toBeVisible();

    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow).toBeLessThanOrEqual(1);
    expect(errors).toEqual([]);
  });
});

test("changement de langue FR/EN persistant après rechargement", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  await page.locator("nav.main-nav button", { hasText: "Paramètres" }).click();
  const languageSelect = page.getByLabel("Langue");
  await expect(languageSelect).toHaveValue("fr");
  await languageSelect.selectOption("en");
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("main h1")).toHaveText("Settings");
  await expect(page.locator("nav.main-nav button", { hasText: "My applications" })).toBeVisible();

  await page.locator("nav.main-nav button", { hasText: "Overview" }).click();
  await expect(page.locator("main h1")).toContainText("Hello");
  await expect(page.locator("main")).toContainText("Recent activity");

  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("main h1")).toContainText("Hello");
  await expect(page.locator("nav.main-nav button", { hasText: "Overview" })).toBeVisible();

  await page.locator("nav.main-nav button", { hasText: "Settings" }).click();
  await page.getByLabel("Language").selectOption("fr");
  await expect(page.locator("main h1")).toHaveText("Paramètres");
  await expect(page.locator("html")).toHaveAttribute("lang", "fr");
  expect(errors).toEqual([]);
});

test("AUBAINE IMPACT : lien direct /impact, projet, budget et persistance", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/impact");
  await expect(page.locator("main h1").first()).toContainText("AUBAINE IMPACT & Financement");
  await expect(page.locator("main")).toContainText("aucune candidature ni demande de financement n’est envoyée");
  await page.getByRole("button", { name: "Projet vierge", exact: true }).click();
  await expect(page.locator("main h1").first()).toContainText("AUBAINE IMPACT & Financement");
  await page.getByLabel("Titre du projet").fill("Eau saine au Nord-Kivu");
  await page.getByRole("button", { name: "Ajouter une ligne" }).click();
  await page.getByLabel("Libellé").fill("Forage équipé");
  await page.getByLabel("Quantité").fill("2");
  await page.getByLabel("Coût unitaire").fill("1500");
  await page.getByRole("button", { name: "Enregistrer le projet" }).click();
  await expect(page.getByText("Projet enregistré.")).toBeVisible();
  await expect(page.locator(".impact-total")).toContainText("3");
  await page.getByRole("button", { name: "Retour aux projets" }).first().click();
  await expect(page.locator(".impact-card h3")).toContainText("Eau saine au Nord-Kivu");
  await page.reload();
  await expect(page.locator("main h1").first()).toContainText("AUBAINE IMPACT & Financement");
  await page.getByRole("tab", { name: "Projets" }).click();
  await expect(page.locator(".impact-card h3")).toContainText("Eau saine au Nord-Kivu");
  await expect(page).toHaveURL(/\/impact$/);
  expect(errors).toEqual([]);
});

test("Copilote carrière : lien direct /copilote, briefing, radar et simulateur STAR", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/copilote");
  await expect(page.locator("main h1").first()).toContainText("Copilote carrière");
  await expect(page).toHaveURL(/\/copilote$/);
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(3);

  // Navigation clavier ARIA : flèches, Fin, débordement circulaire.
  await tabs.nth(0).focus();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(1)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(1)).toBeFocused();
  const radar = page.locator("#cp-panel-radar");
  await expect(radar).toBeVisible();
  await expect(radar).toContainText("indice d’opportunité");
  await page.keyboard.press("End");
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(2)).toBeFocused();
  await page.keyboard.press("ArrowRight");
  await expect(tabs.nth(0)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(0)).toBeFocused();
  await page.keyboard.press("ArrowLeft");
  await expect(tabs.nth(2)).toHaveAttribute("aria-selected", "true");
  await expect(tabs.nth(2)).toBeFocused();

  await expect(page.locator("#cp-panel-simulator")).toBeVisible();
  const simulator = page.locator("#cp-panel-simulator");
  await expect(simulator).toBeVisible();
  await expect(simulator.getByLabel("Offre à préparer")).toBeVisible();
  const firstAnswer = simulator.locator("textarea.cp-answer").first();
  await simulator.getByRole("button", { name: "Analyser ma réponse" }).first().click();
  await expect(simulator.locator(".cp-error").first()).toBeVisible();
  await firstAnswer.fill(
    "Lorsque j’étais chargée de suivi dans une ONG à Goma, ma mission était de consolider les rapports de 12 structures de santé. J’ai conçu un tableau de bord DHIS2, formé 8 agents et automatisé 5 rapports. Résultat : le délai est passé de 5 jours à 1 jour, avec 95 % de complétude.",
  );
  await simulator.getByRole("button", { name: "Analyser ma réponse" }).first().click();
  await expect(simulator.locator(".cp-eval").first()).toBeVisible();
  await expect(simulator.locator(".cp-eval-score strong").first()).toHaveText(/\d+/);

  await page.reload();
  await expect(page.locator("main h1").first()).toContainText("Copilote carrière");
  await page.getByRole("tab", { name: "Simulateur d’entretien" }).click();
  await expect(page.locator("#cp-panel-simulator .cp-eval").first()).toBeVisible();
  expect(errors).toEqual([]);
});

test("Copilote carrière : exports .ics et plan d’action, transparence du score et comparaison d’offres", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/copilote");
  await expect(page.locator("main h1").first()).toContainText("Copilote carrière");

  // Prépare des échéances futures réelles pour vérifier les exports sans dépendre de la date du jour.
  const seeded = await page.evaluate(() => {
    const key = "capemploi360-workspace-v1";
    const workspace = JSON.parse(localStorage.getItem(key) ?? "null") as {
      applications?: Array<Record<string, unknown>>;
    } | null;
    if (!workspace || !Array.isArray(workspace.applications) || workspace.applications.length < 3) return false;
    workspace.applications = workspace.applications.map((app, index) =>
      index === 0
        ? {
            ...app,
            status: "submitted",
            appliedAt: "2027-01-01",
            followUpAt: "2099-01-15",
            notes: "Échéance : 2099-02-20\nExemple de test pour l’agenda.",
          }
        : index === 1
          ? { ...app, followUpAt: "2099-03-01" }
          : app,
    );
    localStorage.setItem(key, JSON.stringify(workspace));
    return true;
  });
  expect(seeded).toBe(true);
  await page.reload();
  await expect(page.locator("main h1").first()).toContainText("Copilote carrière");

  const exportBar = page.locator(".cp-export-bar");
  await expect(exportBar).toBeVisible();
  await expect(exportBar.getByRole("button", { name: "Agenda (.ics · 3)" })).toBeEnabled();

  const planDownloadPromise = page.waitForEvent("download");
  await exportBar.getByRole("button", { name: /Plan d’action \(HTML\)/ }).click();
  const planDownload = await planDownloadPromise;
  expect(planDownload.suggestedFilename()).toMatch(/^aubaine-job-action-plan-\d{4}-\d{2}-\d{2}\.html$/);
  const planPath = await planDownload.path();
  const planHtml = await readFile(planPath, "utf8");
  expect(planHtml).toContain("Plan d’action du jour");
  expect(planHtml).toContain("Chargé·e de projet junior");
  expect(planHtml).toContain("ni une probabilité de réponse");
  expect(planHtml).not.toMatch(/<script/i);

  const icsDownloadPromise = page.waitForEvent("download");
  await exportBar.getByRole("button", { name: /Agenda \(\.ics · 3\)/ }).click();
  const icsDownload = await icsDownloadPromise;
  expect(icsDownload.suggestedFilename()).toMatch(/^aubaine-job-calendar-\d{4}-\d{2}-\d{2}\.ics$/);
  const icsPath = await icsDownload.path();
  const icsText = await readFile(icsPath, "utf8");
  expect(icsText).toContain("BEGIN:VCALENDAR\r\n");
  expect(icsText).toContain("DTSTART;VALUE=DATE:20990115");
  expect(icsText).toContain("DTSTART;VALUE=DATE:20990220");
  expect(icsText).toContain("DTSTART;VALUE=DATE:20990301");
  expect(icsText.match(/BEGIN:VEVENT/g)).toHaveLength(3);
  expect(icsText.endsWith("END:VCALENDAR\r\n")).toBe(true);
  await expect(exportBar.locator(".cp-export-status")).toHaveText("Agenda téléchargé (3 événements).");

  await page.getByRole("tab", { name: "Radar d’opportunités" }).click();
  const radar = page.locator("#cp-panel-radar");
  await expect(radar).toBeVisible();

  // Transparence du score : les 5 pondérations et la somme de chaque dossier sont explicites.
  await expect(radar.locator(".cp-weights-list li")).toHaveCount(5);
  await expect(radar.locator(".cp-weight-max")).toHaveText(["30 pts", "20 pts", "25 pts", "15 pts", "10 pts"]);
  await expect(radar.locator(".cp-weights")).toContainText("Comment l’indice est calculé");
  const radarCards = radar.locator(".cp-radar-card");
  const cardCount = await radarCards.count();
  expect(cardCount).toBeGreaterThanOrEqual(3);
  await expect(radar.locator(".cp-factor-sum")).toHaveCount(cardCount);
  const firstSum = await radar.locator(".cp-factor-sum").first().innerText();
  expect(firstSum).toMatch(/^Somme des 5 facteurs : \d+ \+ \d+ \+ \d+ \+ \d+ \+ \d+ = \d+\/100$/);
  const sumTotal = Number(firstSum.match(/= (\d+)\/100$/)?.[1] ?? -1);
  const partsTotal = firstSum
    .replace(/^Somme des 5 facteurs : /, "")
    .split(" = ")[0]
    .split(" + ")
    .map(Number)
    .reduce((sum, value) => sum + value, 0);
  expect(sumTotal).toBe(Math.min(100, partsTotal));

  // Comparaison : 2 offres cochées, tableau côte à côte et meilleurs scores signalés.
  const compare = radar.locator(".cp-compare");
  await expect(compare).toContainText("Comparer 2 à 3 offres");
  await expect(compare).toContainText("Sélectionnez au moins 2 offres");
  await expect(compare.locator(".cp-compare-table")).toHaveCount(0);
  const boxes = radar.locator(".cp-compare-toggle input[type=checkbox]");
  await expect(boxes).toHaveCount(cardCount);
  await boxes.nth(0).check();
  await boxes.nth(1).check();
  await expect(compare.locator(".cp-compare-table")).toBeVisible();
  await expect(compare.locator("thead th")).toHaveCount(3);
  await expect(compare.locator("tbody th")).toHaveText([
    "Indice d’opportunité",
    "Adéquation",
    "Délai",
    "Dossier",
    "Canal",
    "Étape",
    "Statut",
    "Prochaine étape",
  ]);
  await expect(compare.locator(".cp-compare-best").first()).toBeVisible();
  if (cardCount >= 3) {
    // Une troisième offre peut être ajoutée ; au-delà de trois, la case est désactivée.
    await boxes.nth(2).check();
    await expect(compare.locator("thead th")).toHaveCount(4);
    await expect(compare).toContainText("Trois offres au maximum.");
    if (cardCount > 3) await expect(boxes.nth(3)).toBeDisabled();
  }

  const axe = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  expect(axe.violations).toEqual([]);

  await compare.getByRole("button", { name: "Tout effacer" }).click();
  await expect(compare.locator(".cp-compare-table")).toHaveCount(0);
  await expect(boxes.nth(0)).not.toBeChecked();
  if (cardCount >= 3) await expect(boxes.nth(2)).not.toBeChecked();
  expect(errors).toEqual([]);
});

test("PWA : page hors-ligne, Service Worker déclaré et bandeau hors-ligne", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("main h1")).toContainText("Bonjour.");
  await expect(page.locator(".offline-notice")).toHaveCount(0);

  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await expect(page.locator(".offline-notice")).toBeVisible();
  await expect(page.locator(".offline-notice")).toContainText("Hors ligne.");
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.locator(".offline-notice")).toHaveCount(0);

  const sw = await page.request.get("/sw.js");
  expect(sw.status()).toBe(200);
  expect(sw.headers()["content-type"] ?? "").toContain("javascript");
  const swText = await sw.text();
  expect(swText).toContain("/offline.html");
  expect(swText).toContain('addEventListener("fetch"');
  expect(swText).toContain("aubaine-job-shell-v1");

  const offlinePage = await page.request.get("/offline.html");
  expect(offlinePage.status()).toBe(200);
  const offlineHtml = await offlinePage.text();
  expect(offlineHtml).toContain("Vous êtes hors ligne");
  expect(offlineHtml).toContain("AUBAINE JOB");
  expect(offlineHtml).not.toMatch(/<script/i);

  await page.goto("/offline.html");
  await expect(page.locator("h1")).toContainText("Vous êtes hors ligne");
  await expect(page.getByRole("link", { name: "Réessayer / Try again" })).toBeVisible();
});

test("accessibilité WCAG A/AA sur toutes les sections", async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto("/");
  await expect(page.locator("main h1")).toContainText("Bonjour.");
  const violations: { section: string; id: string; targets: string[] }[] = [];
  for (const section of sections) {
    await openSection(page, section.nav, section.heading);
    if (section.nav === "Aubaine Talent" || section.nav === "Boussole carrière") {
      await page.waitForTimeout(400);
    }
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    for (const violation of results.violations) {
      violations.push({
        section: section.nav,
        id: violation.id,
        targets: violation.nodes.slice(0, 3).map((node) => node.target.join(" ")),
      });
    }
  }
  expect(violations).toEqual([]);
});
