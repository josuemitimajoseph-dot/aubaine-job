import { describe, expect, it } from "vitest";
import {
  cityFromEmploiCdSlug,
  parseEmploiCdFeed,
  parseEmploiCdSearchPage,
  parseHumanitaireJobsPage,
  parseReliefWebFeed,
  rankFeedJobs,
} from "./jobs";

const xml = `<rss><channel>
<item><title>Assistant santé</title><link>https://reliefweb.int/job/123/assistant</link><pubDate>Sat, 21 Nov 2026 09:00:00 +0000</pubDate><description>&lt;div&gt;Country: Democratic Republic of the Congo&lt;/div&gt;&lt;div&gt;Organization: OMS&lt;/div&gt;&lt;div&gt;Closing date: 30 Nov 2026&lt;/div&gt;&lt;p&gt;Santé communautaire et coordination.&lt;/p&gt;</description></item>
<item><title>Fausse annonce</title><link>https://evil.example/job/123</link><description>malveillant</description></item>
<item><title>Expirée</title><link>https://reliefweb.int/job/124/expired</link><description>&lt;div&gt;Closing date: 20 Nov 2026&lt;/div&gt;</description></item>
</channel></rss>`;

describe("recherche d’offres par flux public", () => {
  it("garde les liens ReliefWeb valides et exclut les annonces expirées", () => {
    expect(parseReliefWebFeed(xml, "2026-11-22")).toEqual([expect.objectContaining({
      title: "Assistant santé",
      organization: "OMS",
      location: "Democratic Republic of the Congo",
      closingAt: "2026-11-30",
      publishedAt: "2026-11-21",
      url: "https://reliefweb.int/job/123/assistant",
    })]);
  });

  it("signale un flux invalide et n’interprète pas le HTML d’une annonce", () => {
    expect(() => parseReliefWebFeed("<html>challenge</html>", "2026-11-22")).toThrow();
    expect(parseReliefWebFeed(xml, "2026-11-22")[0].summary).not.toContain("<div>");
  });

  it("privilégie les correspondances vérifiables du profil sans inventer une qualification", () => {
    const jobs = parseReliefWebFeed(xml, "2026-11-22");
    expect(rankFeedJobs(jobs, "santé communautaire", "assistant santé")[0]).toEqual(expect.objectContaining({
      matchingTerms: expect.arrayContaining(["assistant", "sante"]),
    }));
    expect(rankFeedJobs(jobs, "", "")[0].relevance).toBe(0);
  });

  it("donne la priorité aux offres du pays demandé", () => {
    const jobs = parseReliefWebFeed(xml, "2026-11-22");
    const ranked = rankFeedJobs(jobs, "", "", "RDC");
    expect(ranked[0].relevance).toBeGreaterThanOrEqual(45);
    expect(ranked[0].matchingTerms).toEqual(expect.arrayContaining(["congo"]));
    const fromCity = rankFeedJobs(jobs, "", "", "Bukavu");
    expect(fromCity[0].relevance).toBeGreaterThanOrEqual(45);
    expect(fromCity[0].matchingTerms).toEqual(expect.arrayContaining(["congo"]));
  });
});

describe("sources locales Emploi.cd et Humanitaires Jobs", () => {
  it("déduit la ville du slug et lit le flux Emploi.cd", () => {
    const feed = `<rss><channel>
      <item><title>Assistant informatique</title><link>https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/assistant-informatique-bukavu-123</link><pubDate>Wed, 02 Dec 2026 14:52:06 +0000</pubDate><description>&lt;p&gt;Support utilisateurs et réseau.&lt;/p&gt;</description></item>
      <item><title>Lien externe</title><link>https://evil.example/offre</link><description>x</description></item>
    </channel></rss>`;
    expect(cityFromEmploiCdSlug("https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/assistant-informatique-bukavu-123")).toBe("Bukavu");
    expect(parseEmploiCdFeed(feed, "2026-12-12")).toEqual([expect.objectContaining({
      title: "Assistant informatique",
      location: "Bukavu",
      source: "Emploi.cd",
      activeListing: true,
      url: "https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/assistant-informatique-bukavu-123",
    })]);
  });

  it("lit les cartes de la page de résultats Emploi.cd", () => {
    const html = `<div class="page-search-jobs-content">
      <div class="card card-job featured" data-href="https://www.emploi.cd/offre-emploi-rdc-republique-democratique-congo/technicien-support-goma-456">
        <div class="card-job-detail">
          <h3><a href="/offre-emploi-rdc-republique-democratique-congo/technicien-support-goma-456" title="Technicien support">Technicien support</a></h3>
          <a href="/recruteur/1" class="card-job-company company-name">ONG Exemple</a>
          <div class="card-job-description"><p>Assistance aux utilisateurs.</p><a href="#">+plus</a></div>
          <ul><li>Région de : <strong>Goma</strong></li><li>Compétences clés : <strong>Support - Réseau</strong></li></ul>
          <time datetime="2026-12-11">11.12.2026</time>
        </div>
      </div>
    </div>`;
    expect(parseEmploiCdSearchPage(html)).toEqual([expect.objectContaining({
      title: "Technicien support",
      organization: "ONG Exemple",
      location: "Goma",
      publishedAt: "2026-12-11",
      summary: "Assistance aux utilisateurs. Compétences clés : Support - Réseau",
    })]);
  });

  it("lit les offres actives de la page pays Humanitaires Jobs", () => {
    const html = `<article class="job" data-pays="COD">
      <div class="org-mark"><span class="org-ini">IRC</span></div>
      <div><h3><a href="/fr/offre/rw-1-assistant-informatique/">Assistant informatique</a></h3>
      <div class="meta"><span><strong><a class="job-org" href="/fr/organisations/irc/">International Rescue Committee</a></strong></span><span>RD Congo</span><span data-posted="2026-11-16">Publiée il y a 26 j</span></div>
      <div class="tags"><span class="tag">Informatique</span><span class="tag">Emploi</span></div>
      </div></article>`;
    expect(parseHumanitaireJobsPage(html)).toEqual([expect.objectContaining({
      title: "Assistant informatique",
      organization: "International Rescue Committee",
      location: "RD Congo",
      publishedAt: "2026-11-16",
      url: "https://humanitairejobs.org/fr/offre/rw-1-assistant-informatique/",
      source: "Humanitaires Jobs",
      activeListing: true,
    })]);
  });

  it("rapproche les termes bilingues du profil et des offres", () => {
    const jobs = parseReliefWebFeed(`<rss><channel><item><title>Data Management Officer</title><link>https://reliefweb.int/job/999/data</link><description>&lt;div&gt;Country: Democratic Republic of the Congo&lt;/div&gt;&lt;p&gt;Dashboards and health information systems.&lt;/p&gt;</description></item></channel></rss>`, "2026-11-22");
    const ranked = rankFeedJobs(jobs, "gestion de données de santé", "assistant informatique", "Bukavu, RDC");
    expect(ranked[0].keywordHits).toBeGreaterThan(0);
    expect(ranked[0].relevance).toBeGreaterThanOrEqual(45);
  });
});
