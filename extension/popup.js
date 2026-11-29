const els = {
  loading: document.getElementById("loadingView"),
  login: document.getElementById("loginView"),
  app: document.getElementById("appView"),
  loginForm: document.getElementById("loginForm"),
  email: document.getElementById("email"),
  password: document.getElementById("password"),
  loginButton: document.getElementById("loginButton"),
  loginError: document.getElementById("loginError"),
  signOut: document.getElementById("signOutButton"),
  accountEmail: document.getElementById("accountEmail"),
  avatar: document.getElementById("avatar"),
  statusDot: document.getElementById("statusDot"),
  pageHost: document.getElementById("pageHost"),
  pageTitle: document.getElementById("pageTitle"),
  fieldCount: document.getElementById("fieldCount"),
  scanError: document.getElementById("scanError"),
  protect: document.getElementById("protectExisting"),
  fill: document.getElementById("fillButton"),
  undo: document.getElementById("undoButton"),
  progress: document.getElementById("progress"),
  progressText: document.getElementById("progressText"),
  result: document.getElementById("result"),
  resultError: document.getElementById("resultError"),
  submitSection: document.getElementById("submitSection"),
  inspect: document.getElementById("inspectButton"),
  submitReview: document.getElementById("submitReview"),
  submitTarget: document.getElementById("submitTarget"),
  reviewConfirmed: document.getElementById("reviewConfirmed"),
  submit: document.getElementById("submitButton"),
  submitError: document.getElementById("submitError"),
  submitResult: document.getElementById("submitResult"),
};

let activeTabId = null;
let busy = false;
let inspectedSubmission = null;

function clearSubmission() {
  inspectedSubmission = null;
  els.reviewConfirmed.checked = false;
  els.submit.disabled = true;
  els.submitReview.classList.add("hidden");
  setError(els.submitError, "");
}

function show(view) {
  els.loading.classList.add("hidden");
  els.login.classList.add("hidden");
  els.app.classList.add("hidden");
  if (view) view.classList.remove("hidden");
}

function setError(element, message) {
  if (!message) {
    element.textContent = "";
    element.classList.add("hidden");
    return;
  }
  element.textContent = message;
  element.classList.remove("hidden");
}

function setProgress(message) {
  if (!message) {
    els.progress.classList.add("hidden");
    return;
  }
  els.progressText.textContent = message;
  els.progress.classList.remove("hidden");
}

async function send(message) {
  try {
    const response = await chrome.runtime.sendMessage(message);
    if (!response) return { ok: false, error: "L’extension a été rechargée. Rouvrez cette fenêtre." };
    return response;
  } catch (error) {
    return { ok: false, error: "L’extension a été rechargée. Rouvrez cette fenêtre." };
  }
}

async function currentTab() {
  const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
  return tabs && tabs[0] ? tabs[0] : null;
}

function providerLabel(provider) {
  if (provider === "gemini") return "Gemini";
  if (provider === "cloudflare") return "IA Cloudflare";
  return "IA";
}

function renderScan(scan) {
  if (!scan || !scan.page) {
    els.pageHost.textContent = "Page non analysable";
    els.pageTitle.textContent = "Ouvrez une offre d’emploi dans un onglet normal.";
    els.fieldCount.textContent = "0 champ";
    els.fieldCount.classList.add("warn");
    els.fill.disabled = true;
    return;
  }
  els.pageHost.textContent = scan.page.host || "Page actuelle";
  els.pageTitle.textContent = scan.page.title || scan.page.url || "";
  const count = scan.fields.length;
  els.fieldCount.textContent = count === 0 ? "Aucun champ détecté" : `${count} champ${count > 1 ? "s" : ""} détecté${count > 1 ? "s" : ""}`;
  els.fieldCount.classList.toggle("warn", count === 0);
  els.fill.disabled = count === 0 || busy;
}

async function refresh() {
  const tab = await currentTab();
  activeTabId = tab ? tab.id : null;
  if (!activeTabId) {
    show(els.login);
    setError(els.loginError, "Ouvrez un onglet normal, puis cliquez de nouveau sur l’icône AUBAINE JOB.");
    return;
  }

  const state = await send({ type: "GET_STATE", tabId: activeTabId });
  if (!state.ok) {
    show(els.login);
    setError(els.loginError, state.error);
    return;
  }

  if (!state.data.session) {
    show(els.login);
    els.statusDot.classList.remove("online");
    els.statusDot.title = "Non connecté";
    return;
  }

  show(els.app);
  clearSubmission();
  els.statusDot.classList.add("online");
  els.statusDot.title = "Connecté";
  const email = state.data.session.email || "";
  els.accountEmail.textContent = email;
  els.avatar.textContent = email.charAt(0) || "A";

  renderScan(state.data.scan);
  els.submitSection.classList.toggle("hidden", !state.data.scan?.filledByExtension);
  setError(els.scanError, state.data.tabError || "");
}

els.loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  setError(els.loginError, "");
  els.loginButton.disabled = true;
  els.loginButton.textContent = "Connexion…";
  const response = await send({
    type: "SIGN_IN",
    email: els.email.value.trim(),
    password: els.password.value,
  });
  els.loginButton.disabled = false;
  els.loginButton.textContent = "Se connecter";
  if (!response.ok) {
    setError(els.loginError, response.error);
    return;
  }
  els.password.value = "";
  await refresh();
});

els.signOut.addEventListener("click", async () => {
  await send({ type: "SIGN_OUT" });
  setError(els.resultError, "");
  els.result.classList.add("hidden");
  els.undo.classList.add("hidden");
  els.submitSection.classList.add("hidden");
  clearSubmission();
  show(els.login);
  els.statusDot.classList.remove("online");
});

els.fill.addEventListener("click", async () => {
  if (busy || !activeTabId) return;
  busy = true;
  els.fill.disabled = true;
  els.fill.textContent = "Remplissage…";
  els.result.classList.add("hidden");
  els.undo.classList.add("hidden");
  els.submitSection.classList.add("hidden");
  clearSubmission();
  setError(els.resultError, "");
  setProgress("Préparation…");

  const response = await send({
    type: "FILL",
    tabId: activeTabId,
    overwrite: !els.protect.checked,
  });

  busy = false;
  els.fill.disabled = false;
  els.fill.textContent = "Remplir cette page";
  setProgress("");

  if (!response.ok) {
    setError(els.resultError, response.error);
    return;
  }

  const data = response.data || {};
  if (!data.filled) {
    setError(els.resultError, "Aucun champ n’a pu être rempli. Vérifiez que le formulaire est bien ouvert et visible.");
    return;
  }

  els.result.classList.remove("hidden");
  els.result.innerHTML = "";
  const title = document.createElement("strong");
  title.textContent = `${data.filled} champ${data.filled > 1 ? "s" : ""} rempli${data.filled > 1 ? "s" : ""}`;
  const detail = document.createElement("span");
  detail.textContent =
    data.skipped > 0
      ? `${data.skipped} champ${data.skipped > 1 ? "s" : ""} ignoré${data.skipped > 1 ? "s" : ""} (déjà rempli${data.skipped > 1 ? "s" : ""}).`
      : "Vérifiez les champs encadrés en vert avant d’envoyer.";
  const meta = document.createElement("span");
  meta.className = "meta";
  meta.textContent = `Réponses préparées par ${providerLabel(data.provider)}${data.model ? ` · ${data.model}` : ""}`;
  els.result.append(title, detail, meta);
  els.undo.classList.remove("hidden");
  els.submitSection.classList.remove("hidden");
  void runInspection();
});

els.undo.addEventListener("click", async () => {
  if (!activeTabId) return;
  const response = await send({ type: "UNDO", tabId: activeTabId });
  if (!response.ok) {
    setError(els.resultError, response.error);
    return;
  }
  els.result.classList.add("hidden");
  els.undo.classList.add("hidden");
  els.submitSection.classList.add("hidden");
  clearSubmission();
  setError(els.resultError, "");
});

async function runInspection() {
  if (busy || !activeTabId) return;
  clearSubmission();
  els.submitResult.classList.add("hidden");
  busy = true;
  els.inspect.disabled = true;
  const response = await send({ type: "INSPECT_SUBMISSION", tabId: activeTabId });
  busy = false;
  els.inspect.disabled = false;
  if (!response.ok || !response.data?.ready) {
    setError(els.submitError, response.error || response.data?.reason || "Le formulaire ne peut pas être envoyé automatiquement.");
    return;
  }
  inspectedSubmission = response.data;
  els.submitTarget.textContent = `Site : ${response.data.host} · bouton : « ${response.data.label} ». Vérifiez que ce site et ce dossier sont les bons.`;
  els.submitReview.classList.remove("hidden");
  els.submit.disabled = !els.reviewConfirmed.checked;
  setError(els.submitError, "");
}

els.inspect.addEventListener("click", () => { void runInspection(); });

els.reviewConfirmed.addEventListener("change", () => {
  els.submit.disabled = !inspectedSubmission || !els.reviewConfirmed.checked || busy;
});

els.submit.addEventListener("click", async () => {
  if (busy || !activeTabId || !inspectedSubmission || !els.reviewConfirmed.checked) return;
  const expected = inspectedSubmission;
  clearSubmission();
  busy = true;
  els.inspect.disabled = true;
  const response = await send({ type: "SUBMIT_REVIEWED", tabId: activeTabId, expected });
  busy = false;
  els.inspect.disabled = false;
  if (!response.ok) {
    setError(els.submitError, response.error);
    return;
  }
  els.submitSection.classList.remove("hidden");
  if (response.data?.status === "unknown") {
    setError(els.submitError, response.data.reason);
    return;
  }
  els.submitResult.textContent =
    "Le bouton d’envoi a été activé. Vérifiez le site : seule sa confirmation atteste que la candidature a réellement été reçue. Si un autre écran apparaît, terminez-le vous-même.";
  els.submitResult.classList.remove("hidden");
  els.undo.classList.add("hidden");
});

chrome.runtime.onMessage.addListener((message) => {
  if (!message || message.type !== "FILL_PROGRESS") return;
  if (message.message) setProgress(message.message);
});

refresh().catch((error) => {
  show(els.login);
  setError(els.loginError, String(error && error.message ? error.message : error));
});
