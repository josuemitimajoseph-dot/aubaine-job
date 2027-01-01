import { describe, expect, it } from "vitest";
import {
  ACCESS_CODE_ALPHABET,
  ACCESS_CODE_LENGTH,
  ACCESS_CODE_TTL_DAYS,
  ACCESS_SESSION_EPOCH,
  OWNER_CONTACT_EMAIL,
  OWNER_EMAILS,
  OWNER_WHATSAPP,
  buildAccessCodeDeliveryMessage,
  buildAccessRequestMessage,
  decideAccessRequest,
  formatAccessCode,
  generateAccessCode,
  generateAccessCodeForRequest,
  generateAccessCodeForUser,
  hashAccessCode,
  isAccessAllowed,
  isOwnerEmail,
  isValidEmail,
  issueAccessCode,
  listAccessRequests,
  mailtoRequestLink,
  mailtoSendLink,
  markSessionEpoch,
  normalizeAccessCode,
  normalizeEmail,
  normalizeWhatsAppNumber,
  redeemAccessCode,
  resolveAccessState,
  shouldForceSignOut,
  submitAccessRequest,
  whatsappRequestLink,
  whatsappSendLink,
} from "./access-control";

type QueryResult = { data: unknown; error: unknown };

function fakeClient(result: QueryResult, capture?: (payload: unknown) => void) {
  const builder: Record<string, unknown> = {};
  let lastPayload: unknown = null;
  builder.select = () => builder;
  builder.eq = () => builder;
  builder.order = () => builder;
  builder.limit = () => builder;
  builder.maybeSingle = async () => result;
  builder.update = (payload: unknown) => { lastPayload = payload; capture?.(payload); return builder; };
  builder.upsert = (payload: unknown) => { lastPayload = payload; capture?.(payload); return builder; };
  builder.then = (resolve: (value: unknown) => void, reject?: (reason: unknown) => void) =>
    Promise.resolve(result).then(resolve, reject);
  builder.getLastPayload = () => lastPayload;
  return {
    client: { from: () => builder } as never,
    builder,
  };
}

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => { map.set(key, value); },
  };
}

describe("propriétaire unique et accès privé", () => {
  it("comptes administrateur : les adresses du propriétaire", () => {
    expect(OWNER_EMAILS).toEqual(["josuemitimajoseph@gmail.com", "mitimajomjobin@gmail.com"]);
    expect(isOwnerEmail("JOSUEMITIMAJOSEPH@gmail.com")).toBe(true);
    expect(isOwnerEmail("josuemitimajoseph@gmail.com ")).toBe(true);
    expect(isOwnerEmail("MITIMAJOMJOBIN@gmail.com")).toBe(true);
    expect(isOwnerEmail("mitimajomjobin@gmail.com ")).toBe(true);
    expect(isOwnerEmail("aubaineservice6@gmail.com")).toBe(false);
    expect(isOwnerEmail("autre@example.com")).toBe(false);
    expect(isOwnerEmail("")).toBe(false);
  });

  it("normalise et valide les adresses", () => {
    expect(normalizeEmail("  Test@Example.COM ")).toBe("test@example.com");
    expect(isValidEmail("test@example.com")).toBe(true);
    expect(isValidEmail("pas-un-email")).toBe(false);
    expect(isValidEmail("")).toBe(false);
  });

  it("seuls le propriétaire et les comptes approuvés sont autorisés", () => {
    expect(isAccessAllowed("owner")).toBe(true);
    expect(isAccessAllowed("approved")).toBe(true);
    expect(isAccessAllowed("pending")).toBe(false);
    expect(isAccessAllowed("refused")).toBe(false);
    expect(isAccessAllowed("none")).toBe(false);
    expect(isAccessAllowed(null)).toBe(false);
    expect(isAccessAllowed(undefined)).toBe(false);
  });

  it("déconnecte chaque navigateur une seule fois à la nouvelle époque", () => {
    const storage = memoryStorage();
    expect(shouldForceSignOut(storage)).toBe(true);
    markSessionEpoch(storage);
    expect(storage.getItem("aubaine-job-access-epoch")).toBe(ACCESS_SESSION_EPOCH);
    expect(shouldForceSignOut(storage)).toBe(false);
    expect(shouldForceSignOut(null)).toBe(true);
  });

  it("construit le message et les liens WhatsApp / e-mail vers le propriétaire", () => {
    const message = buildAccessRequestMessage({
      email: " Candidat@Example.com ",
      fullName: "Joseph Mitima",
      phone: "+243 851 306 600",
      reason: "Recherche d'emploi",
    });
    expect(message).toContain("candidat@example.com");
    expect(message).toContain("Joseph Mitima");
    expect(message).toContain("+243 851 306 600");
    expect(message).toContain("Recherche d'emploi");
    expect(message).toContain("code d'accès");
    const wa = whatsappRequestLink(message);
    expect(wa.startsWith(`https://wa.me/${OWNER_WHATSAPP}?text=`)).toBe(true);
    expect(decodeURIComponent(wa.split("?text=")[1])).toBe(message);
    const mail = mailtoRequestLink(message);
    expect(mail.startsWith(`mailto:${OWNER_CONTACT_EMAIL}?subject=`)).toBe(true);
    expect(decodeURIComponent(mail.split("&body=")[1])).toBe(message);
  });
});

describe("statut d'accès", () => {
  it("le propriétaire est reconnu sans interroger la table", async () => {
    const client = { from: () => { throw new Error("ne doit pas être appelé"); } } as never;
    await expect(resolveAccessState(client, "josuemitimajoseph@gmail.com")).resolves.toMatchObject({
      status: "owner",
      email: "josuemitimajoseph@gmail.com",
    });
  });

  it("lit le statut de la demande pour un autre compte", async () => {
    await expect(resolveAccessState(fakeClient({ data: { status: "approved" }, error: null }).client, "a@b.com"))
      .resolves.toMatchObject({ status: "approved", tableAvailable: true });
    await expect(resolveAccessState(fakeClient({ data: { status: "pending" }, error: null }).client, "a@b.com"))
      .resolves.toMatchObject({ status: "pending", tableAvailable: true });
    await expect(resolveAccessState(fakeClient({ data: { status: "refused" }, error: null }).client, "a@b.com"))
      .resolves.toMatchObject({ status: "refused", tableAvailable: true });
    await expect(resolveAccessState(fakeClient({ data: null, error: null }).client, "a@b.com"))
      .resolves.toMatchObject({ status: "none", tableAvailable: true });
  });

  it("échoue fermé si la table est absente ou en erreur", async () => {
    await expect(resolveAccessState(fakeClient({ data: null, error: { message: "relation absente" } }).client, "a@b.com"))
      .resolves.toMatchObject({ status: "none", tableAvailable: false });
    await expect(resolveAccessState(fakeClient({ data: null, error: null }).client, "pas-un-email"))
      .resolves.toMatchObject({ status: "none" });
  });

  it("indique si le code d'accès automatique est prêt pour une demande en attente", async () => {
    const future = new Date(Date.now() + 3_600_000).toISOString();
    const past = new Date(Date.now() - 3_600_000).toISOString();
    await expect(resolveAccessState(
      fakeClient({ data: { status: "pending", access_code_expires_at: future }, error: null }).client,
      "a@b.com",
    )).resolves.toMatchObject({ status: "pending", codeReady: true, tableAvailable: true });
    await expect(resolveAccessState(
      fakeClient({ data: { status: "pending", access_code_expires_at: past }, error: null }).client,
      "a@b.com",
    )).resolves.toMatchObject({ status: "pending", codeReady: false });
    await expect(resolveAccessState(
      fakeClient({ data: { status: "pending", access_code_expires_at: null }, error: null }).client,
      "a@b.com",
    )).resolves.toMatchObject({ status: "pending", codeReady: false });
    await expect(resolveAccessState(
      fakeClient({ data: { status: "approved", access_code_expires_at: future }, error: null }).client,
      "a@b.com",
    )).resolves.toMatchObject({ status: "approved", codeReady: false });
  });
});

describe("demandes d'accès", () => {
  it("refuse une demande invalide avant tout appel réseau", async () => {
    const client = { from: () => { throw new Error("ne doit pas être appelé"); } } as never;
    await expect(submitAccessRequest(client, { email: "invalide", reason: "Assez longue demande" }))
      .resolves.toMatchObject({ stored: false });
    await expect(submitAccessRequest(client, { email: "a@b.com", reason: "court" }))
      .resolves.toMatchObject({ stored: false });
  });

  it("enregistre la demande en statut pending avec l'e-mail normalisé", async () => {
    let payload: unknown = null;
    const fake = fakeClient({ data: null, error: null }, (value) => { payload = value; });
    const result = await submitAccessRequest(fake.client, {
      email: " Demande@Example.com ",
      fullName: "  Alice  ",
      phone: "  +243 851 306 600 ",
      reason: "  Je souhaite utiliser AUBAINE JOB pour ma recherche.  ",
    });
    expect(result).toEqual({ stored: true });
    expect(payload).toMatchObject({
      email: "demande@example.com",
      full_name: "Alice",
      phone: "+243 851 306 600",
      reason: "Je souhaite utiliser AUBAINE JOB pour ma recherche.",
      status: "pending",
      decided_at: null,
      decided_by: null,
    });
  });

  it("signale une erreur d'enregistrement", async () => {
    const fake = fakeClient({ data: null, error: { message: "permission denied" } });
    await expect(submitAccessRequest(fake.client, { email: "a@b.com", reason: "Une raison suffisante" }))
      .resolves.toEqual({ stored: false, error: "permission denied" });
  });

  it("approuve ou refuse une demande avec l'e-mail du propriétaire", async () => {
    let payload: unknown = null;
    const fake = fakeClient({ data: null, error: null }, (value) => { payload = value; });
    const result = await decideAccessRequest(fake.client, "id-1", "approved", "Joseph@Example.com");
    expect(result).toEqual({ ok: true });
    expect(payload).toMatchObject({
      status: "approved",
      decided_by: "joseph@example.com",
      access_code_hash: null,
      access_code_expires_at: null,
    });
    expect(typeof (payload as { decided_at: string }).decided_at).toBe("string");
    await expect(decideAccessRequest(fake.client, "", "refused", "josuemitimajoseph@gmail.com"))
      .resolves.toMatchObject({ ok: false });
  });

  it("liste les demandes ou remonte l'erreur", async () => {
    const rows = [{ id: "1", email: "a@b.com", status: "pending" }];
    await expect(listAccessRequests(fakeClient({ data: rows, error: null }).client))
      .resolves.toEqual({ rows });
    await expect(listAccessRequests(fakeClient({ data: null, error: { message: "indisponible" } }).client))
      .resolves.toEqual({ rows: [], error: "indisponible" });
  });

  it("affiche au propriétaire le code automatique conservé dans le coffre", async () => {
    const rows = [{ id: "req-1", email: "a@b.com", status: "pending" }];
    const vaultRows = [{
      request_id: "req-1",
      code: "ABCD2345",
      expires_at: "2027-01-08T10:00:00Z",
    }];
    const requestFrom = (fakeClient({ data: rows, error: null }).client as unknown as {
      from: (table: string) => unknown;
    }).from;
    const vaultFrom = (fakeClient({ data: vaultRows, error: null }).client as unknown as {
      from: (table: string) => unknown;
    }).from;
    const client = {
      from: (table: string) => (table === "access_code_vault" ? vaultFrom(table) : requestFrom(table)),
    } as never;
    await expect(listAccessRequests(client)).resolves.toEqual({
      rows: [{
        ...rows[0],
        vault_code: "ABCD2345",
        vault_expires_at: "2027-01-08T10:00:00Z",
      }],
    });
  });

  it("reste utilisable si le coffre des codes est absent", async () => {
    const rows = [{ id: "req-1", email: "a@b.com", status: "pending" }];
    const requestFrom = (fakeClient({ data: rows, error: null }).client as unknown as {
      from: (table: string) => unknown;
    }).from;
    const vaultFrom = (fakeClient({ data: null, error: { message: "relation access_code_vault absente" } }).client as unknown as {
      from: (table: string) => unknown;
    }).from;
    const client = {
      from: (table: string) => (table === "access_code_vault" ? vaultFrom(table) : requestFrom(table)),
    } as never;
    await expect(listAccessRequests(client)).resolves.toEqual({ rows });
  });
});

describe("codes d'accès", () => {
  it("génère un code de 8 caractères sans ambiguïté", () => {
    expect(ACCESS_CODE_ALPHABET).toHaveLength(32);
    expect(ACCESS_CODE_LENGTH).toBe(8);
    for (let index = 0; index < 20; index += 1) {
      const code = generateAccessCode();
      expect(code).toHaveLength(8);
      expect([...code].every((char) => ACCESS_CODE_ALPHABET.includes(char))).toBe(true);
    }
    const deterministic = generateAccessCode((array) => {
      array.fill(0);
      return array;
    });
    expect(deterministic).toBe("AAAAAAAA");
    expect(formatAccessCode("abcd2345")).toBe("ABCD-2345");
    expect(normalizeAccessCode(" ab-cd 23 45 ")).toBe("ABCD2345");
  });

  it("calcule une empreinte SHA-256 stable et insensible à la casse/aux tirets", async () => {
    const first = await hashAccessCode("ABCD-2345");
    const second = await hashAccessCode(" abcd2345 ");
    expect(first).toBe(second);
    expect(first).toMatch(/^[a-f0-9]{64}$/);
    // Empreinte connue de "ABCD2345" (identique à pgcrypto digest(..., 'sha256')).
    expect(first).toBe("a00d76646eba91b057841554d5c8334f498dc592ed744bce404f21fe271cd36e");
  });

  it("émet un code : seul le hachage est envoyé, avec expiration", async () => {
    let payload: Record<string, unknown> = {};
    const fake = fakeClient({ data: [{ id: "req-1" }], error: null }, (value) => {
      payload = value as Record<string, unknown>;
    });
    const now = new Date("2026-12-31T10:00:00.000Z");
    const result = await issueAccessCode(fake.client, { id: "req-1", code: "abcd-2345", now });
    expect(result.ok).toBe(true);
    expect(payload).toMatchObject({
      status: "pending",
      access_code_hash: await hashAccessCode("ABCD2345"),
      access_code_expires_at: new Date(now.getTime() + ACCESS_CODE_TTL_DAYS * 86_400_000).toISOString(),
      code_attempts: 0,
      code_used_at: null,
    });
    expect(JSON.stringify(payload)).not.toContain("ABCD2345");
  });

  it("refuse l'émission d'un code invalide ou refusée par la base", async () => {
    const fake = fakeClient({ data: [], error: null });
    await expect(issueAccessCode(fake.client, { id: "req-1", code: "court" }))
      .resolves.toMatchObject({ ok: false });
    await expect(issueAccessCode(fake.client, { id: "req-1", code: "ABCD2345" }))
      .resolves.toMatchObject({ ok: false, error: expect.stringContaining("propriétaire") });
    const denied = fakeClient({ data: null, error: { message: "permission denied" } });
    await expect(issueAccessCode(denied.client, { id: "req-1", code: "ABCD2345" }))
      .resolves.toEqual({ ok: false, error: "permission denied" });
  });

  it("active l'accès via la fonction SQL redeem_access_code", async () => {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client = {
      from: () => { throw new Error("from ne doit pas être appelé"); },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return { data: { ok: true, message: "Code validé : votre accès est activé." }, error: null };
      },
    } as never;
    await expect(redeemAccessCode(client, { email: " Alice@Example.com ", code: "abcd-2345" }))
      .resolves.toEqual({ ok: true, message: "Code validé : votre accès est activé." });
    expect(calls).toEqual([{ fn: "redeem_access_code", args: { p_email: "alice@example.com", p_code: "ABCD2345" } }]);
  });

  it("gère les refus et les erreurs de la fonction d'activation", async () => {
    const withResult = (result: { data: unknown; error: { message: string } | null }) =>
      ({ from: () => { throw new Error("from"); }, rpc: async () => result }) as never;
    await expect(redeemAccessCode(withResult({ data: { ok: false, message: "Code d'accès incorrect." }, error: null }), { email: "a@b.com", code: "ABCD2345" }))
      .resolves.toEqual({ ok: false, message: "Code d'accès incorrect." });
    await expect(redeemAccessCode(withResult({ data: JSON.stringify({ ok: true, message: "OK" }), error: null }), { email: "a@b.com", code: "ABCD2345" }))
      .resolves.toEqual({ ok: true, message: "OK" });
    const missing = await redeemAccessCode(
      withResult({ data: null, error: { message: "Could not find the function public.redeem_access_code in the schema cache" } }),
      { email: "a@b.com", code: "ABCD2345" },
    );
    expect(missing.ok).toBe(false);
    expect(missing.message).toContain("20261231010000_access_codes.sql");
    await expect(redeemAccessCode(withResult({ data: null, error: null }), { email: "a@b.com", code: "" }))
      .resolves.toMatchObject({ ok: false });
    await expect(redeemAccessCode(withResult({ data: null, error: null }), { email: "invalide", code: "ABCD2345" }))
      .resolves.toMatchObject({ ok: false });
  });

  it("prépare le message de transmission et les liens WhatsApp / e-mail vers l'utilisateur", () => {
    const message = buildAccessCodeDeliveryMessage({
      code: "abcd-2345",
      expiresAt: "2027-01-07T10:00:00.000Z",
      email: "Alice@Example.com",
    });
    expect(message).toContain("ABCD-2345");
    expect(message).toContain("alice@example.com");
    expect(message).toContain("valable jusqu");
    expect(normalizeWhatsAppNumber("0823634117")).toBe("243823634117");
    expect(normalizeWhatsAppNumber("+243 851 306 600")).toBe("243851306600");
    expect(normalizeWhatsAppNumber("")).toBe("");
    expect(whatsappSendLink("0823634117", message)).toContain("https://wa.me/243823634117?text=");
    expect(whatsappSendLink("", message)).toBe("");
    expect(mailtoSendLink("Alice@Example.com", "Votre code", message)).toContain("mailto:alice@example.com?subject=");
  });

  it("génère automatiquement un code pour une demande via la fonction serveur propriétaire", async () => {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client = {
      from: () => { throw new Error("from ne doit pas être appelé"); },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return {
          data: {
            ok: true,
            id: "req-1",
            email: "alice@example.com",
            code: "abcd2345",
            expires_at: "2027-01-08T10:00:00Z",
          },
          error: null,
        };
      },
    } as never;
    await expect(generateAccessCodeForRequest(client, { id: "req-1" })).resolves.toEqual({
      ok: true,
      code: "ABCD2345",
      expiresAt: "2027-01-08T10:00:00Z",
      requestId: "req-1",
      email: "alice@example.com",
    });
    expect(calls).toEqual([{
      fn: "issue_access_code",
      args: { p_request_id: "req-1", p_email: null, p_full_name: "", p_phone: "" },
    }]);
  });

  it("refuse la génération si le serveur répond que l'appelant n'est pas le propriétaire", async () => {
    const client = {
      from: () => { throw new Error("from ne doit pas être appelé"); },
      rpc: async () => ({
        data: { ok: false, message: "Action réservée au propriétaire de l'application." },
        error: null,
      }),
    } as never;
    await expect(generateAccessCodeForRequest(client, { id: "req-1" })).resolves.toEqual({
      ok: false,
      error: "Action réservée au propriétaire de l'application.",
    });
    await expect(generateAccessCodeForRequest(client, { id: "" })).resolves.toMatchObject({ ok: false });
  });

  it("retombe sur la génération locale sécurisée par RLS si la fonction serveur est absente", async () => {
    let payload: Record<string, unknown> = {};
    const fake = fakeClient({ data: [{ id: "req-1" }], error: null }, (value) => {
      payload = value as Record<string, unknown>;
    });
    const result = await generateAccessCodeForRequest(fake.client, { id: "req-1" });
    expect(result.ok).toBe(true);
    expect(result.code).toHaveLength(8);
    expect(result.requestId).toBe("req-1");
    expect(result.expiresAt).toBeTruthy();
    expect(payload).toMatchObject({
      status: "pending",
      access_code_hash: await hashAccessCode(result.code as string),
      code_attempts: 0,
      code_used_at: null,
    });
    expect(JSON.stringify(payload)).not.toContain(result.code as string);
    await expect(generateAccessCodeForRequest(fake.client, { id: "" })).resolves.toMatchObject({ ok: false });
  });

  it("crée la demande et génère automatiquement un code pour une adresse fournie par le propriétaire", async () => {
    const calls: Array<{ fn: string; args: Record<string, unknown> }> = [];
    const client = {
      from: () => { throw new Error("from ne doit pas être appelé"); },
      rpc: async (fn: string, args: Record<string, unknown>) => {
        calls.push({ fn, args });
        return {
          data: {
            ok: true,
            id: "uuid-9",
            email: "alice@example.com",
            code: "WXYZ2345",
            expires_at: "2027-01-08T10:00:00Z",
          },
          error: null,
        };
      },
    } as never;
    await expect(generateAccessCodeForUser(client, {
      email: " Alice@Example.com ",
      fullName: "  Alice K.  ",
      phone: " +243 851 306 600 ",
    })).resolves.toEqual({
      ok: true,
      code: "WXYZ2345",
      expiresAt: "2027-01-08T10:00:00Z",
      requestId: "uuid-9",
      email: "alice@example.com",
    });
    expect(calls).toEqual([{
      fn: "issue_access_code",
      args: {
        p_request_id: null,
        p_email: "alice@example.com",
        p_full_name: "Alice K.",
        p_phone: "+243 851 306 600",
      },
    }]);
  });

  it("refuse une adresse invalide et explique la migration manquante", async () => {
    const client = {
      from: () => { throw new Error("from ne doit pas être appelé"); },
      rpc: async () => ({
        data: null,
        error: { message: "Could not find the function public.issue_access_code in the schema cache" },
      }),
    } as never;
    await expect(generateAccessCodeForUser(client, { email: "pas-un-email" }))
      .resolves.toEqual({ ok: false, error: "Adresse e-mail invalide." });
    const missing = await generateAccessCodeForUser(client, { email: "alice@example.com" });
    expect(missing.ok).toBe(false);
    expect(missing.error).toContain("20270101000000_auto_access_codes.sql");
  });

  it("refuse la création si le propriétaire est déjà approuvé ou non autorisé", async () => {
    const approved = {
      from: () => { throw new Error("from"); },
      rpc: async () => ({
        data: { ok: false, message: "Ce compte est déjà approuvé." },
        error: null,
      }),
    } as never;
    await expect(generateAccessCodeForUser(approved, { email: "alice@example.com" })).resolves.toEqual({
      ok: false,
      error: "Ce compte est déjà approuvé.",
    });
    const noRpc = { from: () => { throw new Error("from"); } } as never;
    await expect(generateAccessCodeForUser(noRpc, { email: "alice@example.com" }))
      .resolves.toMatchObject({ ok: false });
  });
});
