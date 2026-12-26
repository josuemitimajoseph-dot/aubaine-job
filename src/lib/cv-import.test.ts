import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import JSZip from "jszip";
import {
  adaptCvWithAi,
  extractDocxText,
  extractOfferFromPdf,
  importCvWithAi,
  importOfferFromUrl,
  parseOfferFromText,
  prepareWithAi,
  readCvFile,
  readOfferPdf,
} from "./cv-import";

const { getSessionMock } = vi.hoisted(() => ({ getSessionMock: vi.fn() }));

vi.mock("./supabase", () => ({
  supabase: {
    auth: { getSession: getSessionMock },
  },
}));

const fetchMock = vi.fn();

beforeEach(() => {
  getSessionMock.mockReset();
  getSessionMock.mockResolvedValue({ data: { session: { access_token: "jeton-test" } } });
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function jsonResponse(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { "content-type": "application/json" },
  });
}

async function buildDocx(xml: string, compress = true): Promise<File> {
  const zip = new JSZip();
  zip.file("word/document.xml", xml);
  const buffer = await zip.generateAsync({ type: "uint8array", compression: compress ? "DEFLATE" : "STORE" });
  const bytes = new Uint8Array(new ArrayBuffer(buffer.byteLength));
  bytes.set(buffer);
  return new File([bytes.buffer], "cv.docx", {
    type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  });
}

describe("readCvFile et readOfferPdf", () => {
  it("lit un fichier texte en retirant les espaces superflus", async () => {
    const file = new File(["  Jean Dupont, expert SIG et données à Kinshasa  "], "cv.txt", { type: "text/plain" });
    const payload = await readCvFile(file);
    expect(payload).toEqual({
      kind: "text",
      text: "Jean Dupont, expert SIG et données à Kinshasa",
      fileName: "cv.txt",
    });
  });

  it("refuse un texte trop court, trop volumineux ou un format inconnu", async () => {
    await expect(readCvFile(new File(["court"], "cv.txt"))).rejects.toThrow("assez de texte");
    const huge = new File([new Uint8Array(512 * 1024 + 1)], "cv.txt");
    await expect(readCvFile(huge)).rejects.toThrow("trop volumineux");
    await expect(readCvFile(new File(["1234567890123456789012345"], "cv.rtf"))).rejects.toThrow("Format non pris en charge");
    await expect(readCvFile(new File(["1234567890123456789012345"], "cv.doc"))).rejects.toThrow("ancien format .doc");
  });

  it("encode un PDF valide en base64 et refuse les PDF trop lourds", async () => {
    const pdfBytes = new TextEncoder().encode("%PDF-1.7\ncontenu de test");
    const file = new File([pdfBytes], "cv.pdf", { type: "application/pdf" });
    const payload = await readCvFile(file);
    expect(payload.kind).toBe("pdf");
    if (payload.kind === "pdf") {
      expect(payload.base64.startsWith("JVBERi")).toBe(true);
      expect(atob(payload.base64)).toContain("%PDF-1.7");
    }
    const heavy = new File([new Uint8Array(6 * 1024 * 1024 + 1)], "cv.pdf", { type: "application/pdf" });
    await expect(readCvFile(heavy)).rejects.toThrow("dépasse 6 Mo");
  });

  it("extrait le texte d’un DOCX compressé ou non et gère les erreurs", async () => {
    const xml = '<w:document><w:body><w:p><w:r><w:t>Jean &amp; Associés</w:t></w:r></w:p><w:p><w:r><w:t>Expert SIG</w:t></w:r></w:p></w:body></w:document>';
    for (const compress of [true, false]) {
      const docx = await buildDocx(xml, compress);
      const payload = await readCvFile(docx);
      expect(payload.kind).toBe("text");
      if (payload.kind === "text") {
        expect(payload.text).toContain("Jean & Associés");
        expect(payload.text).toContain("Expert SIG");
      }
      expect(await extractDocxText(docx)).toContain("Expert SIG");
    }
    await expect(extractDocxText(new File(["pas un zip"], "cv.docx"))).rejects.toThrow("Word illisible");
    await expect(extractDocxText(await buildDocx("<w:document><w:body></w:body></w:document>"))).rejects.toThrow("Aucun texte lisible");
  });

  it("valide le PDF d’offre avant lecture", async () => {
    const valid = new File([new TextEncoder().encode("%PDF-1.4 offre")], "offre.pdf", { type: "application/pdf" });
    expect((await readOfferPdf(valid)).startsWith("JVBERi")).toBe(true);
    await expect(readOfferPdf(new File(["texte"], "offre.txt", { type: "text/plain" }))).rejects.toThrow("Seul un fichier PDF");
    await expect(readOfferPdf(new File(["pas un pdf"], "offre.pdf", { type: "application/pdf" }))).rejects.toThrow("pas un PDF lisible");
    const heavy = new File([new Uint8Array(6 * 1024 * 1024 + 1)], "offre.pdf", { type: "application/pdf" });
    await expect(readOfferPdf(heavy)).rejects.toThrow("dépasse 6 Mo");
  });
});

describe("appels à l’API du Worker", () => {
  it("importe une offre depuis une URL sans jeton d’authentification", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ url: "https://exemple.org/offre", title: "Chargé de projet", company: "ONG", description: "Texte" }));
    const result = await importOfferFromUrl("https://exemple.org/offre");
    expect(result.title).toBe("Chargé de projet");
    expect(fetchMock).toHaveBeenCalledWith("/api/offers/import-url", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ url: "https://exemple.org/offre" }),
    });
    expect(getSessionMock).not.toHaveBeenCalled();
  });

  it("ajoute le jeton Supabase pour les appels IA authentifiés", async () => {
    fetchMock.mockResolvedValue(jsonResponse({ title: "Offre", description: "Texte" }));
    await parseOfferFromText("Annonce à structurer");
    expect(getSessionMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("/api/offers/parse-text", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer jeton-test" },
      body: JSON.stringify({ text: "Annonce à structurer" }),
    });
  });

  it("signale une session absente ou expirée", async () => {
    getSessionMock.mockResolvedValueOnce({ data: { session: null } });
    await expect(parseOfferFromText("x")).rejects.toThrow("session a expiré");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("remonte le message d’erreur du service ou le code HTTP", async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse({ error: "Quota dépassé" }, 429));
    await expect(importOfferFromUrl("https://exemple.org")).rejects.toThrow("Quota dépassé");
    fetchMock.mockResolvedValueOnce(new Response("indisponible", { status: 503 }));
    await expect(importOfferFromUrl("https://exemple.org")).rejects.toThrow("répondu 503");
  });

  it("transmet correctement les charges utiles des différents modes IA", async () => {
    fetchMock.mockImplementation(async () => jsonResponse({ ok: true }));
    await extractOfferFromPdf("JVBERi0=");
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ pdfBase64: "JVBERi0=" });
    expect(fetchMock.mock.calls.at(-1)![0]).toBe("/api/offers/extract-pdf");

    await importCvWithAi({ kind: "text", text: "Mon CV", fileName: "cv.txt" });
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ mode: "import", text: "Mon CV", fileName: "cv.txt" });

    await importCvWithAi({ kind: "pdf", base64: "JVBERi0=", fileName: "cv.pdf" });
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toEqual({ mode: "import", pdfBase64: "JVBERi0=", fileName: "cv.pdf" });

    const job = { title: "Poste", company: "ONG", location: "RDC", url: "", description: "Desc", notes: "" };
    await adaptCvWithAi({ profile: { fullName: "Jean" }, cvText: "CV", job });
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toMatchObject({ mode: "adapt", profile: { fullName: "Jean" }, cvText: "CV", job });

    await prepareWithAi({ kind: "interview", profile: {}, cvText: "CV", job, current: { summary: "s", coverLetter: "c" } });
    expect(JSON.parse(fetchMock.mock.calls.at(-1)![1].body)).toMatchObject({ mode: "prepare", kind: "interview", current: { summary: "s", coverLetter: "c" } });
  });
});
