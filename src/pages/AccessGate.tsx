import { useState, type FormEvent } from "react";
import {
  CheckCircle2,
  Clock3,
  KeyRound,
  LogOut,
  Mail,
  MessageCircle,
  RefreshCw,
  Send,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import {
  buildAccessRequestMessage,
  formatAccessCode,
  mailtoRequestLink,
  normalizeAccessCode,
  redeemAccessCode,
  submitAccessRequest,
  whatsappRequestLink,
  type AccessState,
} from "../lib/access-control";
import { supabase } from "../lib/supabase";

/**
 * Écran d'accès privé : un compte connecté mais non approuvé par le propriétaire ne voit
 * aucune donnée. Il demande son code d'accès (formulaire, WhatsApp ou e-mail) ; le code
 * est généré automatiquement pour le propriétaire, qui le transmet à l'utilisateur.
 * L'utilisateur saisit ensuite le code reçu pour activer son accès.
 */
export function AccessGateScreen({
  state,
  fullName,
  onRefresh,
  onSignOut,
}: {
  state: AccessState;
  fullName?: string;
  onRefresh: () => Promise<void> | void;
  onSignOut: () => Promise<void> | void;
}) {
  const email = state.email;
  const [name, setName] = useState(fullName ?? "");
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(false);
  const [redeeming, setRedeeming] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [sent, setSent] = useState(false);
  const [codeError, setCodeError] = useState("");
  const [codeNotice, setCodeNotice] = useState("");

  const status = state.status;
  // Après l'envoi du formulaire, on reste sur l'écran d'attente jusqu'à ce que le
  // propriétaire ait généré le code (state.codeReady).
  const pendingView = status === "pending" || (sent && status === "none");
  const codeReady = pendingView && Boolean(state.codeReady);
  const message = buildAccessRequestMessage({ email, fullName: name, phone, reason });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) {
      setError("Le stockage des demandes est momentanément indisponible. Utilisez WhatsApp ou l’e-mail ci-dessous.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const result = await submitAccessRequest(supabase, { email, fullName: name, phone, reason });
    setBusy(false);
    if (!result.stored) {
      setError(
        `${result.error ?? "Enregistrement impossible."} Vous pouvez envoyer votre demande par WhatsApp ou e-mail ci-dessous.`,
      );
      return;
    }
    setSent(true);
    setNotice(
      "Votre demande est enregistrée. Le code d’accès est généré automatiquement pour le propriétaire, qui vous le transmet sur WhatsApp ou par e-mail.",
    );
    await onRefresh();
  };

  const activate = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) {
      setCodeError("Activation momentanément indisponible. Réessayez plus tard.");
      return;
    }
    if (normalizeAccessCode(code).length !== 8) {
      setCodeError("Saisissez le code d’accès à 8 caractères reçu du propriétaire (ex. ABCD-2345).");
      setCodeNotice("");
      return;
    }
    setRedeeming(true);
    setCodeError("");
    setCodeNotice("");
    const result = await redeemAccessCode(supabase, { email, code });
    setRedeeming(false);
    if (!result.ok) {
      setCodeError(result.message);
      return;
    }
    setCodeNotice(result.message);
    await onRefresh();
  };

  const refresh = async () => {
    setChecking(true);
    setError("");
    try {
      await onRefresh();
    } finally {
      setChecking(false);
    }
  };

  const title = status === "refused"
    ? "Votre demande d’accès a été refusée."
    : pendingView
      ? codeReady
        ? "Votre code d’accès est prêt."
        : "Votre demande est enregistrée."
      : "Accès privé — demandez votre code d’accès.";

  const description = status === "refused"
    ? "Vous pouvez contacter le propriétaire pour en connaître le motif ou lui redemander un accès."
    : pendingView
      ? codeReady
        ? "Le propriétaire a reçu votre code d’accès. Demandez-le-lui sur WhatsApp ou par e-mail, puis saisissez-le ci-dessous pour activer votre accès."
        : "Le propriétaire reçoit automatiquement votre code d’accès et vous le transmet sur WhatsApp ou par e-mail. Dès que vous l’avez, saisissez-le ci-dessous pour activer votre accès."
      : "AUBAINE JOB est une application privée. Remplissez la demande ci-dessous : votre code d’accès est généré automatiquement pour le propriétaire, qui vous le transmet sur WhatsApp ou par e-mail. Saisissez ensuite ce code pour activer votre accès. Tant qu’il n’est pas activé, aucune donnée n’est accessible.";

  return (
    <div className="auth-page">
      <div className="auth-shell">
        <div className="auth-panel">
          <a className="auth-brand" href="/" aria-label="Aubaine Service — Tech Solution Pro">
            <img
              className="auth-logo"
              src="/aubaine-service-logo.png"
              alt="Aubaine Service — Tech Solution Pro"
              width={760}
              height={480}
            />
            <span className="auth-app-name">AUBAINE JOB</span>
          </a>
          <h1>{title}</h1>
          <p>{description}</p>
          <p className="auth-privacy" style={{ marginBottom: 14 }}>
            <KeyRound size={15} /> Compte connecté : <strong>{email}</strong>
          </p>
          {error && <div className="form-alert" role="alert">{error}</div>}
          {notice && <div className="form-success" role="status">{notice}</div>}

          {pendingView && (
            <div className="access-status" role="status">
              {codeReady ? <ShieldCheck size={18} /> : <Clock3 size={18} />}
              <span>
                {codeReady
                  ? "Votre code d’accès a été généré et transmis au propriétaire. Demandez-le-lui sur WhatsApp ou par e-mail, puis saisissez-le ci-dessous."
                  : "Votre demande est en attente. Le propriétaire reçoit automatiquement votre code d’accès ; vous pouvez le relancer sur WhatsApp ou par e-mail."}
              </span>
            </div>
          )}

          {codeReady && (
            <form className="access-code-box" onSubmit={(event) => void activate(event)}>
              <strong><KeyRound size={15} /> J’ai reçu mon code d’accès</strong>
              <div className="access-code-row">
                <label className="sr-only" htmlFor="access-code">Code d’accès</label>
                <input
                  id="access-code"
                  value={code}
                  onChange={(event) => setCode(event.target.value.toUpperCase())}
                  onBlur={() => setCode((value) => formatAccessCode(value))}
                  placeholder="ABCD-2345"
                  autoComplete="one-time-code"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={12}
                  inputMode="text"
                />
                <button className="button button-primary" disabled={redeeming}>
                  <CheckCircle2 size={16} /> {redeeming ? "Activation…" : "Activer mon code"}
                </button>
              </div>
              <small>Code à 8 caractères remis par le propriétaire, valable 7 jours et à usage unique.</small>
              {codeError && <div className="form-alert" role="alert">{codeError}</div>}
              {codeNotice && <div className="form-success" role="status">{codeNotice}</div>}
            </form>
          )}

          {!pendingView && (
            <form onSubmit={(event) => void submit(event)}>
              <label className="field">
                <span>Nom complet</span>
                <input value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
              </label>
              <label className="field">
                <span>Téléphone / WhatsApp (pour recevoir le code)</span>
                <input
                  type="tel"
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                  autoComplete="tel"
                  placeholder="+243 8XX XXX XXX"
                />
              </label>
              <label className="field">
                <span>Pourquoi souhaitez-vous utiliser AUBAINE JOB ?</span>
                <textarea
                  rows={3}
                  required
                  minLength={10}
                  value={reason}
                  onChange={(event) => setReason(event.target.value)}
                  placeholder="Ex. : recherche d’emploi, recrutement pour mon entreprise, publication d’offres…"
                />
              </label>
              <button className="button button-primary auth-submit" disabled={busy}>
                <Send size={16} /> {busy ? "Envoi…" : "Demander mon code d’accès"}
              </button>
            </form>
          )}

          <div className="access-contact">
            <a
              className="button button-outline"
              href={whatsappRequestLink(message)}
              target="_blank"
              rel="noopener noreferrer"
            >
              <MessageCircle size={16} /> Demander le code sur WhatsApp
            </a>
            <a className="button button-outline" href={mailtoRequestLink(message)}>
              <Mail size={16} /> Demander le code par e-mail
            </a>
          </div>

          <div className="access-contact">
            <button type="button" className="button button-outline" disabled={checking} onClick={() => void refresh()}>
              <RefreshCw size={16} /> {checking ? "Vérification…" : "Vérifier si mon code est prêt"}
            </button>
            <button type="button" className="text-button auth-switch" onClick={() => void onSignOut()}>
              <LogOut size={15} /> Se déconnecter
            </button>
          </div>

          <p className="auth-privacy" style={{ marginTop: 16 }}>
            {status === "refused" ? <ShieldX size={15} /> : <ShieldCheck size={15} />}
            {" "}Accès réservé aux personnes autorisées par le propriétaire.
          </p>
          <p className="auth-contact">
            Propriétaire : <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
            <span aria-hidden="true">·</span>
            <a href="tel:+243851306600">+243 851 306 600</a>
          </p>
        </div>
        <aside className="auth-story">
          <span className="auth-story-badge"><ShieldCheck size={13} /> ACCÈS PRIVÉ</span>
          <h2>Chaque accès passe par un code généré pour le propriétaire.</h2>
          <p>
            Les applications et logiciels AUBAINE sont privés. Seuls le propriétaire et les comptes qu’il
            approuve peuvent utiliser AUBAINE JOB et consulter des données.
          </p>
          <ul>
            <li><MessageCircle size={18} /><div><strong>Demandez votre code</strong><span>Par WhatsApp, e-mail ou formulaire : votre demande est liée à votre adresse e-mail.</span></div></li>
            <li><KeyRound size={18} /><div><strong>Code à usage unique</strong><span>Généré automatiquement pour le propriétaire, valable 7 jours ; lui seul l’active.</span></div></li>
            <li><ShieldCheck size={18} /><div><strong>Données verrouillées</strong><span>Vos données restent isolées et protégées en base.</span></div></li>
          </ul>
          <div className="auth-story-foot">AUBAINE JOB · Accès sur autorisation du propriétaire</div>
        </aside>
      </div>
    </div>
  );
}
