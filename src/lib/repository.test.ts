import { afterEach, describe, expect, it, vi } from "vitest";
import { DEMO_APPLICATIONS } from "./demo-data";
import { getLocalWorkspace } from "./repository";

class MemoryStorage {
  private values = new Map<string, string>();

  getItem(key: string) {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string) {
    this.values.set(key, value);
  }

  removeItem(key: string) {
    this.values.delete(key);
  }

  clear() {
    this.values.clear();
  }
}

describe("getLocalWorkspace", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("migrates saved applications that predate scoring fields", () => {
    const storage = new MemoryStorage();
    storage.setItem("capemploi360-workspace-v1", JSON.stringify({
      profile: { fullName: "Profil local" },
      applications: [{
        ...DEMO_APPLICATIONS[0],
        matchFactors: undefined,
        disqualifierReason: undefined,
        jobDescription: undefined,
      }],
    }));
    vi.stubGlobal("localStorage", storage);

    const workspace = getLocalWorkspace();

    expect(workspace.profile.fullName).toBe("Profil local");
    expect(workspace.applications[0].matchFactors).toBeNull();
    expect(workspace.applications[0].disqualifierReason).toBe("");
    expect(workspace.applications[0].jobDescription).toBe("");
  });
});
