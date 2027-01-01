#!/usr/bin/env node
/**
 * Console d'administration des accès — réservée au concepteur / administrateur
 * d'AUBAINE JOB. Elle s'exécute en dehors de l'application utilisateur.
 *
 * Ne jamais mettre de secret dans ce fichier : les identifiants sont lus au
 * moment de l'exécution depuis les variables d'environnement :
 *   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (ou SUPABASE_ACCESS_TOKEN)
 *
 * Usage :
 *   node scripts/owner-access.mjs --owner josuemitimajoseph@gmail.com list
 *   node scripts/owner-access.mjs --owner ... issue utilisateur@example.com "Nom" "+243..." [7|14|30|90|180|365]
 *   node scripts/owner-access.mjs --owner ... code utilisateur@example.com
 *   node scripts/owner-access.mjs --owner ... approve utilisateur@example.com
 *   node scripts/owner-access.mjs --owner ... refuse utilisateur@example.com
 *   node scripts/owner-access.mjs --owner ... revoke utilisateur@example.com
 */
import { OWNER_EMAILS } from "../src/lib/access-control.ts";

const args = process.argv.slice(2);
const ownerIndex = args.indexOf("--owner");
const owner = ownerIndex >= 0 ? args[ownerIndex + 1] : "";
const rest = ownerIndex >= 0 ? args.filter((_, i) => i !== ownerIndex && i !== ownerIndex + 1) : args;
const [command, ...params] = rest;

if (!OWNER_EMAILS.includes(String(owner || "").trim().toLowerCase())) {
  console.error("Action réservée au concepteur de l'application : passez --owner <adresse propriétaire>.");
  process.exit(2);
}
if (!command) {
  console.error("Commandes : list | issue <email> [nom] [téléphone] [validité 7|14|30|90|180|365] | code <email> | approve <email> | refuse <email> | revoke <email>");
  process.exit(2);
}

const url = (process.env.SUPABASE_URL || "").replace(/\/+$/, "");
const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ACCESS_TOKEN || "";
if (!url || !key) {
  console.error("Définissez SUPABASE_URL et SUPABASE_SERVICE_ROLE_KEY dans l'environnement (jamais dans le dépôt).");
  process.exit(2);
}

const headers = {
  apikey: key,
  Authorization: `Bearer ${key}`,
  "Content-Type": "application/json",
};

async function api(path, options = {}) {
  const response = await fetch(`${url}${path}`, {
    ...options,
    headers: { ...headers, ...(options.headers || {}) },
  });
  const raw = await response.text();
  const data = raw ? JSON.parse(raw) : null;
  if (!response.ok) throw new Error(`HTTP ${response.status} : ${data?.message || raw}`);
  return data;
}

const email = String(params[0] || "").trim().toLowerCase();

async function main() {
  switch (command) {
    case "list":
      console.log(JSON.stringify(await api("/rest/v1/access_requests?select=*&order=created_at.desc"), null, 2));
      break;
    case "issue": {
      if (!email) throw new Error("Adresse e-mail requise");
      const result = await api("/rest/v1/rpc/issue_access_code", {
        method: "POST",
        // Signature exacte de issue_access_code(p_request_id, p_email, p_full_name, p_phone, p_validity_days).
        body: JSON.stringify({
          p_email: email,
          p_full_name: params[1] || "",
          p_phone: params[2] || "",
          p_validity_days: Number(params[3]) || 7,
        }),
      });
      console.log(JSON.stringify(result, null, 2));
      if (result && result.ok === false) process.exitCode = 1;
      break;
    }
    case "code": {
      if (!email) throw new Error("Adresse e-mail requise");
      const rows = await api(`/rest/v1/access_code_vault?select=*&email=eq.${encodeURIComponent(email)}&order=created_at.desc&limit=1`);
      console.log(JSON.stringify(rows, null, 2));
      break;
    }
    case "approve":
    case "refuse":
    case "revoke": {
      if (!email) throw new Error("Adresse e-mail requise");
      const status = command === "approve" ? "approved" : "refused";
      const result = await api(`/rest/v1/access_requests?email=eq.${encodeURIComponent(email)}`, {
        method: "PATCH",
        headers: { ...headers, Prefer: "return=representation" },
        body: JSON.stringify({ status }),
      });
      console.log(JSON.stringify(result, null, 2));
      break;
    }
    default:
      throw new Error(`Commande inconnue : ${command}`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
