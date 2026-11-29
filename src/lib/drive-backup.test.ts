import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearDriveClientId,
  decryptWorkspace,
  describeGoogleError,
  encryptWorkspace,
  getDriveClientId,
  isDriveConfigured,
  saveDriveClientId,
  uploadBackupToDrive,
} from "./drive-backup";
import { DEFAULT_PREFERENCES, EMPTY_PROFILE, type WorkspaceState } from "../types";

const workspace: WorkspaceState = {
  profile: { ...EMPTY_PROFILE, fullName: "Candidat Test", phone: "+243 851 306 600", city: "Bukavu" },
  preferences: { ...DEFAULT_PREFERENCES },
  applications: [],
  cvDocuments: [],
  cvAdaptations: [],
};

afterEach(() => vi.unstubAllGlobals());

describe("sauvegarde chiffrée", () => {
  it("chiffre et déchiffre l'espace avec sa phrase secrète", async () => {
    const file = await encryptWorkspace(workspace, "Une phrase secrète longue et privée");
    const serialized = await file.text();
    expect(serialized).not.toContain("Candidat Test");
    expect(serialized).not.toContain("Bukavu");
    const restored = await decryptWorkspace(file, "Une phrase secrète longue et privée");
    expect(restored).toEqual(workspace);
  });

  it("refuse une phrase secrète trop courte et une mauvaise phrase", async () => {
    await expect(encryptWorkspace(workspace, "court")).rejects.toThrow("12 caractères");
    const file = await encryptWorkspace(workspace, "Une phrase secrète longue et privée");
    await expect(decryptWorkspace(file, "Mauvaise phrase secrète")).rejects.toThrow("Vérifiez la phrase");
  });

  it("refuse un fichier qui n'est pas une sauvegarde", async () => {
    await expect(decryptWorkspace(new Blob(["{}"]), "phrase quelconque")).rejects.toThrow("sauvegarde AUBAINE JOB valide");
  });

  it("refuse un espace dépassant 10 Mo avant de le chiffrer", async () => {
    const oversized = {
      ...workspace,
      profile: { ...workspace.profile, fullName: "x".repeat(10 * 1024 * 1024) },
    };
    await expect(encryptWorkspace(oversized, "Une phrase secrète longue et privée")).rejects.toThrow("10 Mo");
  });
});

describe("activation Google Drive", () => {
  it("accepte uniquement un identifiant OAuth public valide", () => {
    const store = new Map<string, string>();
    vi.stubGlobal("localStorage", {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => { store.set(key, value); },
      removeItem: (key: string) => { store.delete(key); },
    });
    try {
      expect(isDriveConfigured()).toBe(false);
      expect(() => saveDriveClientId("pas-un-identifiant")).toThrow("n’est pas valide");
      expect(() => saveDriveClientId("javascript:alert(1)")).toThrow("n’est pas valide");
      const id = "1234567890-abcdefghij.apps.googleusercontent.com";
      expect(saveDriveClientId(id)).toBe(id);
      expect(getDriveClientId()).toBe(id);
      expect(isDriveConfigured()).toBe(true);
      clearDriveClientId();
      expect(isDriveConfigured()).toBe(false);
    } finally {
      clearDriveClientId();
    }
  });
});

describe("envoi vers Drive", () => {
  it("envoie uniquement un fichier chiffré et conserve le jeton en mémoire", async () => {
    const mockFetch = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ id: "fichier-test", webViewLink: "https://drive.google.com/file/d/fichier-test/view" }),
    });
    vi.stubGlobal("fetch", mockFetch);
    const encrypted = await encryptWorkspace(workspace, "Une phrase secrète longue et privée");
    const link = await uploadBackupToDrive("jeton-test", "sauvegarde.json", encrypted);
    expect(link).toContain("drive.google.com");
    const [url, options] = mockFetch.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("upload/drive/v3/files?uploadType=multipart");
    expect(options.headers).toMatchObject({ Authorization: "Bearer jeton-test" });
    const body = await (options.body as Blob).text();
    expect(body).toContain("sauvegarde.json");
    expect(body).not.toContain("Candidat Test");
  });

  it("explique un refus 403 sans exposer le jeton", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 403 }));
    await expect(uploadBackupToDrive("jeton-test", "sauvegarde.json", new Blob(["chiffré"])))
      .rejects.toThrow("Google Drive a refusé l’accès");
  });
});

describe("messages d’erreur Google", () => {
  it("donne une consigne précise pour chaque échec courant", () => {
    expect(describeGoogleError("popup_closed")).toContain("annulée");
    expect(describeGoogleError("popup_failed_to_open")).toContain("fenêtres surgissantes");
    expect(describeGoogleError("access_denied")).toContain("aucun fichier");
    expect(describeGoogleError("origin_mismatch")).toContain("origine JavaScript");
    expect(describeGoogleError("idpiframe_initialization_failed")).toContain("cookies");
  });

  it("reste prudent face à un code inconnu et ne divulgue rien de sensible", () => {
    const message = describeGoogleError("erreur_inattendue");
    expect(message).toContain("Chrome ou Edge");
    expect(message).not.toMatch(/client_secret|Bearer|token/i);
  });
});
