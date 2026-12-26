import { readFile } from "node:fs/promises";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

/** Sections de l’espace et titre principal attendu. */
const sections = [
  { nav: "Vue d’ensemble", heading: "Bonjour." },
  { nav: "Mes CVs", heading: "Mes CVs" },
  { nav: "Mes candidatures", heading: "Candidatures" },
  { nav: "Profil maître", heading: "Profil Maître" },
  { nav: "Recherche", heading: "Recherche" },
  { nav: "Préparation", heading: "Préparation" },
  { nav: "Rapports", heading: "Rapports" },
  { nav: "Paramètres", heading: "Paramètres" },
  { nav: "Formation", heading: "Formation gratuite" },
  { nav: "Boussole carrière", heading: "Boussole de carrière" },
  { nav: "Aubaine Talent", heading: "Les RH ont enfin" },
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

  for (const section of sections) {
    await openSection(page, section.nav, section.heading);
    await expect(page.locator("main h1")).toHaveCount(1);
  }

  const loadedAfter = await page.evaluate(() =>
    performance.getEntriesByType("resource").map((entry) => entry.name),
  );
  expect(loadedAfter.some((name) => /CareerCompass/.test(name))).toBe(true);
  expect(loadedAfter.some((name) => /TalentHub/.test(name))).toBe(true);

  await page.locator("nav.main-nav button", { hasText: "Paramètres" }).click();
  await expect(page.locator("main")).toContainText("AUBAINE JOB v1.3.0");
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

test("import d’un export de veille sans envoi de candidature", async ({ page }) => {
  const errors = collectErrors(page);
  await page.goto("/");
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
        title: "Offre d’un domaine non autorisé",
        url: "https://exemple.invalid/offre",
        source: "Inconnu",
        location: "RDC",
        points: 5,
        discoveredAt: "2026-12-25T06:00:00.000Z",
      },
    ],
  });
  await page.getByLabel("Fichier d’export de la veille locale").setInputFiles({
    name: "veille-rdc.json",
    mimeType: "application/json",
    buffer: Buffer.from(veilleFile, "utf8"),
  });
  await expect(page.locator("p.backup-note")).toContainText("1 offre de la veille locale enregistrée pour relecture");
  await expect(page.locator("p.backup-note")).toContainText("Aucune candidature envoyée");

  await page.locator("nav.main-nav button", { hasText: "Mes candidatures" }).click();
  await expect(page.locator("main")).toContainText("Expert SIG / Cartographie (RD Congo)");
  await expect(page.locator("main")).not.toContainText("domaine non autorisé");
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

test("accessibilité WCAG A/AA sur les onze sections", async ({ page }) => {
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
