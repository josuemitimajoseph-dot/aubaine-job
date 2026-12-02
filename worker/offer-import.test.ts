import { describe, expect, it } from "vitest";
import {
  buildOfferPdfMessages,
  extractEmbeddedContent,
  extractOfferFromHtml,
  htmlToText,
  looksLikeShell,
  parseOfferExtraction,
  parseReaderOutput,
  safeHttpUrl,
} from "./offer-import";

describe("looksLikeShell", () => {
  it("détecte une page de navigation sans offre", () => {
    const shell = [
      "Sign In",
      "This service is set to disconnect automatically after {0} minutes of inactivity.",
      "Your session will end in {1} minutes. Click OK to reset the timer.",
      "You have been signed out.",
      "Job Search My Jobpage Job description | My Submissions | My Saved Searches",
      "Beginning of the main content section. Return to the home page Printable Format",
      "Return to previous position on page",
      "Refer a friend for this job Refer a friend Submit a candidate's profile",
    ].join("\n");
    expect(looksLikeShell(shell)).toBe(true);
  });

  it("ne signale pas une vraie offre", () => {
    const offer = [
      "Sign In to apply",
      "The Data Analyst will support the collection, cleaning and analysis of programme data across provinces.",
      "He or she will produce dashboards, validate indicators with field teams and present monthly results to management.",
      "Requirements: university degree in statistics or computer science, five years of experience with SQL and Python.",
      "Deadline: applications must be submitted through the online portal before the closing date of the vacancy.",
    ].join("\n");
    expect(looksLikeShell(offer)).toBe(false);
  });

  it("accepte un texte court sans indices de navigation", () => {
    expect(looksLikeShell("Offre : chef de projet junior à Bukavu. Candidatures par e-mail.")).toBe(false);
  });
});

describe("safeHttpUrl", () => {
  it("accepte les URLs http et https", () => {
    expect(safeHttpUrl("https://careers.who.int/job?id=1")).toContain("https://");
    expect(safeHttpUrl("http://exemple.cd/offre")).toContain("http://");
  });

  it("refuse les schémas dangereux et le texte invalide", () => {
    expect(safeHttpUrl("javascript:alert(1)")).toBeNull();
    expect(safeHttpUrl("file:///etc/passwd")).toBeNull();
    expect(safeHttpUrl("ce n'est pas une url")).toBeNull();
    expect(safeHttpUrl(42)).toBeNull();
  });
});

describe("htmlToText", () => {
  it("supprime scripts et styles et garde les paragraphes", () => {
    const text = htmlToText("<p>Bonjour</p><script>alert('x')</script><style>.a{}</style><p>Monde</p>");
    expect(text).toBe("Bonjour\nMonde");
    expect(text).not.toContain("alert");
  });

  it("décodifie les entités courantes", () => {
    expect(htmlToText("<p>A&amp;B &nbsp; C&apos;est</p>")).toContain("A&B");
  });
});

describe("extractEmbeddedContent", () => {
  it("remonte le contenu HTML encodé dans un état sérialisé", () => {
    const payload = encodeURIComponent(
      "<h1>Objectif du poste</h1><p>Fournir des analyses fiables et reproductibles pour orienter la surveillance des maladies selon les méthodes convenues avec l’équipe pays.</p><p>Le titulaire analyse les données de routine et soumet les analyses complexes à la revue du superviseur technique.</p>",
    );
    const html = `<html><head><title>Shell</title></head><body><nav>Sign In Job Search</nav><script>var state="a!|!${payload}!|!false!|!407944";</script></body></html>`;
    const text = extractEmbeddedContent(html);
    expect(text).toContain("Objectif du poste");
    expect(text).toContain("analyses fiables");
    expect(text).not.toContain("%3C");
  });

  it("renvoie une chaîne vide sans contenu embarqué", () => {
    expect(extractEmbeddedContent("<html><body><p>Bonjour</p></body></html>")).toBe("");
  });
});

describe("extractOfferFromHtml", () => {
  const html = `
    <html><head>
      <title>Page offre</title>
      <meta property="og:title" content="Data Analyst - OMS (Kinshasa)" />
      <meta property="og:site_name" content="WHO Careers" />
      <meta name="description" content="Analyse de données épidémiologiques." />
    </head><body>
      <nav>Menu</nav>
      <main><h1>Data Analyst</h1><p>${"Mission d'analyse. ".repeat(40)}</p></main>
      <script>fetch("/api/data")</script>
    </body></html>`;

  it("extrait titre, organisation et description du contenu principal", () => {
    const offer = extractOfferFromHtml(html, "https://careers.who.int/job/1");
    expect(offer.title).toBe("Data Analyst");
    expect(offer.company).toBe("WHO Careers");
    expect(offer.description).toContain("Mission d'analyse");
    expect(offer.description).not.toContain("fetch");
    expect(offer.thin).toBe(false);
  });

  it("signale une page trop pauvre (rendu JavaScript)", () => {
    const offer = extractOfferFromHtml("<html><body><div id='app'></div></body></html>", "https://exemple.cd/jobs/1");
    expect(offer.thin).toBe(true);
    expect(offer.company).toBe("Exemple");
  });
});

describe("parseReaderOutput", () => {
  it("lit le titre et le contenu du service de lecture", () => {
    const offer = parseReaderOutput(
      "Title: SSA - Data Analyst - NOA (Kinshasa)\n\nURL Source: https://x\n\nMarkdown Content:\n## Objectif\nFournir des analyses.",
      "https://careers.who.int/job/2605101",
    );
    expect(offer.title).toBe("SSA - Data Analyst - NOA (Kinshasa)");
    expect(offer.description).toContain("Fournir des analyses");
    expect(offer.company).toBe("Who");
  });
});

describe("parseOfferExtraction", () => {
  it("nettoie la réponse IA", () => {
    const result = parseOfferExtraction({ title: "  Data Analyst ", company: "OMS", description: "Mission.\n\n\nDétails" });
    expect(result?.title).toBe("Data Analyst");
    expect(result?.description).toBe("Mission.\n\nDétails");
  });

  it("refuse une réponse vide", () => {
    expect(parseOfferExtraction({})).toBeNull();
    expect(parseOfferExtraction("texte")).toBeNull();
  });
});

describe("buildOfferPdfMessages", () => {
  it("respecte le format system + user", () => {
    const messages = buildOfferPdfMessages();
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[1].role).toBe("user");
    expect(messages[0].content).toContain("JSON");
  });
});
