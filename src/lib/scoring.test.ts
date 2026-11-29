import { describe, expect, it } from "vitest";
import { calculateMatchScore, matchBand } from "./scoring";

describe("calculateMatchScore", () => {
  it("uses the documented weights to produce a score out of 100", () => {
    expect(calculateMatchScore({
      skills: 1,
      experience: 1,
      education: 1,
      location: 1,
      conditions: 1,
      careerFit: 1,
    })).toBe(100);

    expect(calculateMatchScore({
      skills: 1,
      experience: 0.5,
      education: 0,
      location: 1,
      conditions: 0,
      careerFit: 0.5,
    })).toBe(60);
  });

  it("does not allow a disqualifier or out-of-range factor to inflate a score", () => {
    expect(calculateMatchScore({
      skills: 1,
      experience: 1,
      education: 1,
      location: 1,
      conditions: 1,
      careerFit: 1,
      disqualified: true,
    })).toBe(0);

    expect(calculateMatchScore({
      skills: 2,
      experience: -1,
      education: 0,
      location: 0,
      conditions: 0,
      careerFit: 0,
    })).toBe(30);
  });
});

describe("matchBand", () => {
  it("labels the configured score ranges", () => {
    expect(matchBand(90)).toBe("Priorité exceptionnelle");
    expect(matchBand(80)).toBe("Très bonne correspondance");
    expect(matchBand(70)).toBe("Correspondance intéressante");
    expect(matchBand(60)).toBe("Candidature secondaire");
    expect(matchBand(59)).toBe("À écarter par défaut");
  });
});
