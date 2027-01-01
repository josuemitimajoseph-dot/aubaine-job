/* Espace d'autorisation d'accès réservé à l'administrateur concepteur d'AUBAINE JOB.
   Page autonome, hors de l'application utilisateur. Aucun secret service_role :
   l'appel à is_app_owner() côté Supabase vérifie le droit à chaque action. */
(function () {
  "use strict";

  const SUPABASE_URL = "https://rqfmlnxkrnbldcktoeph.supabase.co";
  const PUBLISHABLE_KEY = "sb_publishable_E8ZdatevvxoGskGPUzVuYw_NcKTIhRa";
  const OWNER_EMAILS = ["josuemitimajoseph@gmail.com"];
  const TOKEN_KEY = "aubaine-admin-acces-token";
  const EMAIL_KEY = "aubaine-admin-acces-email";

  let token = sessionStorage.getItem(TOKEN_KEY) || "";
  let ownerEmail = sessionStorage.getItem(EMAIL_KEY) || "";
  let rows = [];
  let filter = "all";

  const $ = (id) => document.getElementById(id);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function showMessage(text, ok) {
    const box = $("message");
    box.textContent = text;
    box.className = "alert " + (ok ? "alert-ok" : "alert-warn");
    box.classList.remove("hidden");
  }
  function clearMessage() { $("message").classList.add("hidden"); }
  function showSetupWarning(on) { $("setup-warning").classList.toggle("hidden", !on); }

  async function api(path, options) {
    const opts = options || {};
    const headers = Object.assign({
      apikey: PUBLISHABLE_KEY,
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    }, opts.headers || {});
    const res = await fetch(SUPABASE_URL + path, Object.assign({}, opts, { headers }));
    const raw = await res.text();
    let data = null;
    try { data = raw ? JSON.parse(raw) : null; } catch { data = raw; }
    if (!res.ok) {
      const msg = (data && data.message) || ("HTTP " + res.status);
      const err = new Error(msg);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async function verifyOwner() {
    if (!token || !OWNER_EMAILS.includes(ownerEmail.toLowerCase())) return false;
    const result = await api("/rest/v1/rpc/is_app_owner", { method: "POST", body: "{}" });
    return result === true;
  }

  function enterConsole() {
    $("login-card").classList.add("hidden");
    $("console").classList.remove("hidden");
    $("owner-line").textContent = "Connecté en tant que " + ownerEmail + " · concepteur autorisé";
    return loadRows();
  }

  function leaveConsole(message) {
    token = "";
    ownerEmail = "";
    sessionStorage.removeItem(TOKEN_KEY);
    sessionStorage.removeItem(EMAIL_KEY);
    $("console").classList.add("hidden");
    $("login-card").classList.remove("hidden");
    $("code-result").classList.add("hidden");
    if (message) showMessage(message, false);
  }

  async function login(event) {
    event.preventDefault();
    clearMessage();
    const email = $("email").value.trim().toLowerCase();
    const password = $("password").value;
    try {
      const res = await fetch(SUPABASE_URL + "/auth/v1/token?grant_type=password", {
        method: "POST",
        headers: { apikey: PUBLISHABLE_KEY, "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.access_token) throw new Error(data.error_description || data.msg || "Connexion refusée");
      token = data.access_token;
      ownerEmail = email;
      const allowed = await verifyOwner();
      if (!allowed) {
        leaveConsole("Accès refusé : seul l’administrateur concepteur peut gérer les autorisations.");
        return;
      }
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(EMAIL_KEY, ownerEmail);
      $("password").value = "";
      await enterConsole();
    } catch (err) {
      leaveConsole(err.message);
    }
  }

  async function loadRows() {
    clearMessage();
    try {
      rows = await api("/rest/v1/access_requests?select=*&order=created_at.desc");
      showSetupWarning(false);
      renderRows();
    } catch (err) {
      rows = [];
      renderRows();
      if (err.status === 404 || /could not find the table|relation .* does not exist/i.test(err.message)) {
        showSetupWarning(true);
      } else if (err.status === 401 || err.status === 403) {
        leaveConsole("Session expirée ou droits concepteur absents : reconnectez-vous.");
      } else {
        showMessage(err.message, false);
      }
    }
  }

  function badge(status) {
    const cls = status === "approved" ? "b-approved" : status === "refused" ? "b-refused" : "b-pending";
    const label = status === "approved" ? "Approuvé" : status === "refused" ? "Refusé / révoqué" : "En attente";
    return '<span class="badge ' + cls + '">' + label + "</span>";
  }

  function renderRows() {
    const list = filter === "all" ? rows : rows.filter((r) => r.status === filter);
    $("rows").innerHTML = list.length ? list.map((r) =>
      "<tr><td><strong>" + esc(r.full_name || "—") + "</strong><br><span class='muted'>" + esc(r.email) + "</span></td>" +
      "<td>" + esc(r.phone || "—") + "</td><td>" + esc(r.reason || "—") + "</td><td>" + badge(r.status) + "</td>" +
      "<td><div class='actions'>" +
      "<button class='btn btn-primary btn-sm' data-issue='" + esc(r.email) + "' data-name='" + esc(r.full_name || "") +
      "' data-phone='" + esc(r.phone || "") + "' type='button'>Générer le code</button>" +
      (r.status === "approved"
        ? "<button class='btn btn-danger btn-sm' data-status='refused' data-email='" + esc(r.email) + "' type='button'>Révoquer</button>"
        : "<button class='btn btn-outline btn-sm' data-status='approved' data-email='" + esc(r.email) + "' type='button'>Approuver sans code</button>" +
          "<button class='btn btn-danger btn-sm' data-status='refused' data-email='" + esc(r.email) + "' type='button'>Refuser</button>") +
      "</div></td></tr>").join("")
      : '<tr><td colspan="5" class="muted">Aucune demande d’accès.</td></tr>';

    $("rows").querySelectorAll("[data-issue]").forEach((b) => b.addEventListener("click", () => {
      $("issue-email").value = b.getAttribute("data-issue");
      $("issue-name").value = b.getAttribute("data-name");
      $("issue-phone").value = b.getAttribute("data-phone");
      $("issue-form").scrollIntoView({ behavior: "smooth", block: "center" });
    }));
    $("rows").querySelectorAll("[data-status]").forEach((b) => b.addEventListener("click", () =>
      decide(b.getAttribute("data-email"), b.getAttribute("data-status"))));
  }

  async function issue(event) {
    event.preventDefault();
    clearMessage();
    const email = $("issue-email").value.trim().toLowerCase();
    const validity = Number($("issue-validity").value) || 7;
    const button = $("issue-submit");
    button.disabled = true;
    try {
      const payload = {
        p_email: email,
        p_full_name: $("issue-name").value.trim(),
        p_phone: $("issue-phone").value.trim(),
      };
      let migrated = true;
      let result;
      try {
        result = await api("/rest/v1/rpc/issue_access_code", {
          method: "POST",
          body: JSON.stringify(Object.assign({}, payload, { p_validity_days: validity })),
        });
      } catch (err) {
        const notMigrated = err.status === 404 || /PGRST202|Could not find the function/i.test(err.message);
        if (!notMigrated) throw err;
        // Compatibilité : la base n'a pas encore la migration de validité (fonction 4 arguments, 7 jours).
        migrated = false;
        result = await api("/rest/v1/rpc/issue_access_code", {
          method: "POST",
          body: JSON.stringify(payload),
        });
      }
      if (!result || result.ok !== true) throw new Error((result && result.message) || "Génération refusée");
      const effectiveDays = migrated ? (result.validity_days || validity) : 7;
      showCode(result.code, email, result.expires_at, effectiveDays);
      showMessage(
        "Code généré pour " + email + " (valable " + effectiveDays + " jours). Transmettez-le à l’utilisateur." +
        (migrated ? "" : " Durée personnalisée indisponible : exécutez la migration 20270101010000_access_validity.sql dans Supabase."),
        true,
      );
      await loadRows();
    } catch (err) {
      showMessage(err.message, false);
    } finally {
      button.disabled = false;
    }
  }

  function showCode(code, email, expiresAt, validityDays) {
    $("code-result").classList.remove("hidden");
    $("code-value").textContent = code;
    const details = [
      validityDays ? "valable " + validityDays + " jours, à usage unique" : "",
      expiresAt ? "jusqu'au " + expiresAt : "",
    ].filter(Boolean).join(", ");
    const text = "Bonjour, voici votre code d'accès AUBAINE JOB : " + code +
      (details ? " (" + details + ")" : "") + ". Saisissez-le dans « J'ai reçu mon code d'accès ».";
    $("code-links").innerHTML =
      '<a class="btn btn-primary btn-sm" target="_blank" rel="noopener noreferrer" href="https://wa.me/?text=' +
      encodeURIComponent(text) + '">Envoyer sur WhatsApp</a>' +
      '<a class="btn btn-outline btn-sm" href="mailto:' + encodeURIComponent(email) +
      '?subject=' + encodeURIComponent("Votre code d'accès AUBAINE JOB") +
      '&body=' + encodeURIComponent(text) + '">Envoyer par e-mail</a>' +
      '<button class="btn btn-outline btn-sm" id="copy-code" type="button">Copier le message</button>';
    $("copy-code").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(text); showMessage("Message copié.", true); }
      catch { showMessage("Copie impossible : sélectionnez le code manuellement.", false); }
    });
  }

  async function decide(email, status) {
    clearMessage();
    try {
      await api("/rest/v1/access_requests?email=eq." + encodeURIComponent(email), {
        method: "PATCH",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify({ status }),
      });
      showMessage(status === "approved" ? "Accès approuvé pour " + email : "Accès refusé / révoqué pour " + email, true);
      await loadRows();
    } catch (err) {
      showMessage(err.message, false);
    }
  }

  $("login-form").addEventListener("submit", (e) => void login(e));
  $("issue-form").addEventListener("submit", (e) => void issue(e));
  $("refresh").addEventListener("click", () => void loadRows());
  $("logout").addEventListener("click", () => leaveConsole(""));
  document.querySelectorAll("[data-filter]").forEach((b) => b.addEventListener("click", () => {
    filter = b.getAttribute("data-filter");
    renderRows();
  }));

  if (token && ownerEmail) {
    verifyOwner().then((ok) => {
      if (ok) void enterConsole();
      else leaveConsole("Session concepteur invalide : reconnectez-vous.");
    }).catch(() => leaveConsole("Vérification du droit concepteur impossible."));
  }
})();
