import { describe, expect, it } from "vitest";
import { formatMoney, formatPlanPrice, USD_CDF_RATE } from "./pricing";

describe("pricing", () => {
  it("affiche les dollars avec la virgule française", () => {
    expect(formatMoney(4.9, "USD")).toBe("4,9 $");
    expect(formatMoney(34.9, "USD")).toBe("34,9 $");
  });

  it("convertit en francs congolais arrondis à la centaine", () => {
    const plain = (value: string) => value.replace(/[\u202f\u00a0]/g, " ");
    expect(USD_CDF_RATE).toBe(2850);
    expect(plain(formatMoney(4.9, "CDF"))).toBe("14 000 CDF");
    expect(plain(formatMoney(1.9, "CDF"))).toBe("5 400 CDF");
  });

  it("affiche Gratuit pour les offres communautaires", () => {
    expect(formatPlanPrice(0, "USD")).toBe("Gratuit");
    expect(formatPlanPrice(0, "CDF")).toBe("Gratuit");
  });
});
