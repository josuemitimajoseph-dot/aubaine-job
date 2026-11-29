import { describe, expect, it } from "vitest";
import { parseReliefWebFeed, rankFeedJobs } from "./jobs";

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
  });
});
