import { afterEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import { DEMO_APPLICATIONS } from "./demo-data";
import {
  createDocxCv,
  createDocxReport,
  createHtmlReport,
  downloadBlob,
  filterApplicationsByDate,
  isFollowUpDue,
} from "./report";

describe("filterApplicationsByDate", () => {
  it("filters by the actual application date and includes all when the date is blank", () => {
    expect(filterApplicationsByDate(DEMO_APPLICATIONS, "2026-11-12").map((item) => item.id)).toEqual(["demo-3"]);
    expect(filterApplicationsByDate(DEMO_APPLICATIONS, "")).toHaveLength(3);
    expect(filterApplicationsByDate(DEMO_APPLICATIONS, "2026-11-13")).toEqual([]);
  });
});

describe("createHtmlReport", () => {
  it("escapes user-entered content before placing it in the export", () => {
    const report = createHtmlReport(
      [{ ...DEMO_APPLICATIONS[0], company: "<script>alert(1)</script>" }],
      "",
    );
    expect(report).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(report).not.toContain("<script>alert(1)</script>");
  });

  it("affiche un état vide lisible et les dossiers non évalués", () => {
    const empty = createHtmlReport([], "");
    expect(empty).toContain("Toutes les dates");
    expect(empty).toContain("0 dossier(s)");
    expect(empty).toContain("Aucun dossier pour cette période.");

    const unrated = createHtmlReport([{
      ...DEMO_APPLICATIONS[0],
      matchScore: null,
      appliedAt: "",
      followUpAt: "",
      source: "",
      url: "",
    }], "2026-11-12");
    expect(unrated).toContain("Filtre par date de candidature : 2026-11-12");
    expect(unrated).toContain("Non évalué");
    expect(unrated).toContain("<td>—</td>");
  });

  it("rend la source et la relance auditables sans exécuter un lien saisi", () => {
    const report = createHtmlReport([{
      ...DEMO_APPLICATIONS[0],
      source: "Site <tiers>",
      url: "javascript:alert('x')<img src=x>",
      followUpAt: "2026-11-21",
    }], "");
    expect(report).toContain("Relance prévue");
    expect(report).toContain("2026-11-21");
    expect(report).toContain("Site &lt;tiers&gt;");
    expect(report).toContain("javascript:alert(&#39;x&#39;)&lt;img src=x&gt;");
    expect(report).not.toContain("<img src=x>");
    expect(report).toContain("ne prouve pas que le site employeur a reçu");
  });
});

describe("isFollowUpDue", () => {
  it("signale les échéances passées ou du jour seulement sur les dossiers actifs", () => {
    const item = { ...DEMO_APPLICATIONS[0], followUpAt: "2026-11-21", status: "follow_up" as const };
    expect(isFollowUpDue(item, "2026-11-21")).toBe(true);
    expect(isFollowUpDue(item, "2026-11-22")).toBe(true);
    expect(isFollowUpDue(item, "2026-11-20")).toBe(false);
    expect(isFollowUpDue({ ...item, status: "closed" }, "2026-11-22")).toBe(false);
    expect(isFollowUpDue({ ...item, status: "rejected" }, "2026-11-22")).toBe(false);
    expect(isFollowUpDue({ ...item, status: "offer_received" }, "2026-11-22")).toBe(false);
    expect(isFollowUpDue({ ...item, followUpAt: "" }, "2026-11-22")).toBe(false);
  });
});

describe("createDocxReport", () => {
  it("creates a Word document with only the filtered records", async () => {
    const records = filterApplicationsByDate(DEMO_APPLICATIONS, "2026-11-12");
    const blob = await createDocxReport(records, "2026-11-12");
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(blob.size).toBeGreaterThan(500);
  });

  it("gère un rapport vide et des dossiers sans score", async () => {
    const blob = await createDocxReport([{ ...DEMO_APPLICATIONS[0], matchScore: null }], "");
    expect(blob.size).toBeGreaterThan(500);
  });
});

describe("createDocxCv", () => {
  const cv = {
    fullName: "Josué Mitima",
    headline: "Data Manager",
    email: "josue@example.com",
    phone: "+243 000 000 000",
    city: "Bukavu",
    country: "RDC",
    summary: "Profil data.",
    skills: "SQL\nPower BI",
    experience: "8 ans d’expérience",
    education: "Informatique",
    certifications: "DHIS2",
    otherQualifications: "Formation continue",
    languages: "Français, anglais",
    achievements: "Tableaux de bord",
  };

  it("produit un CV Word complet avec toutes les rubriques", async () => {
    const blob = await createDocxCv(cv);
    expect(blob.type).toBe("application/vnd.openxmlformats-officedocument.wordprocessingml.document");
    expect(blob.size).toBeGreaterThan(1000);
  });

  it("nettoie les tics d'écriture IA avant la génération du Word", async () => {
    const blob = await createDocxCv({
      ...cv,
      fullName: "Crucial Delve",
      summary: "Il convient de noter que ce profil crucial exploite pleinement les données.",
    });
    const zip = await JSZip.loadAsync(await blob.arrayBuffer());
    const xml = await zip.file("word/document.xml")?.async("string");
    expect(xml).toContain("Crucial Delve");
    expect(xml).toContain("Ce profil important utilise les données");
    expect(xml).not.toContain("Il convient de noter");
  });

  it("produit un CV minimal sans rubriques vides", async () => {
    const blob = await createDocxCv({
      ...cv,
      fullName: "",
      headline: "",
      email: "",
      phone: "",
      city: "",
      country: "",
      summary: "",
      skills: "",
      experience: "",
      education: "",
      certifications: "",
      otherQualifications: "",
      languages: "",
      achievements: "",
    });
    expect(blob.size).toBeGreaterThan(500);
  });
});

describe("downloadBlob", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("déclenche le téléchargement puis libère l’URL temporaire", () => {
    const anchor = { href: "", download: "", click: vi.fn() };
    const createObjectURL = vi.fn(() => "blob:test");
    const revokeObjectURL = vi.fn();
    const setTimeout = vi.fn((callback: () => void) => {
      callback();
      return 0;
    });
    vi.stubGlobal("URL", { createObjectURL, revokeObjectURL });
    vi.stubGlobal("document", { createElement: vi.fn(() => anchor) });
    vi.stubGlobal("window", { setTimeout });

    const blob = new Blob(["contenu"], { type: "text/plain" });
    downloadBlob(blob, "rapport.html");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(anchor.href).toBe("blob:test");
    expect(anchor.download).toBe("rapport.html");
    expect(anchor.click).toHaveBeenCalledOnce();
    expect(setTimeout).toHaveBeenCalledWith(expect.any(Function), 1000);
    expect(revokeObjectURL).toHaveBeenCalledWith("blob:test");
  });
});
