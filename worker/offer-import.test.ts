import { describe, expect, it } from "vitest";
import {
  buildOfferPdfMessages,
  buildOfferTextMessages,
  extractContactEmail,
  extractEmbeddedContent,
  extractOfferFromHtml,
  htmlToText,
  looksLikeShell,
  parseOfferExtraction,
  parseOfferTextExtraction,
  parseReaderOutput,
  safeHttpUrl,
  translateProxyUrl,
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

  it("lit un bloc JSON-LD JobPosting (titre, entreprise, lieu, description)", () => {
    const html = `<html><head><script type="application/ld+json">${JSON.stringify({
      "@context": "https://schema.org",
      "@type": "JobPosting",
      title: " Assistant informatique ",
      hiringOrganization: { "@type": "Organization", name: "ONG Exemple" },
      jobLocation: { "@type": "Place", address: { addressLocality: "Bukavu", addressCountry: "CD" } },
      description: "<p>Support des utilisateurs et administration du réseau.</p>",
    })}</script></head><body><p>${"Contexte de l'offre. ".repeat(30)}</p></body></html>`;
    const offer = extractOfferFromHtml(html, "https://exemple.cd/jobs/2");
    expect(offer.title).toBe("Assistant informatique");
    expect(offer.company).toBe("ONG Exemple");
    expect(offer.location).toContain("Bukavu");
    expect(offer.description).toContain("Support des utilisateurs");
  });

  it("déduit l'entreprise d'une page Emploi.cd sans métadonnées", () => {
    const html = `<html><head><title>Annonce</title></head><body><main><h1>Business Development Lead</h1><p>Postuler</p><p>Entreprise</p><p>AFRICAWORK</p><p>${"Description détaillée du poste et des missions. ".repeat(20)}</p></main></body></html>`;
    const offer = extractOfferFromHtml(html, "https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/lead-1");
    expect(offer.company).toBe("AFRICAWORK");
  });

  it("lit le vrai employeur et le pays d'une annonce Humanitaires Jobs", () => {
    const html = `<html><head>
      <meta property="og:site_name" content="Humanitaires Jobs" />
      <meta name="description" content="Offre d&#39;emploi International Rescue Committee : Senior Grant Manager – Ebola Response (emploi) en RD Congo" />
      </head><body><main><h1>Senior Grant Manager – Ebola Response</h1>
      <div class="meta"><span><strong><a class="job-org" href="/fr/organisations/irc/">International Rescue Committee</a></strong></span><span>RD Congo</span><span data-posted="2026-11-16">Publiée il y a 26 j</span></div>
      <p>${"Coordination des subventions et suivi des partenaires. ".repeat(20)}</p></main></body></html>`;
    const offer = extractOfferFromHtml(html, "https://humanitairejobs.org/fr/offre/rw-1-senior-grant-manager/");
    expect(offer.company).toBe("International Rescue Committee");
    expect(offer.location).toBe("RD Congo");
  });

  it("ignore les employeurs des offres liées au profit de la meta description", () => {
    const html = `<html><head>
      <meta property="og:site_name" content="Humanitaires Jobs" />
      <meta name="description" content="Offre d&#39;emploi International Rescue Committee : Senior Grant Manager – Ebola Response (emploi) en RD Congo" />
      </head><body><main><h1>Senior Grant Manager – Ebola Response</h1>
      <p>${"Coordination des subventions et suivi des partenaires. ".repeat(20)}</p></main>
      <aside><a class="job-org" href="/fr/organisations/msf/">Médecins Sans Frontières</a></aside></body></html>`;
    const offer = extractOfferFromHtml(html, "https://humanitairejobs.org/fr/offre/rw-1-senior-grant-manager/");
    expect(offer.company).toBe("International Rescue Committee");
  });
});

describe("translateProxyUrl", () => {
  it("construit un miroir lisible depuis les serveurs de traduction", () => {
    const proxy = translateProxyUrl("https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/lead-1?a=1");
    expect(proxy).toContain("www-emploi-cd.translate.goog");
    expect(proxy).toContain("_x_tr_sl=fr");
    expect(proxy).toContain("a=1");
  });

  it("refuse les schémas non http", () => {
    expect(translateProxyUrl("file:///etc/passwd")).toBeNull();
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

  it("ignore la navigation Markdown d’une annonce Emploi.cd et lit l’entreprise", () => {
    const markdown = [
      "Title: Offre d'emploi RDC - République Démocratique du Congo : Chargé de projet",
      "Markdown Content:",
      "[![Image 1: Emploi.cd](https://img/logo.svg)](https://www.emploi.cd/)",
      "*   [Afrique du Sud](https://www.zajob.com/)",
      "*   [RD Congo](https://www.emploi.cd/)",
      "# Chargé de projet - Bukavu",
      "[Postuler](https://www.emploi.cd/#form)",
      "Publiée le 13.12.2026",
      "## Résumé du poste",
      "*   Développement",
      "*   Bukavu",
      "## Entreprise",
      "*   ### [ONG Exemple](https://www.emploi.cd/recruteur/1)",
      "## Description",
      "Coordination des projets de développement à Bukavu. ".repeat(12),
    ].join("\n");
    const offer = parseReaderOutput(markdown, "https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/charge-projet-1");
    expect(offer.title).toBe("Chargé de projet - Bukavu");
    expect(offer.company).toBe("ONG Exemple");
    expect(offer.location).toContain("Développement");
    expect(offer.description).toContain("Coordination des projets");
    expect(offer.description).not.toContain("Afrique du Sud");
    expect(offer.description).not.toContain("![Image");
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

describe("structuration d’une annonce collée en texte", () => {
  it("prépare un message système et l’annonce sans inventer de donnée", () => {
    const messages = buildOfferTextMessages("Assistant administratif à Goma. Missions : saisie et suivi.");
    expect(messages).toHaveLength(2);
    expect(messages[0].role).toBe("system");
    expect(messages[0].content).toContain("N'invente");
    expect(messages[1].content).toContain("Assistant administratif à Goma");
  });

  it("nettoie les champs laissés vides plutôt que de les fabriquer", () => {
    const parsed = parseOfferTextExtraction({
      title: "  Assistant administratif  ",
      company: "ONG Exemple",
      location: "Goma",
      url: "https://exemple.cd/offre/1",
      description: "Saisie de données et suivi des dossiers.",
      contractType: "CDD",
      workMode: "Présentiel",
      salary: "",
      source: "Site officiel",
    });
    expect(parsed).not.toBeNull();
    expect(parsed?.title).toBe("Assistant administratif");
    expect(parsed?.location).toBe("Goma");
    expect(parsed?.salary).toBe("");
  });

  it("refuse une réponse sans aucune information exploitable", () => {
    expect(parseOfferTextExtraction({})).toBeNull();
    expect(parseOfferTextExtraction("texte")).toBeNull();
  });

  it("récupère l’adresse de candidature fournie par l’IA ou, à défaut, dans le texte", () => {
    const fromAi = parseOfferTextExtraction({
      title: "Data Manager",
      description: "Envoyez votre CV à rh@ong-exemple.cd.",
      contactEmail: "rh@ong-exemple.cd",
    });
    expect(fromAi?.contactEmail).toBe("rh@ong-exemple.cd");
    const fallback = parseOfferTextExtraction({
      title: "Data Manager",
      description: "Merci d’adresser votre candidature à recrutement@organisation.cd avant le 30 juin.",
    });
    expect(fallback?.contactEmail).toBe("recrutement@organisation.cd");
  });
});

describe("extractContactEmail", () => {
  it("privilégie l’adresse de candidature et ignore les adresses techniques", () => {
    const text = [
      "Site réalisé par webmaster@agence.cd — image logo@2x.png",
      "Contact presse : presse@organisation.cd",
      "Pour postuler, envoyez votre CV et votre lettre à recrutement@organisation.cd.",
      "Ne pas répondre : noreply@organisation.cd",
    ].join("\n");
    expect(extractContactEmail(text)).toBe("recrutement@organisation.cd");
  });

  it("ignore les adresses d’exemple et les fichiers d’images", () => {
    expect(extractContactEmail("Écrivez à nom@exemple.com ou contact@example.com, icone@3x.webp")).toBe("");
    expect(extractContactEmail("Aucune adresse dans cette annonce.")).toBe("");
  });

  it("relève un mailto: caché dans le HTML de l’offre", () => {
    const html = `<html><body><main><h1>Chargé de suivi-évaluation</h1>
      <p>${"Suivi des indicateurs et rapports mensuels. ".repeat(20)}</p>
      <a href="mailto:rh@fondation-exemple.cd?subject=Candidature">Postuler par e-mail</a>
      </main></body></html>`;
    const offer = extractOfferFromHtml(html, "https://www.emploi.cd/offre/1");
    expect(offer.contactEmail).toBe("rh@fondation-exemple.cd");
  });
});
