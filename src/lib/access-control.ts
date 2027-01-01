import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Contrôle d'accès d'AUBAINE JOB (décisions du 31/12/2026) :
 * - l'application est privée : seul le propriétaire est administrateur ; les autres
 *   utilisateurs doivent lui demander l'accès (WhatsApp, e-mail ou formulaire) ;
 * - chaque demande reçoit automatiquement un code d'accès à usage unique (8 caractères,
 *   7 jours), généré côté serveur et visible uniquement par le propriétaire dans le coffre
 *   `access_code_vault` (RLS stricte) ; le propriétaire le transmet à l'utilisateur par
 *   WhatsApp ou e-mail, et celui-ci l'active depuis l'écran « Accès privé » ;
 * - le propriétaire peut aussi générer un code pour une adresse e-mail directe, approuver,
 *   refuser ou révoquer directement ;
 * - la sécurité de dernier recours reste côté Supabase (RLS + fonctions SQL
 *   `issue_access_code` / `redeem_access_code`, migrations 20261231000000 et 20270101000000).
 */

/** Seul compte administrateur : le propriétaire. Accès permanent et seul habilité à approuver. */
export const OWNER_EMAILS = ["josuemitimajoseph@gmail.com", "mitimajomjobin@gmail.com"];

/** Adresses approuvées manuellement dans le code (complément de la table access_requests). */
export const APPROVED_ACCESS_EMAILS: string[] = [];

/** Toute modification de cette valeur déconnecte tous les navigateurs à leur prochaine visite. */
export const ACCESS_SESSION_EPOCH = "2026-12-31-acces-prive-v1";
const EPOCH_KEY = "aubaine-job-access-epoch";

export const OWNER_WHATSAPP = "243851306600";
export const OWNER_CONTACT_EMAIL = "aubaineservice6@gmail.com";

/** Alphabet sans I, O, 0, 1 (32 caractères : pas de biais modulo sur un octet). */
export const ACCESS_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
export const ACCESS_CODE_LENGTH = 8;
export const ACCESS_CODE_TTL_DAYS = 7;
export const ACCESS_CODE_MAX_ATTEMPTS = 10;

export type AccessStatus = "owner" | "approved" | "pending" | "refused" | "none";

export interface AccessState {
  status: AccessStatus;
  email: string;
  /** Vrai si la table Supabase `access_codes` / `access_requests` répond (migrations appliquées). */
  tableAvailable: boolean;
  /** Vrai si la demande est en attente ET qu'un code valable a déjà été généré pour elle. */
  codeReady: boolean;
}

export type AccessRequestRow = {
  id: string;
  email: string;
  full_name: string;
  phone: string;
  reason: string;
  status: "pending" | "approved" | "refused";
  created_at: string;
  decided_at: string | null;
  decided_by: string | null;
  /** Renseigné quand un code d'accès a été émis (empreinte jamais exposée aux utilisateurs). */
  access_code_expires_at?: string | null;
  code_used_at?: string | null;
  /** Code en clair lisible uniquement par le propriétaire (table vault protégée par RLS). */
  vault_code?: string | null;
  vault_expires_at?: string | null;
};

type AccessClient = Pick<SupabaseClient, "from">;
type AccessRpcResult = { data: unknown; error: { message: string } | null };
type AccessRpcClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<AccessRpcResult>;
};

export function normalizeEmail(value: unknown): string {
  return String(value ?? "").trim().toLowerCase();
}

export function isValidEmail(value: unknown): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(normalizeEmail(value));
}

export function isOwnerEmail(email: unknown): boolean {
  return OWNER_EMAILS.includes(normalizeEmail(email));
}

export function isStaticallyApproved(email: unknown): boolean {
  const mail = normalizeEmail(email);
  return isOwnerEmail(mail) || APPROVED_ACCESS_EMAILS.includes(mail);
}

export function isAccessAllowed(status: AccessStatus | null | undefined): boolean {
  return status === "owner" || status === "approved";
}

/** Vrai si ce navigateur n'a pas encore été déconnecté depuis la décision d'accès privé. */
export function shouldForceSignOut(storage: Pick<Storage, "getItem"> | null | undefined = typeof localStorage === "undefined" ? null : localStorage): boolean {
  if (!storage) return true;
  try {
    return storage.getItem(EPOCH_KEY) !== ACCESS_SESSION_EPOCH;
  } catch {
    return true;
  }
}

export function markSessionEpoch(storage: Pick<Storage, "setItem"> | null | undefined = typeof localStorage === "undefined" ? null : localStorage): void {
  if (!storage) return;
  try {
    storage.setItem(EPOCH_KEY, ACCESS_SESSION_EPOCH);
  } catch {
    // stockage plein ou bloqué : la déconnexion a déjà eu lieu.
  }
}

/* ---------------- Codes d'accès ---------------- */

export function normalizeAccessCode(value: unknown): string {
  return String(value ?? "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function formatAccessCode(code: string): string {
  const clean = normalizeAccessCode(code);
  return clean.replace(/(.{4})(?=.)/g, "$1-");
}

/** Génère un code d'accès aléatoire (32 caractères possibles par position, sans ambiguïté). */
export function generateAccessCode(
  random: (array: Uint8Array) => Uint8Array = (array) => crypto.getRandomValues(array),
): string {
  const bytes = random(new Uint8Array(ACCESS_CODE_LENGTH));
  return Array.from(bytes, (byte) => ACCESS_CODE_ALPHABET[byte % ACCESS_CODE_ALPHABET.length]).join("");
}

/** Empreinte SHA-256 hexadécimale du code normalisé (identique à pgcrypto digest(code, 'sha256')). */
export async function hashAccessCode(code: string): Promise<string> {
  const clean = normalizeAccessCode(code);
  const bytes = new TextEncoder().encode(clean);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Émet un code d'accès pour une demande (réservé au propriétaire par RLS).
 * Le code n'est jamais stocké en clair : seule son empreinte SHA-256 est enregistrée.
 */
export async function issueAccessCode(
  client: AccessClient,
  input: { id: string; code: string; ttlDays?: number; now?: Date },
): Promise<{ ok: boolean; expiresAt?: string; error?: string }> {
  const code = normalizeAccessCode(input.code);
  if (code.length !== ACCESS_CODE_LENGTH) return { ok: false, error: "Le code d'accès doit contenir 8 caractères." };
  if (!input.id) return { ok: false, error: "Demande introuvable." };
  const now = input.now ?? new Date();
  const ttlDays = input.ttlDays ?? ACCESS_CODE_TTL_DAYS;
  const expiresAt = new Date(now.getTime() + ttlDays * 86_400_000).toISOString();
  const hash = await hashAccessCode(code);
  try {
    const table = client.from("access_requests") as unknown as {
      update: (values: Record<string, unknown>) => {
        eq: (column: string, value: unknown) => {
          select: (columns: string) => Promise<{ data: unknown; error: { message: string } | null }>;
        };
      };
    };
    const { data, error } = await table
      .update({
        status: "pending",
        access_code_hash: hash,
        access_code_expires_at: expiresAt,
        code_attempts: 0,
        code_used_at: null,
        decided_at: null,
        decided_by: null,
      })
      .eq("id", input.id)
      .select("id");
    if (error) return { ok: false, error: error.message };
    if (!Array.isArray(data) || data.length === 0) {
      return { ok: false, error: "Mise à jour refusée : seul le propriétaire peut émettre un code d'accès." };
    }
    return { ok: true, expiresAt };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "Émission du code impossible." };
  }
}

export type GeneratedAccessCodeResult = {
  ok: boolean;
  code?: string;
  expiresAt?: string;
  requestId?: string;
  email?: string;
  error?: string;
};

type AccessRpcCaller = AccessClient & AccessRpcClient;

function parseRpcPayload(data: unknown): Record<string, unknown> {
  let payload = data;
  if (typeof payload === "string") {
    try {
      payload = JSON.parse(payload);
    } catch {
      return {};
    }
  }
  return payload && typeof payload === "object" ? (payload as Record<string, unknown>) : {};
}

function isMissingRpcFunction(message: string): boolean {
  return /could not find the function|does not exist|schema cache/i.test(message);
}

/**
 * Génère automatiquement un code d'accès côté serveur pour une demande existante.
 * La fonction SQL `issue_access_code` vérifie elle-même que l'appelant est le propriétaire,
 * tire le code au hasard (pgcrypto) et n'enregistre que son empreinte SHA-256.
 * Repli local (empreinte + RLS propriétaire) si l'ancienne migration sans RPC est installée.
 */
export async function generateAccessCodeForRequest(
  client: AccessRpcCaller,
  input: { id: string },
): Promise<GeneratedAccessCodeResult> {
  if (!input.id) return { ok: false, error: "Demande introuvable." };
  let rpcMissing = false;
  if (typeof client.rpc === "function") {
    try {
      const { data, error } = await client.rpc("issue_access_code", {
        p_request_id: input.id,
        p_email: null,
        p_full_name: "",
        p_phone: "",
      });
      if (error) {
        if (!isMissingRpcFunction(error.message)) return { ok: false, error: error.message };
        rpcMissing = true;
      } else {
        const payload = parseRpcPayload(data);
        if (payload.ok === true && typeof payload.code === "string") {
          return {
            ok: true,
            code: normalizeAccessCode(payload.code),
            expiresAt:
              typeof payload.expires_at === "string"
                ? payload.expires_at
                : new Date(Date.now() + ACCESS_CODE_TTL_DAYS * 86_400_000).toISOString(),
            requestId: typeof payload.id === "string" ? payload.id : input.id,
            email: typeof payload.email === "string" ? payload.email : undefined,
          };
        }
        return {
          ok: false,
          error:
            typeof payload.message === "string"
              ? payload.message
              : "Génération du code refusée : seul le propriétaire peut gérer les accès.",
        };
      }
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : "Génération automatique impossible.",
      };
    }
  }
  if (!rpcMissing && typeof client.rpc !== "function") rpcMissing = true;
  if (rpcMissing) {
    // Ancienne migration (sans fonction SQL de génération) : repli local sécurisé par RLS.
    const code = generateAccessCode();
    const issued = await issueAccessCode(client, { id: input.id, code });
    if (!issued.ok) return { ok: false, error: issued.error };
    return { ok: true, code, expiresAt: issued.expiresAt, requestId: input.id };
  }
  return { ok: false, error: "Génération automatique indisponible." };
}

/**
 * Génère automatiquement un code pour n'importe quel utilisateur (demande déjà existante
 * ou simple adresse e-mail communiquée au propriétaire par WhatsApp). Crée la demande si
 * besoin, côté serveur, et réserve l'opération au seul propriétaire.
 */
export async function generateAccessCodeForUser(
  client: AccessRpcCaller,
  input: { email: string; fullName?: string; phone?: string },
): Promise<GeneratedAccessCodeResult> {
  const email = normalizeEmail(input.email);
  if (!isValidEmail(email)) return { ok: false, error: "Adresse e-mail invalide." };
  if (typeof client.rpc !== "function") {
    return { ok: false, error: "La génération automatique de code n'est pas disponible sur ce serveur." };
  }
  try {
    const { data, error } = await client.rpc("issue_access_code", {
      p_request_id: null,
      p_email: email,
      p_full_name: String(input.fullName ?? "").trim(),
      p_phone: String(input.phone ?? "").trim(),
    });
    if (error) {
      return {
        ok: false,
        error: isMissingRpcFunction(error.message)
          ? "La génération automatique n'est pas encore installée sur le serveur. Appliquez la migration 20270101000000_auto_access_codes.sql (ou le fichier complet 20261231000000_access_requests.sql) dans Supabase."
          : error.message,
      };
    }
    const payload = parseRpcPayload(data);
    if (payload.ok === true && typeof payload.code === "string") {
      return {
        ok: true,
        code: normalizeAccessCode(payload.code),
        expiresAt:
          typeof payload.expires_at === "string"
            ? payload.expires_at
            : new Date(Date.now() + ACCESS_CODE_TTL_DAYS * 86_400_000).toISOString(),
        requestId: typeof payload.id === "string" ? payload.id : undefined,
        email: typeof payload.email === "string" ? payload.email : email,
      };
    }
    return {
      ok: false,
      error:
        typeof payload.message === "string"
          ? payload.message
          : "Génération refusée : seul le propriétaire peut gérer les accès.",
    };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "Génération automatique impossible.",
    };
  }
}

/** Active l'accès de l'utilisateur connecté à partir du code reçu du propriétaire. */
export async function redeemAccessCode(
  client: AccessRpcClient,
  input: { email: string; code: string },
): Promise<{ ok: boolean; message: string }> {
  const email = normalizeEmail(input.email);
  const code = normalizeAccessCode(input.code);
  if (!isValidEmail(email)) return { ok: false, message: "Adresse e-mail invalide." };
  if (!code) return { ok: false, message: "Saisissez votre code d'accès." };
  if (typeof client.rpc !== "function") {
    return { ok: false, message: "L'activation par code n'est pas disponible sur ce serveur." };
  }
  try {
    const { data, error } = await client.rpc("redeem_access_code", { p_email: email, p_code: code });
    if (error) {
      const notInstalled = /could not find the function|does not exist|schema cache/i.test(error.message);
      return {
        ok: false,
        message: notInstalled
          ? "L'activation par code n'est pas encore installée sur le serveur. Appliquez la migration 20261231010000_access_codes.sql dans Supabase."
          : error.message,
      };
    }
    let payload: unknown = data;
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        // réponse non JSON : traitée comme un refus ci-dessous
      }
    }
    const result = (payload ?? {}) as { ok?: unknown; message?: unknown };
    return {
      ok: result.ok === true,
      message:
        typeof result.message === "string"
          ? result.message
          : result.ok === true
            ? "Accès activé."
            : "Code refusé.",
    };
  } catch (error) {
    return { ok: false, message: error instanceof Error ? error.message : "Activation impossible." };
  }
}

/** Message prêt à envoyer au propriétaire (WhatsApp / e-mail) pour demander le code d'accès. */
export function buildAccessRequestMessage(input: { email: string; fullName?: string; phone?: string; reason?: string }): string {
  const email = normalizeEmail(input.email);
  const name = String(input.fullName ?? "").trim();
  const phone = String(input.phone ?? "").trim();
  const reason = String(input.reason ?? "").trim();
  return [
    "Bonjour, je souhaite obtenir le code d'accès pour utiliser AUBAINE JOB.",
    `Compte : ${email || "…"}`,
    name ? `Nom : ${name}` : "",
    phone ? `Téléphone / WhatsApp : ${phone}` : "",
    reason ? `Usage prévu : ${reason}` : "",
    "Merci de m'envoyer mon code d'accès à l'utilisation.",
  ].filter(Boolean).join("\n");
}

/** Message du propriétaire vers l'utilisateur, avec le code d'accès à usage unique. */
export function buildAccessCodeDeliveryMessage(input: { code: string; expiresAt?: string; email?: string }): string {
  const code = formatAccessCode(input.code);
  const expiry = input.expiresAt ? new Date(input.expiresAt) : null;
  const expiryText = expiry && !Number.isNaN(expiry.getTime())
    ? `Il est valable jusqu’au ${new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeStyle: "short" }).format(expiry)}.`
    : "";
  const email = normalizeEmail(input.email);
  return [
    "Bonjour,",
    "Votre demande d’accès à AUBAINE JOB a été acceptée par le propriétaire.",
    `Voici votre code d’accès : ${code}`,
    expiryText,
    `Saisissez ce code dans AUBAINE JOB avec votre adresse e-mail${email ? ` (${email})` : ""} pour activer l’accès.`,
    "Des solutions locales. Une ambition mondiale.",
  ].filter(Boolean).join("\n");
}

/** Normalise un numéro WhatsApp : 0XXXXXXXXX (RDC) devient 243XXXXXXXXX. */
export function normalizeWhatsAppNumber(phone: unknown): string {
  let digits = String(phone ?? "").replace(/\D/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (digits.length === 10 && digits.startsWith("0")) digits = `243${digits.slice(1)}`;
  return digits;
}

export function whatsappRequestLink(message: string, phone = OWNER_WHATSAPP): string {
  return `https://wa.me/${normalizeWhatsAppNumber(phone)}?text=${encodeURIComponent(message)}`;
}

/** Lien WhatsApp vers un numéro (retourne "" si le numéro est absent/invalide). */
export function whatsappSendLink(phone: string, message: string): string {
  const digits = normalizeWhatsAppNumber(phone);
  return digits.length >= 8 ? `https://wa.me/${digits}?text=${encodeURIComponent(message)}` : "";
}

export function mailtoRequestLink(message: string, email = OWNER_CONTACT_EMAIL): string {
  return `mailto:${email}?subject=${encodeURIComponent("Demande d'accès AUBAINE JOB")}&body=${encodeURIComponent(message)}`;
}

export function mailtoSendLink(email: string, subject: string, message: string): string {
  return `mailto:${normalizeEmail(email)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`;
}

/* ---------------- Statut et demandes ---------------- */

/** Détermine le statut d'accès d'un compte connecté (propriétaire, approuvé, en attente, refusé). */
export async function resolveAccessState(client: AccessClient, email: unknown): Promise<AccessState> {
  const mail = normalizeEmail(email);
  if (!isValidEmail(mail)) return { status: "none", email: mail, tableAvailable: false, codeReady: false };
  if (isOwnerEmail(mail)) return { status: "owner", email: mail, tableAvailable: true, codeReady: false };
  if (APPROVED_ACCESS_EMAILS.includes(mail)) return { status: "approved", email: mail, tableAvailable: true, codeReady: false };
  try {
    const { data, error } = await client
      .from("access_requests")
      .select("status, access_code_expires_at")
      .eq("email", mail)
      .maybeSingle();
    if (error) return { status: "none", email: mail, tableAvailable: false, codeReady: false };
    const row = data as { status?: string; access_code_expires_at?: string | null } | null;
    const status = row?.status;
    if (status === "approved") return { status: "approved", email: mail, tableAvailable: true, codeReady: false };
    if (status === "refused") return { status: "refused", email: mail, tableAvailable: true, codeReady: false };
    if (status === "pending") {
      const expires = row?.access_code_expires_at ? new Date(row.access_code_expires_at).getTime() : NaN;
      return {
        status: "pending",
        email: mail,
        tableAvailable: true,
        codeReady: Number.isFinite(expires) && expires > Date.now(),
      };
    }
    return { status: "none", email: mail, tableAvailable: true, codeReady: false };
  } catch {
    return { status: "none", email: mail, tableAvailable: false, codeReady: false };
  }
}

/** Enregistre (ou met à jour) la demande d'accès du compte connecté. */
export async function submitAccessRequest(
  client: AccessClient,
  input: { email: string; fullName?: string; phone?: string; reason: string },
): Promise<{ stored: boolean; error?: string }> {
  const email = normalizeEmail(input.email);
  const reason = String(input.reason ?? "").trim();
  if (!isValidEmail(email)) return { stored: false, error: "Adresse e-mail invalide." };
  if (reason.length < 10) return { stored: false, error: "Expliquez en quelques mots votre demande (10 caractères minimum)." };
  const { error } = await client.from("access_requests").upsert(
    {
      email,
      full_name: String(input.fullName ?? "").trim(),
      phone: String(input.phone ?? "").trim(),
      reason,
      status: "pending",
      decided_at: null,
      decided_by: null,
    },
    { onConflict: "email" },
  );
  if (error) return { stored: false, error: error.message };
  return { stored: true };
}

/** Liste les demandes (réservé au propriétaire par la politique RLS). */
export async function listAccessRequests(client: AccessClient): Promise<{ rows: AccessRequestRow[]; error?: string }> {
  const { data, error } = await client
    .from("access_requests")
    .select("id, email, full_name, phone, reason, status, created_at, decided_at, decided_by, access_code_expires_at, code_used_at")
    .order("created_at", { ascending: false })
    .limit(200);
  if (error) return { rows: [], error: error.message };
  let rows = (data ?? []) as AccessRequestRow[];
  // Le code en clair n'est lisible que par le propriétaire (RLS stricte sur access_code_vault).
  // Requête séparée et tolérante aux erreurs : la liste reste utilisable si la table est absente.
  try {
    const vaultResult = await (client.from("access_code_vault") as unknown as {
      select: (columns: string) => Promise<{ data: unknown; error: { message: string } | null }>;
    }).select("request_id, code, expires_at");
    if (!vaultResult.error && Array.isArray(vaultResult.data)) {
      const byRequest = new Map<string, { code: string; expiresAt: string }>();
      for (const item of vaultResult.data as Array<Record<string, unknown>>) {
        if (typeof item.request_id === "string" && typeof item.code === "string" && typeof item.expires_at === "string") {
          byRequest.set(item.request_id, { code: item.code, expiresAt: item.expires_at });
        }
      }
      rows = rows.map((row) => {
        const vault = byRequest.get(row.id);
        return vault ? { ...row, vault_code: vault.code, vault_expires_at: vault.expiresAt } : row;
      });
    }
  } catch {
    // Table vault absente ou inaccessible : pas de code affiché, le reste fonctionne.
  }
  return { rows };
}

/** Approuve ou refuse une demande (réservé au propriétaire par la politique RLS). */
export async function decideAccessRequest(
  client: AccessClient,
  id: string,
  decision: "approved" | "refused",
  decidedBy: string,
): Promise<{ ok: boolean; error?: string }> {
  if (!id) return { ok: false, error: "Demande introuvable." };
  const { error } = await client
    .from("access_requests")
    .update({
      status: decision,
      decided_at: new Date().toISOString(),
      decided_by: normalizeEmail(decidedBy),
      access_code_hash: null,
      access_code_expires_at: null,
      code_used_at: null,
    })
    .eq("id", id);
  if (error) return { ok: false, error: error.message };
  return { ok: true };
}
