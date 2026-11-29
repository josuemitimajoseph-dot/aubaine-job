import type { WorkspaceState } from "../types";
import type { SupabaseClient } from "@supabase/supabase-js";

const ENV_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? "";
const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file";
const CLIENT_ID_STORAGE_KEY = "aubaine-job-google-client-id";
const CLIENT_ID_PATTERN = /^\d{6,}-[A-Za-z0-9_-]{8,}\.apps\.googleusercontent\.com$/;
const ITERATIONS = 250_000;
const MAX_BACKUP_BYTES = 10 * 1024 * 1024;
const encoder = new TextEncoder();

/** L'identifiant client OAuth est public : il peut être fourni au build ou activé dans ce navigateur. */
export function getDriveClientId(): string {
  if (typeof localStorage === "undefined") return ENV_CLIENT_ID;
  try {
    const stored = localStorage.getItem(CLIENT_ID_STORAGE_KEY)?.trim() ?? "";
    return CLIENT_ID_PATTERN.test(stored) ? stored : ENV_CLIENT_ID;
  } catch {
    return ENV_CLIENT_ID;
  }
}

export function isDriveConfigured(): boolean {
  return Boolean(getDriveClientId());
}

export function saveDriveClientId(value: string): string {
  const id = value.trim();
  if (!CLIENT_ID_PATTERN.test(id)) {
    throw new Error("Cet identifiant Google n’est pas valide. Il doit se terminer par .apps.googleusercontent.com.");
  }
  try {
    localStorage.setItem(CLIENT_ID_STORAGE_KEY, id);
  } catch {
    throw new Error("Impossible d’enregistrer l’identifiant dans ce navigateur.");
  }
  return id;
}

export function clearDriveClientId(): void {
  try {
    localStorage.removeItem(CLIENT_ID_STORAGE_KEY);
  } catch {
    // Le stockage local peut être désactivé : aucun effet dans ce cas.
  }
}

interface GoogleTokenResponse {
  access_token?: string;
  error?: string;
}

/** Traduit les codes d'erreur Google en consignes actionnables (sans jamais exposer de jeton). */
export function describeGoogleError(type?: string): string {
  switch (type) {
    case "popup_closed":
      return "Fenêtre Google fermée avant l’autorisation : la sauvegarde Drive a été annulée.";
    case "popup_failed_to_open":
      return "Le navigateur a bloqué la fenêtre Google. Autorisez les fenêtres surgissantes, puis réessayez.";
    case "access_denied":
      return "Accès à Google Drive refusé : aucun fichier n’a été envoyé.";
    case "origin_mismatch":
      return "Cette adresse n’est pas autorisée dans le client OAuth Google : ajoutez l’origine JavaScript exacte du site dans Google Cloud.";
    case "idpiframe_initialization_failed":
      return "Google refuse les cookies tiers dans ce navigateur : ouvrez l’application dans Chrome ou Edge, ou autorisez les cookies.";
    default:
      return "La connexion Google a échoué. Vérifiez que l’ID client autorise bien ce site, puis réessayez dans Chrome ou Edge.";
  }
}

interface TokenClient {
  requestAccessToken(options: { prompt: string }): void;
}

interface GoogleWindow extends Window {
  google?: {
    accounts: {
      oauth2: {
        initTokenClient(config: {
          client_id: string;
          scope: string;
          callback: (response: GoogleTokenResponse) => void;
          error_callback: (error: { type?: string }) => void;
        }): TokenClient;
      };
    };
  };
}

let identityScript: Promise<void> | undefined;

/** Charge la bibliothèque publique Google avant le clic sur « Sauvegarder ». */
export function prepareGoogleIdentity(): Promise<void> {
  if (identityScript) return identityScript;
  identityScript = new Promise<void>((resolve, reject) => {
    const googleWindow = window as GoogleWindow;
    if (googleWindow.google?.accounts.oauth2) {
      resolve();
      return;
    }
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => googleWindow.google?.accounts.oauth2
      ? resolve()
      : reject(new Error("L’authentification Google est indisponible."));
    script.onerror = () => reject(new Error("Impossible de charger la connexion Google."));
    document.head.append(script);
  }).catch((error: unknown) => {
    identityScript = undefined;
    throw error;
  });
  return identityScript;
}

export function requestDriveToken(): Promise<string> {
  const oauth2 = (window as GoogleWindow).google?.accounts.oauth2;
  const clientId = getDriveClientId();
  if (!clientId || !oauth2) {
    throw new Error("Connexion Google Drive non configurée. Téléchargez la sauvegarde chiffrée à la place.");
  }
  return new Promise<string>((resolve, reject) => {
    const client = oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => response.access_token
        ? resolve(response.access_token)
        : reject(new Error(describeGoogleError(response.error))),
      error_callback: (error) => reject(new Error(describeGoogleError(error.type))),
    });
    // Ne conserver le jeton qu'en mémoire pour cet envoi.
    client.requestAccessToken({ prompt: "select_account consent" });
  });
}

function encodeBase64(bytes: Uint8Array): string {
  let raw = "";
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw);
}

function decodeBase64(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) bytes[i] = raw.charCodeAt(i);
  return bytes;
}

export interface EncryptedBackup {
  format: "aubaine-job-encrypted-backup";
  version: 1;
  algorithm: "AES-256-GCM";
  kdf: "PBKDF2-SHA-256";
  iterations: number;
  salt: string;
  iv: string;
  data: string;
}

export async function encryptWorkspace(workspace: WorkspaceState, passphrase: string): Promise<Blob> {
  if (passphrase.length < 12) throw new Error("Choisissez une phrase secrète d’au moins 12 caractères.");
  const plain = encoder.encode(JSON.stringify({
    format: "aubaine-job-workspace",
    version: 1,
    exportedAt: new Date().toISOString(),
    workspace,
  }));
  if (plain.byteLength > MAX_BACKUP_BYTES) throw new Error("Votre espace dépasse la taille maximale de sauvegarde (10 Mo).");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
  const key = await crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: ITERATIONS, hash: "SHA-256" },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt"],
  );
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, plain));
  const backup: EncryptedBackup = {
    format: "aubaine-job-encrypted-backup",
    version: 1,
    algorithm: "AES-256-GCM",
    kdf: "PBKDF2-SHA-256",
    iterations: ITERATIONS,
    salt: encodeBase64(salt),
    iv: encodeBase64(iv),
    data: encodeBase64(encrypted),
  };
  return new Blob([JSON.stringify(backup)], { type: "application/json" });
}

export async function decryptWorkspace(file: Blob, passphrase: string): Promise<WorkspaceState> {
  if (file.size > 15 * 1024 * 1024) throw new Error("Ce fichier de sauvegarde est trop volumineux.");
  let backup: EncryptedBackup;
  try {
    backup = JSON.parse(await file.text()) as EncryptedBackup;
    if (
      backup.format !== "aubaine-job-encrypted-backup" ||
      backup.version !== 1 ||
      backup.algorithm !== "AES-256-GCM" ||
      backup.kdf !== "PBKDF2-SHA-256" ||
      backup.iterations !== ITERATIONS
    ) throw new Error("Format non reconnu");
    if (decodeBase64(backup.salt).length !== 16 || decodeBase64(backup.iv).length !== 12) {
      throw new Error("Paramètres invalides");
    }
  } catch {
    throw new Error("Ce fichier n’est pas une sauvegarde AUBAINE JOB valide.");
  }
  try {
    const keyMaterial = await crypto.subtle.importKey("raw", encoder.encode(passphrase), "PBKDF2", false, ["deriveKey"]);
    const key = await crypto.subtle.deriveKey(
      { name: "PBKDF2", salt: decodeBase64(backup.salt), iterations: ITERATIONS, hash: "SHA-256" },
      keyMaterial,
      { name: "AES-GCM", length: 256 },
      false,
      ["decrypt"],
    );
    const plain = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: decodeBase64(backup.iv) },
      key,
      decodeBase64(backup.data),
    );
    const content = JSON.parse(new TextDecoder().decode(plain)) as {
      format?: string; version?: number; workspace?: WorkspaceState;
    };
    const workspace = content.workspace;
    if (
      content.format !== "aubaine-job-workspace" ||
      content.version !== 1 ||
      !workspace ||
      typeof workspace.profile?.fullName !== "string" ||
      typeof workspace.preferences?.targetTitles !== "string" ||
      !Array.isArray(workspace.applications) ||
      workspace.applications.length > 10_000 ||
      workspace.applications.some((item) =>
        !item || typeof item.company !== "string" || typeof item.role !== "string"
      )
    ) throw new Error("Données de sauvegarde invalides.");
    return workspace;
  } catch {
    throw new Error("Impossible de lire la sauvegarde. Vérifiez la phrase secrète et le fichier.");
  }
}

export function backupFileName(): string {
  const time = new Date().toISOString().slice(0, 19).replace("T", "-").replaceAll(":", "-");
  return `aubaine-job-sauvegarde-${time}-${crypto.randomUUID().slice(0, 8)}.json`;
}

export async function uploadBackupToDrive(token: string, name: string, encrypted: Blob): Promise<string> {
  const boundary = `aubaine-${crypto.randomUUID()}`;
  const metadata = JSON.stringify({
    name,
    mimeType: "application/json",
    appProperties: { application: "aubaine-job", encrypted: "true" },
  });
  const body = new Blob([
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n`,
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n`,
    encrypted,
    `\r\n--${boundary}--`,
  ]);
  const response = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,webViewLink",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body,
    },
  );
  if (!response.ok) {
    throw new Error(response.status === 403
      ? "Google Drive a refusé l’accès. Vérifiez le projet OAuth et l’API Drive."
      : `Enregistrement sur Drive impossible (erreur ${response.status}).`);
  }
  const result = await response.json() as { id?: string; webViewLink?: string };
  if (!result.id) throw new Error("Drive n’a pas confirmé l’enregistrement du fichier.");
  return result.webViewLink ?? `https://drive.google.com/file/d/${encodeURIComponent(result.id)}/view`;
}

export async function uploadBackupToSupabase(
  client: SupabaseClient,
  userId: string,
  name: string,
  encrypted: Blob,
): Promise<string> {
  const path = `${userId}/${name}`;
  const { error } = await client.storage.from("aubaine-job-backups").upload(path, encrypted, {
    contentType: "application/json",
    cacheControl: "no-store",
    upsert: false,
  });
  if (error) {
    throw new Error(`Sauvegarde Supabase impossible : ${error.message}. Vérifiez que le dossier privé des sauvegardes est configuré.`);
  }
  return path;
}
