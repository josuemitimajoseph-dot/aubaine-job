import { describe, expect, it } from "vitest";
import {
  AI_WRITING_CATEGORIES,
  HUMAN_WRITING_RULES,
  detectAiWriting,
  rewriteAiWriting,
  rewriteFields,
} from "./ai-writing";

describe("detectAiWriting", () => {
  it("renvoie un rapport propre et vide pour un texte sans tic", () => {
    const report = detectAiWriting("");
    expect(report.score).toBe(0);
    expect(report.level).toBe("clean");
    expect(report.words).toBe(0);
    expect(report.findings).toEqual([]);
    for (const category of AI_WRITING_CATEGORIES) expect(report.counts[category]).toBe(0);
  });

  it("ne signale rien dans un paragraphe de CV factuel", () => {
    const report = detectAiWriting(
      "Analyste de données avec 8 ans d'expérience dans la collecte et la validation des données de santé en RDC. " +
      "Je gère DHIS2, KoboToolbox et Power BI. J'ai formé 20 agents terrain à Bukavu.\n" +
      "Licence en Sciences Commerciales — ISECOF, Bukavu | 2022\n2020 — 2022",
    );
    expect(report.findings).toEqual([]);
    expect(report.level).toBe("clean");
  });

  it("détecte le vocabulaire IA en français et en anglais", () => {
    const fr = detectAiWriting("Une approche holistique et cruciale, une vraie synergie.");
    expect(fr.findings.some((item) => item.category === "vocabulary" && item.match === "holistique")).toBe(true);
    expect(fr.findings.some((item) => item.match === "cruciale")).toBe(true);
    expect(fr.findings.some((item) => item.match === "synergie")).toBe(true);

    const en = detectAiWriting("We delve into a seamless, robust and pivotal tapestry.");
    for (const word of ["delve", "seamless", "robust", "pivotal", "tapestry"]) {
      expect(en.findings.some((item) => item.match.toLowerCase() === word)).toBe(true);
    }
  });

  it("détecte l'emphase artificielle, les dérobades et les attributions vagues", () => {
    const text =
      "Dans un monde en constante évolution, ce projet joue un rôle crucial et témoigne de l'engagement de l'équipe. " +
      "Il convient de noter que selon plusieurs experts, il est largement admis que le suivi est essentiel.";
    const report = detectAiWriting(text);
    expect(report.counts.significance).toBeGreaterThanOrEqual(3);
    expect(report.counts.hedging).toBeGreaterThanOrEqual(1);
    expect(report.counts.weasel).toBeGreaterThanOrEqual(1);
    expect(report.findings.some((item) => item.message.includes("rôle crucial"))).toBe(true);
  });

  it("détecte les parallélismes négatifs et la règle de trois", () => {
    const parallel = detectAiWriting("Non seulement je gère les bases, mais aussi les tableaux de bord. L'équipe est attentive, autonome et solidaire.");
    expect(parallel.counts.parallelism).toBeGreaterThanOrEqual(1);
    expect(parallel.counts["rule-of-three"]).toBeGreaterThanOrEqual(1);

    const en = detectAiWriting("It's not just a tool, it's a new way of working.");
    expect(en.counts.parallelism).toBeGreaterThanOrEqual(1);
  });

  it("signale les tirets cadratins de prose mais pas ceux des lignes de CV", () => {
    const prose = detectAiWriting("Le suivi — surtout les bases — reste simple.");
    expect(prose.counts["em-dash"]).toBe(2);
    expect(prose.findings.filter((item) => item.category === "em-dash").every((item) => item.severity === "medium")).toBe(true);

    const cv = detectAiWriting("Data Manager — ONG Exemple | 2022 — 2024");
    expect(cv.counts["em-dash"]).toBe(0);
  });

  it("détecte conclusions toutes faites, formules de chatbot, placeholders et Markdown", () => {
    const text =
      "En conclusion, n'hésitez pas à me contacter. Malgré ces défis, le dossier [à compléter] avance XX/XX.\n" +
      "- **Compétences :** SQL";
    const report = detectAiWriting(text);
    expect(report.counts.conclusion).toBeGreaterThanOrEqual(2);
    expect(report.counts.placeholder).toBeGreaterThanOrEqual(2);
    expect(report.counts.formatting).toBeGreaterThanOrEqual(1);
  });

  it("ignore les puces factuelles de CV et la mise en forme Markdown attendue", () => {
    const cv = "- **Data Manager** | OMS\n- Administré, configuré et soutenu les outils terrain.\n- transmission, contrôle et archivage.";
    expect(detectAiWriting(cv, { markdown: true }).findings).toEqual([]);
    expect(detectAiWriting("- Administré, configuré et soutenu les outils terrain.\n- transmission, contrôle et archivage.").findings).toEqual([]);
    expect(detectAiWriting("- **Mot :** crucial", { markdown: true }).counts.formatting).toBe(0);
  });

  it("ignore les correspondances situées dans une URL ou une adresse e-mail", () => {
    const report = detectAiWriting("Voir https://example.com/delve-tapestry et écrire à pivotal@example.com.");
    expect(report.findings).toEqual([]);
  });

  it("gradue le score et le niveau selon la gravité des tics", () => {
    expect(detectAiWriting("Un mot crucial.").level).toBe("light");
    const moderate = detectAiWriting("Un mot crucial, une synergie et un paradigme.");
    expect(moderate.score).toBe(36);
    expect(moderate.level).toBe("moderate");
    const strong = detectAiWriting("Cela témoigne de tout. Cela joue un rôle crucial. Cela marque un tournant.");
    expect(strong.score).toBeGreaterThanOrEqual(55);
    expect(strong.level).toBe("strong");
  });
});

describe("rewriteAiWriting", () => {
  it("retire les formules de remplissage et applique les majuscules de phrase", () => {
    const result = rewriteAiWriting(
      "Il convient de noter que je me permets de vous adresser ma candidature. En conclusion, je reste disponible.",
    );
    expect(result.text).toBe("Je vous adresse ma candidature. Je reste disponible.");
    expect(result.changed).toBe(true);
    expect(result.replacements).toBeGreaterThanOrEqual(3);
  });

  it("remplace les tirets cadratins de prose par des virgules", () => {
    const result = rewriteAiWriting("Le suivi — surtout les bases — reste simple.");
    expect(result.text).toBe("Le suivi, surtout les bases, reste simple.");
    expect(result.report.counts["em-dash"]).toBe(0);
  });

  it("préserve les tirets des lignes de CV, les dates et les coordonnées", () => {
    const cv = "Licence — ISECOF, Bukavu | 2022\n2020 — 2022\njosue@example.com · https://example.com/a—b";
    const result = rewriteAiWriting(cv);
    expect(result.text).toBe(cv);
    expect(result.changed).toBe(false);
    expect(result.replacements).toBe(0);
  });

  it("nettoie le vocabulaire IA anglais sans casser les phrases", () => {
    const result = rewriteAiWriting("We delve into a seamless, robust solution. It's worth noting that this is a pivotal moment.");
    expect(result.text).toBe("We examine a smooth, solid solution. This is a central moment.");
    expect(result.changed).toBe(true);
  });

  it("nettoie le vocabulaire IA français", () => {
    const result = rewriteAiWriting("Ce profil crucial exploite pleinement les données et met en lumière une synergie.");
    expect(result.text).toContain("important");
    expect(result.text).toContain("utilise les données");
    expect(result.text).toContain("montre");
    expect(result.text).toContain("collaboration");
  });

  it("est idempotent : un second passage ne change plus rien", () => {
    const once = rewriteAiWriting("Il convient de noter que ce profil est crucial — et solide — pour l'équipe.");
    const twice = rewriteAiWriting(once.text);
    expect(twice.text).toBe(once.text);
    expect(twice.changed).toBe(false);
    expect(twice.replacements).toBe(0);
  });

  it("laisse intact un texte vide ou sans tic", () => {
    expect(rewriteAiWriting("").text).toBe("");
    expect(rewriteAiWriting("Bonjour, je suis analyste de données.").changed).toBe(false);
  });
});

describe("rewriteFields", () => {
  it("nettoie uniquement les champs texte demandés", () => {
    const source = { summary: "Ce profil crucial est un atout.", fullName: "Crucial Delve", skills: "SQL" };
    const result = rewriteFields(source, ["summary", "fullName"]);
    expect(result.changed).toBe(true);
    expect(result.replacements).toBeGreaterThanOrEqual(2);
    expect(result.value.summary).toBe("Ce profil important est un atout.");
    expect(result.value.fullName).toBe("Important explore");
    expect(result.value.skills).toBe("SQL");
    expect(source.summary).toBe("Ce profil crucial est un atout.");
  });

  it("ne modifie rien quand les champs sont vides", () => {
    const result = rewriteFields({ summary: "", note: undefined as string | undefined }, ["summary", "note"]);
    expect(result.changed).toBe(false);
    expect(result.replacements).toBe(0);
  });
});

describe("HUMAN_WRITING_RULES", () => {
  it("cite la source Wikipédia et les principaux tics à éviter", () => {
    expect(HUMAN_WRITING_RULES).toContain("Wikipédia:Signs of AI writing");
    expect(HUMAN_WRITING_RULES).toContain("non seulement");
    expect(HUMAN_WRITING_RULES).toContain("Tirets cadratins");
    expect(HUMAN_WRITING_RULES).toContain("N'invente jamais un fait");
  });
});
