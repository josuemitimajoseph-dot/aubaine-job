import { describe, expect, it } from "vitest";
import { translateAuthError } from "./auth-errors";

describe("translateAuthError", () => {
  it("explique une adresse e-mail non confirmée", () => {
    expect(translateAuthError("Email not confirmed")).toContain("n’est pas encore confirmée");
  });

  it("traduit des identifiants incorrects", () => {
    expect(translateAuthError("Invalid login credentials")).toBe("Adresse e-mail ou mot de passe incorrect.");
  });

  it("signale un compte déjà existant", () => {
    expect(translateAuthError("User already registered")).toContain("Un compte existe déjà");
  });

  it("explique une limite de tentatives", () => {
    expect(translateAuthError("email rate limit exceeded")).toContain("Trop de tentatives");
  });

  it("explique un lien de réinitialisation expiré", () => {
    expect(translateAuthError("Email link is invalid or has expired")).toContain("invalide ou a expiré");
  });

  it("conserve les messages inconnus", () => {
    expect(translateAuthError("Unexpected failure")).toBe("Unexpected failure");
  });
});
