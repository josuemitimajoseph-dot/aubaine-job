import { describe, expect, it } from "vitest";
import { readCvFile } from "./cv-import";

describe("readCvFile", () => {
  it("lit un CV texte et conserve son nom", async () => {
    const file = new File(["Grâce Mukendi\nDéveloppeuse web\n5 ans d'expérience"], "cv.txt", {
      type: "text/plain",
    });
    const payload = await readCvFile(file);
    expect(payload.kind).toBe("text");
    if (payload.kind === "text") {
      expect(payload.fileName).toBe("cv.txt");
      expect(payload.text).toContain("Développeuse web");
    }
  });

  it("refuse un fichier texte trop court", async () => {
    await expect(readCvFile(new File(["CV"], "cv.txt", { type: "text/plain" }))).rejects.toThrow(
      "assez de texte",
    );
  });

  it("refuse l’ancien format .doc et les formats inconnus", async () => {
    await expect(readCvFile(new File(["contenu"], "cv.doc", { type: "application/msword" }))).rejects.toThrow(
      ".docx",
    );
    await expect(readCvFile(new File(["contenu"], "cv.rtf", { type: "application/rtf" }))).rejects.toThrow(
      "Format non pris en charge",
    );
  });
});
