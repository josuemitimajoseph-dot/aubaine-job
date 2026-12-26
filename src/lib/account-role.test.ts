import { describe, expect, it } from "vitest";
import {
  ACCOUNT_ROLE_OPTIONS,
  accountRoleLabel,
  isOrganizationRole,
  normalizeAccountRole,
  roleFromUser,
} from "./account-role";

describe("rôles de compte", () => {
  it("propose candidat, entreprise et communauté", () => {
    expect(ACCOUNT_ROLE_OPTIONS.map((option) => option.value)).toEqual(["candidate", "company", "community"]);
    for (const option of ACCOUNT_ROLE_OPTIONS) {
      expect(option.label.length).toBeGreaterThan(3);
      expect(option.description.length).toBeGreaterThan(10);
    }
  });

  it("normalise les rôles inconnus vers candidat", () => {
    expect(normalizeAccountRole("company")).toBe("company");
    expect(normalizeAccountRole("community")).toBe("community");
    expect(normalizeAccountRole("candidate")).toBe("candidate");
    expect(normalizeAccountRole("admin")).toBe("candidate");
    expect(normalizeAccountRole(undefined)).toBe("candidate");
    expect(normalizeAccountRole(42)).toBe("candidate");
  });

  it("lit le rôle depuis les métadonnées du compte", () => {
    expect(roleFromUser({ user_metadata: { role: "company" } })).toBe("company");
    expect(roleFromUser({ user_metadata: { role: "community" } })).toBe("community");
    expect(roleFromUser({ user_metadata: { role: "autre" } })).toBe("candidate");
    expect(roleFromUser({})).toBe("candidate");
    expect(roleFromUser(null)).toBe("candidate");
  });

  it("distingue les organisations des candidats et expose un libellé lisible", () => {
    expect(isOrganizationRole("company")).toBe(true);
    expect(isOrganizationRole("community")).toBe(true);
    expect(isOrganizationRole("candidate")).toBe(false);
    expect(accountRoleLabel("company")).toBe("Entreprise");
    expect(accountRoleLabel("community")).toBe("Communauté, ONG, école ou coopérative");
    expect(accountRoleLabel("candidate")).toBe("Candidat");
  });
});
