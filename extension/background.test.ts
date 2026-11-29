import { readFileSync } from "node:fs";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";

const source = readFileSync(new URL("./background.js", import.meta.url), "utf8");

describe("profil transmis à l'IA par l'extension", () => {
  it("inclut les coordonnées du profil maître, sans inventer de données", async () => {
    const fetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => [{
        full_name: "Josué Mitima",
        email: "contact@example.org",
        phone: "+243 851 306 600",
        city: "Bukavu",
        country: "RDC",
        headline: "Développeur",
        certifications: "Attestation de gestion de projet",
        other_qualifications: "Permis B",
        skills: ["React", "TypeScript"],
        languages: ["Français", "Swahili"],
      }],
    });
    const context = vm.createContext({
      chrome: { runtime: { onMessage: { addListener: () => undefined } } },
      fetch,
    });
    vm.runInContext(source, context);
    const profile = await vm.runInContext(
      `fetchProfile({ accessToken: "jeton-test", user: { id: "id-test", email: "connexion@example.org" } })`,
      context,
    );
    expect(JSON.parse(JSON.stringify(profile))).toMatchObject({
      fullName: "Josué Mitima",
      email: "contact@example.org",
      phone: "+243 851 306 600",
      city: "Bukavu",
      country: "RDC",
      skills: "React, TypeScript",
      certifications: "Attestation de gestion de projet",
      otherQualifications: "Permis B",
      languages: "Français, Swahili",
    });
    expect(profile.experience).toBe("");
    expect(fetch.mock.calls[0][0]).toContain(
      "select=full_name,email,phone,city,country,headline",
    );
  });

  it("utilise l'adresse de la session si celle du profil est vide", async () => {
    const context = vm.createContext({
      chrome: { runtime: { onMessage: { addListener: () => undefined } } },
      fetch: vi.fn().mockResolvedValue({
        ok: true,
        json: async () => [{ full_name: "Aubaine", email: "" }],
      }),
    });
    vm.runInContext(source, context);
    const profile = await vm.runInContext(
      `fetchProfile({ accessToken: "jeton-test", user: { id: "id-test", email: "connexion@example.org" } })`,
      context,
    );
    expect(profile.email).toBe("connexion@example.org");
  });
});

describe("envoi explicite et contrôle du dossier", () => {
  it("retrouve un formulaire déjà rempli après la réouverture du panneau", () => {
    const input = {
      tagName: "INPUT",
      type: "text",
      id: "fullname",
      disabled: false,
      readOnly: false,
      required: true,
      getClientRects: () => [1],
      getAttribute: (name: string) => name === "name" ? "fullname" : null,
      closest: () => null,
      dataset: { aubaineFilled: "1" },
      isConnected: true,
    };
    const context = vm.createContext({
      chrome: { runtime: { onMessage: { addListener: () => undefined } } },
      document: {
        title: "Candidature",
        querySelector: () => null,
        querySelectorAll: () => [input],
      },
      window: {
        getComputedStyle: () => ({ visibility: "visible", display: "block", opacity: "1" }),
        __aubaineUndo: [{ el: input }],
      },
      location: { href: "https://emplois.example.org/apply", hostname: "emplois.example.org" },
    });
    vm.runInContext(source, context);
    const scan = vm.runInContext("scanPageFields()", context);
    expect(scan.filledByExtension).toBe(true);
    expect(scan.fields).toHaveLength(1);
  });

  function page(options: { missing?: boolean; captcha?: boolean; buttons?: number; requiredFile?: boolean; consent?: boolean } = {}) {
    const button = {
      type: "submit",
      disabled: false,
      isConnected: true,
      innerText: "Envoyer ma candidature",
      getClientRects: () => [1],
      getAttribute: () => "",
      click: vi.fn(),
      closest: () => form,
    };
    const field = {
      type: "text",
      required: true,
      value: options.missing ? "" : "Grâce Mukendi",
      getClientRects: () => [1],
      getAttribute: () => null,
    };
    const controls = [field];
    if (options.requiredFile) controls.push({
      type: "file", required: true, files: [], getClientRects: () => [1],
    } as typeof field);
    if (options.consent) controls.push({
      type: "checkbox", required: true, checked: false, getClientRects: () => [1],
    } as typeof field);
    const form = {
      isConnected: true,
      checkValidity: () => !options.missing,
      querySelectorAll: () => controls,
      querySelector: () => field,
    };
    const document = {
      title: "Candidature test",
      querySelectorAll: () => Array.from({ length: options.buttons ?? 1 }, () => button),
      querySelector: () => options.captcha ? {} : null,
    };
    const window = {
      __aubaineRegistry: new Map([["f1", field]]),
      __aubaineUndo: [{ el: { isConnected: true, dataset: { aubaineFilled: "1" } } }],
    };
    const context = vm.createContext({
      chrome: { runtime: { onMessage: { addListener: () => undefined } } },
      document,
      window,
      location: { href: "https://emplois.example.org/apply", hostname: "emplois.example.org" },
      getComputedStyle: () => ({ visibility: "visible" }),
      Date,
    });
    vm.runInContext(source, context);
    return { button, window, context };
  }

  it("refuse un formulaire incomplet, un CAPTCHA ou plusieurs boutons", () => {
    for (const options of [{ missing: true }, { captcha: true }, { buttons: 2 },
      { requiredFile: true }, { consent: true }]) {
      const { context } = page(options);
      const result = vm.runInContext("inspectSubmission()", context);
      expect(result.ready).toBe(false);
    }
  });

  it("ne clique qu'après inspection et confirmation, une seule fois", () => {
    const { context, button } = page();
    const inspected = vm.runInContext("inspectSubmission()", context);
    expect(inspected.ready).toBe(true);
    const mismatched = vm.runInContext(
      'submitReviewedApplication({url: "https://autre.example.org", host: "autre.example.org", label: "Envoyer ma candidature"})',
      context,
    );
    expect(mismatched.clicked).toBe(false);
    expect(button.click).not.toHaveBeenCalled();
    const expected = vm.runInContext("inspectSubmission()", context);
    const first = vm.runInContext(
      `submitReviewedApplication(${JSON.stringify({ url: expected.url, host: expected.host, label: expected.label })})`,
      context,
    );
    expect(first.clicked).toBe(true);
    expect(first.status).toBe("unverified");
    expect(button.click).toHaveBeenCalledTimes(1);
    expect(vm.runInContext("inspectSubmission()", context).ready).toBe(false);
  });
});
