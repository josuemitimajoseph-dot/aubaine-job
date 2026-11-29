/* AUBAINE JOB — service worker de l'extension.
   Rôle : session Supabase, lecture du profil, remplissage et envoi explicitement confirmé. */

const CONFIG = {
  workerBase: "https://aubaine-job.josuemitimajoseph.workers.dev",
  supabaseUrl: "https://rqfmlnxkrnbldcktoeph.supabase.co",
  supabaseKey: "sb_publishable_E8ZdatevvxoGskGPUzVuYw_NcKTIhRa",
};

const STORAGE_KEY = "aubaineSession";
const PROFILE_COLUMNS =
  "full_name,email,phone,city,country,headline,summary,experience,education,certifications,other_qualifications,skills,languages,achievements,missing_facts";

function broadcast(message) {
  try {
    const pending = chrome.runtime.sendMessage(message);
    if (pending && typeof pending.catch === "function") pending.catch(() => {});
  } catch {
    /* Le panneau est fermé : le remplissage continue quand même. */
  }
}

function translateAuthError(message) {
  const text = String(message || "").toLowerCase();
  if (text.includes("invalid login credentials")) return "Adresse e-mail ou mot de passe incorrect.";
  if (text.includes("email not confirmed")) return "Adresse e-mail non confirmée. Contactez le support Aubaine Service.";
  if (text.includes("invalid api key")) return "Configuration de l’extension invalide. Réinstallez-la.";
  if (text.includes("rate limit") || text.includes("too many")) return "Trop de tentatives. Patientez quelques minutes.";
  if (text.includes("user not found")) return "Aucun compte AUBAINE JOB ne correspond à cette adresse.";
  if (!message) return "Connexion impossible. Vérifiez votre réseau.";
  return message;
}

async function readSession() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return data[STORAGE_KEY] || null;
}

async function saveSession(session) {
  await chrome.storage.local.set({ [STORAGE_KEY]: session });
}

async function clearSession() {
  await chrome.storage.local.remove(STORAGE_KEY);
}

async function authRequest(path, body) {
  const response = await fetch(`${CONFIG.supabaseUrl}/auth/v1/${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      apikey: CONFIG.supabaseKey,
    },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(translateAuthError(data.msg || data.error_description || data.message || data.error));
  }
  return data;
}

function toSession(data, fallbackEmail) {
  const expiresIn = Number(data.expires_in || 3600);
  return {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    expiresAt: Date.now() + Math.max(expiresIn - 60, 60) * 1000,
    user: {
      id: data.user && data.user.id ? data.user.id : "",
      email: (data.user && data.user.email) || fallbackEmail || "",
    },
  };
}

async function signIn(email, password) {
  const data = await authRequest("token?grant_type=password", { email, password });
  const session = toSession(data, email);
  if (!session.user.id) throw new Error("Connexion incomplète. Réessayez.");
  await saveSession(session);
  return session;
}

async function ensureSession() {
  const session = await readSession();
  if (!session) return null;
  if (session.expiresAt && session.expiresAt > Date.now() + 30_000) return session;
  try {
    const data = await authRequest("token?grant_type=refresh_token", {
      refresh_token: session.refreshToken,
    });
    const updated = toSession(data, session.user && session.user.email);
    if (!updated.user.id && session.user) updated.user = session.user;
    await saveSession(updated);
    return updated;
  } catch {
    await clearSession();
    return null;
  }
}

async function fetchProfile(session) {
  const url =
    `${CONFIG.supabaseUrl}/rest/v1/profiles` +
    `?user_id=eq.${encodeURIComponent(session.user.id)}&select=${PROFILE_COLUMNS}`;
  const response = await fetch(url, {
    headers: {
      apikey: CONFIG.supabaseKey,
      Authorization: `Bearer ${session.accessToken}`,
    },
  });
  if (!response.ok) return null;
  const rows = await response.json().catch(() => []);
  const row = Array.isArray(rows) ? rows[0] : null;
  if (!row) return null;
  const list = (value) => (Array.isArray(value) ? value.join(", ") : String(value || ""));
  return {
    fullName: String(row.full_name || ""),
    email: String(row.email || session.user.email || ""),
    phone: String(row.phone || ""),
    city: String(row.city || ""),
    country: String(row.country || ""),
    headline: String(row.headline || ""),
    summary: String(row.summary || ""),
    experience: String(row.experience || ""),
    education: String(row.education || ""),
    certifications: String(row.certifications || ""),
    otherQualifications: String(row.other_qualifications || ""),
    skills: list(row.skills),
    languages: list(row.languages),
    achievements: list(row.achievements),
    missingFacts: String(row.missing_facts || ""),
  };
}

/* ------------------------------------------------------------------ */
/* Fonctions injectées dans la page. Elles doivent être autonomes :     */
/* elles sont sérialisées par chrome.scripting.executeScript.           */
/* ------------------------------------------------------------------ */

function scanPageFields() {
  const SKIP_TYPES = new Set([
    "hidden", "password", "file", "checkbox", "radio", "submit", "button", "reset",
    "image", "color", "range", "time", "week", "month",
  ]);
  const SENSITIVE = /password|passcode|mot de passe|code secret|one.?time|\botp\b|\b2fa\b|code de (?:v[eé]rification|confirmation|s[eé]curit[eé])|verification code|security code|\bpin\b|\bcvv\b|\bcvc\b|card.?number|num[eé]ro de carte|\biban\b|\bcaptcha\b|consentement|politique de confidentialit[eé]|privacy policy|j['’]accepte|i agree|terms and conditions|conditions g[eé]n[eé]rales/i;
  const SEARCHISH = /^(q|query|search|s|keyword|keywords|recherche|mot-cl[eé])$/i;
  const MAX_FIELDS = 80;

  const isVisible = (el) => {
    if (!el.getClientRects().length) return false;
    const style = window.getComputedStyle(el);
    if (style.visibility === "hidden" || style.display === "none" || style.opacity === "0") return false;
    return true;
  };

  const readLabel = (el) => {
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) {
      const text = labelledBy
        .split(/\s+/)
        .map((id) => {
          const node = document.getElementById(id);
          return node ? node.innerText || node.textContent || "" : "";
        })
        .join(" ")
        .replace(/\s+/g, " ")
        .trim();
      if (text) return text;
    }
    const aria = el.getAttribute("aria-label");
    if (aria && aria.trim()) return aria.trim();
    if (el.id) {
      let label = null;
      try {
        label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
      } catch {
        label = null;
      }
      if (label) {
        const text = (label.innerText || label.textContent || "").replace(/\s+/g, " ").trim();
        if (text) return text;
      }
    }
    const wrapping = el.closest("label");
    if (wrapping) {
      const text = (wrapping.innerText || wrapping.textContent || "").replace(/\s+/g, " ").trim();
      if (text) return text;
    }
    const container = el.closest("div,li,fieldset,td,section,article");
    if (container) {
      const explicit = container.querySelector("label, legend, .label, [class*='label'], [data-testid*='label']");
      if (explicit && !explicit.contains(el)) {
        const text = (explicit.innerText || explicit.textContent || "").replace(/\s+/g, " ").trim();
        if (text && text.length < 220) return text;
      }
    }
    const placeholder = el.getAttribute("placeholder");
    if (placeholder && placeholder.trim()) return placeholder.trim();
    return el.getAttribute("name") || "";
  };

  const jobTitle =
    (document.querySelector('meta[property="og:title"]') || {}).content ||
    (document.querySelector("h1") || {}).innerText ||
    document.title ||
    "";
  const company =
    (document.querySelector('meta[property="og:site_name"]') || {}).content ||
    location.hostname.replace(/^www\./, "");

  const registry = new Map();
  const fields = [];
  const elements = document.querySelectorAll("input, textarea, select");
  let counter = 0;

  for (const el of elements) {
    if (counter >= MAX_FIELDS) break;
    const tag = el.tagName.toLowerCase();
    const type =
      tag === "select" ? "select" : tag === "textarea" ? "textarea" : String(el.type || "text").toLowerCase();
    if (tag === "input" && SKIP_TYPES.has(type)) continue;
    if (el.disabled || el.readOnly) continue;
    if (el.getAttribute("aria-disabled") === "true") continue;
    if (el.getAttribute("aria-hidden") === "true") continue;
    if (!isVisible(el)) continue;
    const identity = `${el.getAttribute("name") || ""} ${el.id || ""} ${el.getAttribute("autocomplete") || ""}`;
    const label = readLabel(el).slice(0, 300);
    if (SENSITIVE.test(`${identity} ${label} ${el.getAttribute("placeholder") || ""}`)) continue;
    if (type === "search") continue;
    if (SEARCHISH.test(el.getAttribute("name") || "") && !el.getAttribute("autocomplete")) continue;

    counter += 1;
    const id = `f${counter}`;
    registry.set(id, el);

    const descriptor = {
      id,
      label: label || id,
      type,
      name: (el.getAttribute("name") || "").slice(0, 100) || undefined,
      autocomplete: (el.getAttribute("autocomplete") || "").slice(0, 60) || undefined,
      placeholder: (el.getAttribute("placeholder") || "").slice(0, 160) || undefined,
      required: Boolean(el.required) || el.getAttribute("aria-required") === "true",
    };
    const maxLength = Number(el.getAttribute("maxlength"));
    if (Number.isFinite(maxLength) && maxLength > 0) descriptor.maxLength = Math.min(maxLength, 5000);

    if (type === "select") {
      descriptor.options = Array.from(el.options || [])
        .map((option) => (option.text || "").replace(/\s+/g, " ").trim())
        .filter((text) => text && !/^(--|—|-|sélectionner|selectionner|choisir|select|choose)/i.test(text))
        .slice(0, 60)
        .map((text) => text.slice(0, 120));
      if (!descriptor.options.length) {
        registry.delete(id);
        counter -= 1;
        continue;
      }
    }

    fields.push(descriptor);
  }

  window.__aubaineRegistry = registry;
  if (!Array.isArray(window.__aubaineUndo)) window.__aubaineUndo = [];
  const filledByExtension = window.__aubaineUndo.some(
    (entry) => entry?.el?.isConnected && entry.el.dataset.aubaineFilled === "1",
  );

  return {
    fields,
    filledByExtension,
    page: {
      title: String(jobTitle).replace(/\s+/g, " ").trim().slice(0, 200),
      company: String(company).replace(/\s+/g, " ").trim().slice(0, 120),
      url: location.href.slice(0, 500),
      host: location.hostname.replace(/^www\./, ""),
    },
  };
}

function fillPageFields(payload) {
  const registry = window.__aubaineRegistry;
  if (!registry || typeof registry.get !== "function") {
    return { filled: 0, skipped: 0, labels: [], error: "Relancez l’analyse de la page." };
  }
  const SENSITIVE = /password|passcode|mot de passe|code secret|one.?time|\botp\b|\b2fa\b|code de (?:v[eé]rification|confirmation|s[eé]curit[eé])|verification code|security code|\bpin\b|\bcvv\b|\bcvc\b|card.?number|num[eé]ro de carte|\biban\b|\bcaptcha\b|consentement|politique de confidentialit[eé]|privacy policy|j['’]accepte|i agree|terms and conditions|conditions g[eé]n[eé]rales/i;
  const BLOCKED_TYPES = new Set(["password", "file", "checkbox", "radio", "hidden", "submit", "button"]);
  const answers = Array.isArray(payload && payload.answers) ? payload.answers : [];
  const overwrite = Boolean(payload && payload.overwrite);
  const undo = Array.isArray(window.__aubaineUndo) ? window.__aubaineUndo : [];
  const tracked = new Set(undo.map((entry) => entry && entry.el).filter(Boolean));
  const labels = [];
  let skipped = 0;
  let filledCount = 0;
  let firstElement = null;

  // On mémorise la valeur d'origine une seule fois par champ, même après plusieurs passages.
  const remember = (el) => {
    if (tracked.has(el)) return;
    tracked.add(el);
    undo.push({
      el,
      value: el.value,
      outline: el.style.outline,
      offset: el.style.outlineOffset,
      filled: el.dataset.aubaineFilled,
    });
  };

  const nativeSet = (el, value) => {
    const proto =
      el instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : el instanceof HTMLSelectElement
          ? HTMLSelectElement.prototype
          : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
    if (descriptor && descriptor.set) descriptor.set.call(el, value);
    else el.value = value;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  };

  for (const answer of answers) {
    const el = registry.get(answer && answer.id);
    if (!el || typeof answer.value !== "string" || !answer.value.trim()) continue;
    if (!el.isConnected || BLOCKED_TYPES.has(String(el.type || "").toLowerCase())) continue;
    const label = Array.from(el.labels || []).map((item) => item.textContent || "").join(" ");
    if (SENSITIVE.test(`${el.name || ""} ${el.id || ""} ${el.getAttribute("autocomplete") || ""} ${el.getAttribute("aria-label") || ""} ${el.getAttribute("placeholder") || ""} ${label}`)) continue;
    if (el.disabled || el.readOnly) continue;
    if (!overwrite && el.value && el.value.trim() && el.dataset.aubaineFilled !== "1") {
      skipped += 1;
      continue;
    }

    const value = answer.value.trim();
    try {
      if (el instanceof HTMLSelectElement) {
        const target = value.toLowerCase();
        const option =
          Array.from(el.options).find((item) => (item.text || "").trim() === value) ||
          Array.from(el.options).find((item) => (item.text || "").trim().toLowerCase() === target) ||
          Array.from(el.options).find((item) => (item.text || "").trim().toLowerCase().includes(target));
        if (!option) {
          skipped += 1;
          continue;
        }
        remember(el);
        nativeSet(el, option.value);
      } else {
        remember(el);
        nativeSet(el, value);
      }
      el.dataset.aubaineFilled = "1";
      filledCount += 1;
      if (!firstElement) firstElement = el;
      el.style.outline = "2px solid #2f7865";
      el.style.outlineOffset = "2px";
      labels.push((answer.label || el.getAttribute("aria-label") || el.getAttribute("name") || "champ").toString().slice(0, 80));
    } catch {
      skipped += 1;
    }
  }

  window.__aubaineUndo = undo;
  if (firstElement && typeof firstElement.scrollIntoView === "function") {
    try {
      firstElement.scrollIntoView({ behavior: "smooth", block: "center" });
    } catch {
      firstElement.scrollIntoView();
    }
  }

  return { filled: filledCount, skipped, labels };
}

function undoFillPage() {
  const undo = Array.isArray(window.__aubaineUndo) ? window.__aubaineUndo : [];
  let restored = 0;
  for (let index = undo.length - 1; index >= 0; index -= 1) {
    const entry = undo[index];
    const el = entry && entry.el;
    if (!el) continue;
    try {
      const proto =
        el instanceof HTMLTextAreaElement
          ? HTMLTextAreaElement.prototype
          : el instanceof HTMLSelectElement
            ? HTMLSelectElement.prototype
            : HTMLInputElement.prototype;
      const descriptor = Object.getOwnPropertyDescriptor(proto, "value");
      if (descriptor && descriptor.set) descriptor.set.call(el, entry.value || "");
      else el.value = entry.value || "";
      el.dispatchEvent(new Event("input", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
      el.style.outline = entry.outline || "";
      el.style.outlineOffset = entry.offset || "";
      if (entry.filled) el.dataset.aubaineFilled = entry.filled;
      else delete el.dataset.aubaineFilled;
      restored += 1;
    } catch {
      /* ignore */
    }
  }
  window.__aubaineUndo = [];
  return { restored };
}

// Ces fonctions sont injectées dans la page et ne doivent dépendre d'aucune variable externe.
function inspectSubmission() {
  if (window.__aubaineSubmittedUrl === location.href) {
    return { ready: false, reason: "Un envoi a déjà été tenté sur cette page. Vérifiez le résultat sur le site avant de réessayer." };
  }
  const visible = (el) => {
    const style = getComputedStyle(el);
    return Boolean(el.getClientRects().length) && !el.disabled &&
      style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  };
  const registry = window.__aubaineRegistry;
  const filled = Array.isArray(window.__aubaineUndo) && window.__aubaineUndo.some(
    (entry) => entry && entry.el && entry.el.isConnected && entry.el.dataset.aubaineFilled === "1",
  );
  const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'))
    .filter(visible)
    .filter((el) => el.type === "submit")
    .filter((el) => /postuler|envoyer (?:ma |la |une )?candidature|soumettre (?:ma |la |une )?candidature|submit application|apply now|send application/i
      .test((el.innerText || el.value || el.getAttribute("aria-label") || "").trim()))
    .filter((el) => !/suivant|continuer|next|search|rechercher|save|enregistrer|brouillon/i
      .test(el.innerText || el.value || ""));
  const candidates = buttons.filter((button) => button.closest("form")?.querySelector('[data-aubaine-filled="1"]'));
  if (!filled || !registry || !registry.size) {
    return { ready: false, reason: "Remplissez d’abord cette page avec l’extension." };
  }
  if (candidates.length !== 1) {
    return { ready: false, reason: "Bouton d’envoi final introuvable ou ambigu. Envoyez manuellement sur ce site." };
  }
  const button = candidates[0];
  const form = button.closest("form");
  if (!form || !form.isConnected) return { ready: false, reason: "Formulaire introuvable." };
  const controls = Array.from(form.querySelectorAll("input, select, textarea")).filter(visible);
  const missing = controls.filter((el) => (el.required || el.getAttribute("aria-required") === "true") && (
    (el.type === "checkbox" || el.type === "radio") ? !el.checked :
      el.type === "file" ? !el.files?.length : !String(el.value || "").trim()
  ));
  if (missing.length || !form.checkValidity()) {
    return { ready: false, reason: "Des champs obligatoires manquent (CV, consentement ou autre). Complétez-les vous-même." };
  }
  if (document.querySelector('[class*="captcha" i], [id*="captcha" i], iframe[src*="recaptcha"], iframe[src*="hcaptcha"]')) {
    return { ready: false, reason: "Un CAPTCHA est présent. Validez-le et envoyez manuellement." };
  }
  const label = (button.innerText || button.value || button.getAttribute("aria-label") || "").trim().slice(0, 100);
  window.__aubaineSubmission = { button, form, label, url: location.href, inspectedAt: Date.now() };
  return {
    ready: true,
    host: location.hostname,
    url: location.href,
    label,
    title: document.title.slice(0, 150),
  };
}

function submitReviewedApplication(expected) {
  const inspection = window.__aubaineSubmission;
  if (!inspection || !expected || location.href !== expected.url ||
    location.hostname !== expected.host || inspection.url !== expected.url ||
    inspection.label !== expected.label || Date.now() - inspection.inspectedAt > 60_000) {
    return { clicked: false, reason: "La page ou le bouton a changé. Vérifiez de nouveau le formulaire." };
  }
  const { button, form } = inspection;
  window.__aubaineSubmission = null; // un seul essai, sans double envoi
  if (window.__aubaineSubmittedUrl === location.href) {
    return { clicked: false, reason: "Envoi déjà tenté sur cette page." };
  }
  if (!button.isConnected || !form.isConnected || button.disabled || button.type !== "submit" || button.closest("form") !== form ||
    (button.innerText || button.value || button.getAttribute("aria-label") || "").trim().slice(0, 100) !== expected.label) {
    return { clicked: false, reason: "Le bouton d’envoi a changé. Vérifiez de nouveau." };
  }
  const visible = (el) => {
    const style = getComputedStyle(el);
    return Boolean(el.getClientRects().length) &&
      style.visibility !== "hidden" && style.display !== "none" && style.opacity !== "0";
  };
  const controls = Array.from(form.querySelectorAll("input,select,textarea")).filter(visible);
  if (!form.querySelector('[data-aubaine-filled="1"]') ||
    controls.some((el) => (el.required || el.getAttribute("aria-required") === "true") && (
    (el.type === "checkbox" || el.type === "radio") ? !el.checked :
      el.type === "file" ? !el.files?.length : !String(el.value || "").trim()
  )) || !form.checkValidity() ||
    document.querySelector('[class*="captcha" i], [id*="captcha" i], iframe[src*="recaptcha"], iframe[src*="hcaptcha"]')) {
    return { clicked: false, reason: "Le formulaire n’est plus complet ou contient un CAPTCHA. Envoyez manuellement." };
  }
  window.__aubaineSubmittedUrl = location.href;
  button.click();
  return { clicked: true, status: "unverified" };
}

/* ------------------------------------------------------------------ */
/* Orchestration                                                       */
/* ------------------------------------------------------------------ */

async function runInTab(tabId, func, args) {
  try {
    const injection = await chrome.scripting.executeScript({ target: { tabId }, func, args: args || [] });
    return injection && injection[0] ? injection[0].result : null;
  } catch (error) {
    const message = String((error && error.message) || "");
    if (message.includes("Cannot access") || message.includes("chrome://") || message.includes("edge://")) {
      throw new Error("Cette page est protégée par le navigateur. Ouvrez une offre d’emploi puis réessayez.");
    }
    throw new Error("Impossible d’analyser cette page. Rechargez-la puis réessayez.");
  }
}

async function fillTab(tabId, options) {
  const session = await ensureSession();
  if (!session) throw new Error("Connectez-vous à AUBAINE JOB pour continuer.");

  broadcast({ type: "FILL_PROGRESS", step: "profile", message: "Chargement de votre profil…" });
  const profile = await fetchProfile(session);
  if (!profile) throw new Error("Profil introuvable. Ouvrez AUBAINE JOB et complétez votre profil maître.");
  if (!profile.fullName.trim()) throw new Error("Votre profil maître est vide. Renseignez au moins votre nom dans AUBAINE JOB.");

  broadcast({ type: "FILL_PROGRESS", step: "scan", message: "Analyse des champs de la page…" });
  const scan = await runInTab(tabId, scanPageFields);
  if (!scan || !scan.fields || !scan.fields.length) {
    throw new Error("Aucun champ de candidature détecté. Ouvrez le formulaire de l’offre puis réessayez.");
  }

  broadcast({ type: "FILL_PROGRESS", step: "ai", message: "L’IA prépare vos réponses…" });
  const response = await fetch(`${CONFIG.workerBase}/api/ai/fill`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${session.accessToken}`,
    },
    body: JSON.stringify({
      profile,
      fields: scan.fields,
      job: { title: scan.page.title, company: scan.page.company, url: scan.page.url },
    }),
  });
  const data = await response.json().catch(() => ({}));

  if (response.status === 401) {
    await clearSession();
    throw new Error("Votre session a expiré. Reconnectez-vous dans l’extension.");
  }
  if (!response.ok) {
    throw new Error(data.error || "Le service IA n’a pas répondu. Réessayez dans un instant.");
  }
  if (!Array.isArray(data.answers) || !data.answers.length) {
    throw new Error("L’IA n’a préparé aucune réponse pour cette page.");
  }

  broadcast({ type: "FILL_PROGRESS", step: "fill", message: "Remplissage du formulaire…" });
  const result = await runInTab(tabId, fillPageFields, [
    { answers: data.answers, overwrite: Boolean(options && options.overwrite) },
  ]);
  if (!result) throw new Error("Le remplissage a échoué. Rechargez la page puis réessayez.");

  return {
    ...result,
    provider: data.provider || "cloudflare",
    model: data.model || "",
    host: scan.page.host,
    title: scan.page.title,
    detected: scan.fields.length,
  };
}

async function inspectTabSubmission(tabId) {
  const session = await ensureSession();
  if (!session) throw new Error("Connectez-vous à AUBAINE JOB pour continuer.");
  const result = await runInTab(tabId, inspectSubmission);
  if (!result) throw new Error("Impossible de vérifier le formulaire.");
  return result;
}

async function submitTab(tabId, expected) {
  const session = await ensureSession();
  if (!session) throw new Error("Votre session a expiré. Reconnectez-vous.");
  if (!expected || !expected.url || !expected.host || !expected.label) {
    throw new Error("Vérification préalable manquante.");
  }
  let result;
  try {
    result = await runInTab(tabId, submitReviewedApplication, [expected]);
  } catch {
    // Un site peut naviguer immédiatement après le clic et interrompre le retour de l'injection.
    // Dans ce cas, ne jamais inviter à relancer aveuglément (risque de double candidature).
    return { clicked: false, status: "unknown",
      reason: "Le site a peut-être changé de page pendant l’envoi. Vérifiez la confirmation avant tout nouvel essai." };
  }
  if (!result || !result.clicked) throw new Error(result?.reason || "L’envoi n’a pas pu être lancé.");
  return result;
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const type = message && message.type;
  const tabId = message && message.tabId;

  const reply = (promise) => {
    promise
      .then((data) => sendResponse({ ok: true, data }))
      .catch((error) => sendResponse({ ok: false, error: String((error && error.message) || error) }));
    return true;
  };

  if (type === "GET_STATE") {
    return reply(
      (async () => {
        const session = await ensureSession();
        let scan = null;
        let tabError = "";
        if (tabId) {
          try {
            scan = await runInTab(tabId, scanPageFields);
          } catch (error) {
            tabError = String((error && error.message) || error);
          }
        }
        return {
          session: session ? { email: session.user.email, userId: session.user.id } : null,
          scan,
          tabError,
        };
      })(),
    );
  }

  if (type === "SIGN_IN") {
    return reply(
      (async () => {
        const session = await signIn(String(message.email || "").trim(), String(message.password || ""));
        return { email: session.user.email };
      })(),
    );
  }

  if (type === "SIGN_OUT") {
    return reply(
      (async () => {
        await clearSession();
        return { signedOut: true };
      })(),
    );
  }

  if (type === "FILL") {
    return reply(fillTab(tabId, { overwrite: Boolean(message.overwrite) }));
  }

  if (type === "UNDO") {
    return reply(runInTab(tabId, undoFillPage));
  }

  if (type === "INSPECT_SUBMISSION") {
    return reply(inspectTabSubmission(tabId));
  }

  if (type === "SUBMIT_REVIEWED") {
    return reply(submitTab(tabId, message.expected));
  }

  return false;
});
