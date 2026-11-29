import { describe, expect, it } from "vitest";
import { DEMO_APPLICATIONS } from "./demo-data";
import { createDocxReport, createHtmlReport, filterApplicationsByDate, isFollowUpDue } from "./report";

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
});
