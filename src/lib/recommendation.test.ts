import { describe, expect, it } from "vitest";
import { DEMO_APPLICATIONS } from "./demo-data";
import { getRecommendation } from "./recommendation";

const sample = DEMO_APPLICATIONS[0];

describe("getRecommendation", () => {
  it("leaves an unscored application as unrated", () => {
    expect(getRecommendation({ ...sample, matchScore: null }, 70)).toBe("unrated");
  });

  it("recommends an application at or above the saved threshold", () => {
    expect(getRecommendation({ ...sample, matchScore: 82 }, 70)).toBe("recommended");
    expect(getRecommendation({ ...sample, matchScore: 70 }, 70)).toBe("recommended");
  });

  it("keeps an application below the threshold visible but not recommended", () => {
    expect(getRecommendation({ ...sample, matchScore: 64 }, 70)).toBe("below");
  });

  it("never compensates a disqualifier, even with a zero threshold", () => {
    expect(getRecommendation({
      ...sample,
      matchScore: 100,
      matchFactors: { ...sample.matchFactors!, disqualified: true },
    }, 0)).toBe("below");
  });

  it("falls back to a safe threshold when the stored value is invalid", () => {
    expect(getRecommendation({ ...sample, matchScore: 69 }, Number.NaN)).toBe("below");
    expect(getRecommendation({ ...sample, matchScore: 82 }, -10)).toBe("recommended");
  });
});
