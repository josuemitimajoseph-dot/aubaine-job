import { describe, expect, it } from "vitest";
import { resolveBackupTarget } from "./backup-target";

describe("sauvegarde cloud sans configuration", () => {
  const connected = { driveReady: false, clientId: "", supabaseAvailable: true, userId: "user-1" };

  it("utilise Supabase lorsque Google Drive n’est pas configuré", () => {
    expect(resolveBackupTarget("cloud", connected)).toBe("supabase");
  });

  it("utilise Google Drive dès que l’identifiant public est actif", () => {
    expect(resolveBackupTarget("cloud", { ...connected, driveReady: true, clientId: "123-abc.apps.googleusercontent.com" })).toBe("drive");
  });

  it("retombe sur le téléchargement local hors ligne", () => {
    expect(resolveBackupTarget("cloud", { driveReady: false, clientId: "", supabaseAvailable: false })).toBe("download");
  });

  it("respecte une destination choisie explicitement", () => {
    expect(resolveBackupTarget("download", connected)).toBe("download");
    expect(resolveBackupTarget("supabase", connected)).toBe("supabase");
  });
});
