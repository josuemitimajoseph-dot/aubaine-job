import { afterEach, describe, expect, it, vi } from "vitest";
import {
  DEFAULT_LOCALE,
  LOCALE_STORAGE_KEY,
  MESSAGE_KEYS,
  getLocale,
  localeIntlTag,
  setLocale,
  translate,
  type Locale,
} from "./i18n";

afterEach(() => {
  vi.unstubAllGlobals();
  setLocale("fr");
});

describe("dictionnaires", () => {
  it("fournit une traduction non vide pour chaque clé dans toutes les langues", () => {
    for (const locale of ["fr", "en"] as Locale[]) {
      for (const key of MESSAGE_KEYS) {
        const value = translate(locale, key, { count: 2, expired: 1, name: ", Amina" });
        expect(value, `${locale}:${key}`).toBeTypeOf("string");
        expect(value.length, `${locale}:${key}`).toBeGreaterThan(0);
      }
    }
  });

  it("traduit les libellés principaux et expose les paramètres régionaux", () => {
    expect(translate("fr", "nav.overview")).toBe("Vue d’ensemble");
    expect(translate("en", "nav.overview")).toBe("Overview");
    expect(translate("en", "applications.title")).toBe("Applications");
    expect(translate("fr", "settings.languageTitle")).toBe("Langue de l’interface");
    expect(translate("en", "settings.languageTitle")).toBe("Interface language");
    expect(translate("fr", "formation.title")).toBe("Espace AUBAINE Formation gratuit");
    expect(translate("en", "formation.title")).toBe("AUBAINE Free Training Space");
    expect(translate("fr", "shell.formationSpace")).toBe("AUBAINE FORMATION GRATUIT");
    expect(translate("en", "overview.tileFormationTitle")).toBe("AUBAINE FREE TRAINING");
    expect(MESSAGE_KEYS).toContain("nav.applications");
    expect(localeIntlTag("fr")).toBe("fr-FR");
    expect(localeIntlTag("en")).toBe("en-GB");
    expect(DEFAULT_LOCALE).toBe("fr");
  });
});

describe("interpolation et pluriels", () => {
  it("interpole les variables", () => {
    expect(translate("fr", "overview.greeting", { name: ", Amina" })).toBe("Bonjour, Amina.");
    expect(translate("fr", "overview.greeting", { name: "" })).toBe("Bonjour.");
    expect(translate("en", "overview.greeting", { name: ", Amina" })).toBe("Hello, Amina.");
  });

  it("gère les pluriels selon la langue", () => {
    expect(translate("fr", "overview.nextFollowupsText", { count: 0 })).toContain("0 relance à examiner");
    expect(translate("fr", "overview.nextFollowupsText", { count: 3 })).toContain("3 relances à examiner");
    expect(translate("en", "overview.nextFollowupsText", { count: 1 })).toContain("1 follow-up to review");
    expect(translate("en", "overview.nextFollowupsText", { count: 2 })).toContain("2 follow-ups to review");
  });

  it("compose la description des candidatures avec les offres expirées", () => {
    expect(translate("fr", "applications.description", { count: 3, expired: 0 })).toBe("3 dossiers · Chaque étape reste modifiable.");
    expect(translate("fr", "applications.description", { count: 1, expired: 1 })).toBe("1 dossier · 1 offre expirée à nettoyer · Chaque étape reste modifiable.");
    expect(translate("en", "applications.description", { count: 2, expired: 1 })).toBe("2 applications · 1 expired job to clean up · Every step remains editable.");
  });

  it("laisse les variables inconnues intactes", () => {
    expect(translate("fr", "formation.description", { count: 20 })).toBe("20 plateformes officielles de formation gratuite · liens externes à vérifier avant inscription.");
  });
});

describe("changement de langue", () => {
  it("met à jour la langue, le stockage local et l’attribut lang du document", () => {
    const store = new Map<string, string>();
    const fakeWindow = {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, value),
      },
    };
    const fakeDocument = { documentElement: { lang: "fr" } };
    vi.stubGlobal("window", fakeWindow);
    vi.stubGlobal("document", fakeDocument);
    try {
      expect(getLocale()).toBe("fr");
      setLocale("en");
      expect(getLocale()).toBe("en");
      expect(store.get(LOCALE_STORAGE_KEY)).toBe("en");
      expect(fakeDocument.documentElement.lang).toBe("en");
      expect(translate(getLocale(), "nav.settings")).toBe("Settings");
    } finally {
      setLocale("fr");
      vi.unstubAllGlobals();
    }
    expect(getLocale()).toBe("fr");
  });

  it("ignore une langue non prise en charge", () => {
    setLocale("de" as Locale);
    expect(getLocale()).toBe("fr");
  });
});
