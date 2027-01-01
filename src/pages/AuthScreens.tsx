import { useState, type FormEvent } from "react";
import { Building2, Compass, ShieldCheck, Sparkles, Users } from "lucide-react";
import { ACCOUNT_ROLE_OPTIONS, type AccountRole } from "../lib/account-role";
import { translateAuthError } from "../lib/auth-errors";
import { buildAccessRequestMessage, mailtoRequestLink, whatsappRequestLink } from "../lib/access-control";
import { supabase } from "../lib/supabase";

export type AuthMode = "signin" | "signup" | "reset";

export function AuthScreen({ error: initialError = "" }: { error?: string }) {
  const [mode, setMode] = useState<AuthMode>("signin");
  const [role, setRole] = useState<AccountRole>("candidate");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState(initialError);
  const [notice, setNotice] = useState("");
  const [confirmationRequired, setConfirmationRequired] = useState(false);
  const [busy, setBusy] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError("");
    setNotice("");
    setConfirmationRequired(false);
    setPassword("");
    setConfirmPassword("");
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    setConfirmationRequired(false);

    if (mode === "reset") {
      const { error: resetError } = await supabase.auth.resetPasswordForEmail(email.trim(), {
        redirectTo: window.location.origin,
      });
      setBusy(false);
      if (resetError) {
        setError(translateAuthError(resetError.message));
        return;
      }
      setNotice("Si un compte existe pour cette adresse, un lien de réinitialisation vient d’être envoyé.");
      return;
    }

    if (mode === "signup" && password !== confirmPassword) {
      setBusy(false);
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }

    const result = mode === "signin"
      ? await supabase.auth.signInWithPassword({ email: email.trim(), password })
      : await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { full_name: fullName.trim(), role }, emailRedirectTo: window.location.origin },
        });
    setBusy(false);
    if (result.error) {
      setError(translateAuthError(result.error.message));
      setConfirmationRequired(result.error.message.toLowerCase().includes("email not confirmed"));
      return;
    }
    if (mode === "signup" && !result.data.session) {
      setConfirmationRequired(true);
      setNotice("Compte créé. Vérifiez votre adresse e-mail pour confirmer l’inscription.");
    }
  };

  const resendConfirmation = async () => {
    if (!supabase) return;
    if (!email.trim()) {
      setError("Saisissez d’abord votre adresse e-mail.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: resendError } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
      options: { emailRedirectTo: window.location.origin },
    });
    setBusy(false);
    if (resendError) {
      setError(translateAuthError(resendError.message));
      return;
    }
    setConfirmationRequired(false);
    setNotice("Un nouvel e-mail de confirmation vient d’être envoyé. Pensez à vérifier les courriers indésirables.");
  };

  const title = mode === "signin"
    ? "Retrouvez votre espace."
    : mode === "signup"
      ? "Créez votre compte."
      : "Réinitialisez votre mot de passe.";
  const subtitle = mode === "signin"
    ? "AUBAINE JOB est une application privée : connectez-vous avec un compte autorisé par le propriétaire."
    : mode === "signup"
      ? "Créez votre compte, puis demandez l’autorisation d’accès au propriétaire. L’accès n’est ouvert qu’après son approbation."
      : "Saisissez votre adresse e-mail pour recevoir un lien sécurisé.";

  return (
    <div className="auth-page">
      <div className="auth-shell">
      <form className="auth-panel" onSubmit={(event) => void submit(event)}>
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
        <p>{subtitle}</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        {notice && <div className="form-success" role="status">{notice}</div>}
        {confirmationRequired && (
          <button
            type="button"
            className="text-button auth-resend"
            disabled={busy}
            onClick={() => void resendConfirmation()}
          >
            Renvoyer l’e-mail de confirmation
          </button>
        )}
        {mode === "signup" && (
          <label className="field">
            <span>Nom complet</span>
            <input autoComplete="name" required value={fullName} onChange={(event) => setFullName(event.target.value)} />
          </label>
        )}
        {mode === "signup" && (
          <fieldset className="auth-roles">
            <legend>Je crée mon compte comme</legend>
            {ACCOUNT_ROLE_OPTIONS.map((option) => (
              <label className={`auth-role ${role === option.value ? "auth-role-selected" : ""}`} key={option.value}>
                <input
                  type="radio"
                  name="account-role"
                  value={option.value}
                  checked={role === option.value}
                  onChange={() => setRole(option.value)}
                />
                <span><strong>{option.label}</strong><small>{option.description}</small></span>
              </label>
            ))}
          </fieldset>
        )}
        <label className="field">
          <span>Adresse e-mail</span>
          <input type="email" autoComplete="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        {mode !== "reset" && (
          <label className="field">
            <span>Mot de passe</span>
            <input
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              minLength={8}
              required
              value={password}
              onChange={(event) => setPassword(event.target.value)}
            />
          </label>
        )}
        {mode === "signup" && (
          <label className="field">
            <span>Confirmer le mot de passe</span>
            <input
              type="password"
              autoComplete="new-password"
              minLength={8}
              required
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
            />
          </label>
        )}
        <button className="button button-primary auth-submit" disabled={busy}>
          {busy ? "Un instant…" : mode === "signin" ? "Se connecter" : mode === "signup" ? "Créer mon compte" : "Envoyer le lien"}
        </button>
        {mode === "signin" && (
          <button type="button" className="text-button auth-forgot" onClick={() => switchMode("reset")}>
            Mot de passe oublié ?
          </button>
        )}
        <button
          type="button"
          className="text-button auth-switch"
          onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
        >
          {mode === "reset"
            ? "Revenir à la connexion"
            : mode === "signin"
              ? "Première visite ? Créer un compte"
              : "Déjà un compte ? Se connecter"}
        </button>
        <div className="auth-guest">
          <a
            className="button button-outline auth-guest-button"
            href={whatsappRequestLink(buildAccessRequestMessage({ email, fullName }))}
            target="_blank"
            rel="noopener noreferrer"
          >
            Demander mon code d’accès sur WhatsApp
          </a>
          <a
            className="button button-outline auth-guest-button"
            href={mailtoRequestLink(buildAccessRequestMessage({ email, fullName }))}
          >
            Demander mon code d’accès par e-mail
          </a>
          <p>
            L’accès à AUBAINE JOB et aux autres applications AUBAINE se fait uniquement sur autorisation
            du propriétaire. Créez votre compte, puis demandez votre code d’accès : il vous est transmis
            par WhatsApp ou par e-mail.
          </p>
        </div>
        <p className="auth-privacy"><ShieldCheck size={15} /> Vos données restent isolées dans votre espace.</p>
        <p className="auth-contact">
          Besoin d’aide ? <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="tel:+243851306600">+243 851 306 600</a>
        </p>
      </form>
      <aside className="auth-story">
        <span className="auth-story-badge"><Sparkles size={13} /> AUBAINE TALENT</span>
        <h2>Votre carrière ne se joue pas au hasard.</h2>
        <p>Un espace professionnel qui relie votre profil, vos candidatures et les décisions qui font réellement avancer votre parcours.</p>
        <ul>
          <li><Compass size={18} /><div><strong>Recherche approfondie par profil</strong><span>Seules les offres en rapport avec le profil du candidat sont retenues.</span></div></li>
          <li><Users size={18} /><div><strong>Entreprises & communautés</strong><span>ONG, associations, écoles, coopératives et entreprises publient leurs offres.</span></div></li>
          <li><Building2 size={18} /><div><strong>Aubaine Talent</strong><span>SIRH, présences, paie et marketplace de talents vérifiés.</span></div></li>
          <li><ShieldCheck size={18} /><div><strong>Vous gardez le contrôle</strong><span>Aucune candidature envoyée sans votre accord explicite.</span></div></li>
        </ul>
        <div className="auth-story-foot">AUBAINE JOB · Accès privé sur autorisation du propriétaire</div>
      </aside>
      </div>
    </div>
  );
}


export function PasswordRecoveryScreen({ onDone }: { onDone: () => void }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase || saved) return;
    if (password !== confirmPassword) {
      setError("Les deux mots de passe ne correspondent pas.");
      return;
    }
    setBusy(true);
    setError("");
    setNotice("");
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (updateError) {
      setError(translateAuthError(updateError.message));
      return;
    }
    setSaved(true);
    setNotice("Votre mot de passe a bien été mis à jour. Ouverture de votre espace…");
    window.setTimeout(onDone, 1200);
  };

  return (
    <div className="auth-page">
      <form className="auth-panel" onSubmit={(event) => void submit(event)}>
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
        <h1>Choisissez un nouveau mot de passe.</h1>
        <p>Votre lien de réinitialisation est actif. Définissez un mot de passe d’au moins 8 caractères.</p>
        {error && <div className="form-alert" role="alert">{error}</div>}
        {notice && <div className="form-success" role="status">{notice}</div>}
        <label className="field">
          <span>Nouveau mot de passe</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            autoFocus
            disabled={saved}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </label>
        <label className="field">
          <span>Confirmer le mot de passe</span>
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            required
            disabled={saved}
            value={confirmPassword}
            onChange={(event) => setConfirmPassword(event.target.value)}
          />
        </label>
        <button className="button button-primary auth-submit" disabled={busy || saved}>
          {busy ? "Un instant…" : saved ? "Mot de passe enregistré" : "Enregistrer le mot de passe"}
        </button>
        <button type="button" className="text-button auth-switch" onClick={() => void cancelRecovery(onDone)}>
          Revenir à la connexion
        </button>
        <p className="auth-privacy"><ShieldCheck size={15} /> Vos données restent isolées dans votre espace.</p>
        <p className="auth-contact">
          Besoin d’aide ? <a href="mailto:aubaineservice6@gmail.com">aubaineservice6@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="mailto:josuemitimajoseph@gmail.com">josuemitimajoseph@gmail.com</a>
          <span aria-hidden="true">·</span>
          <a href="tel:+243851306600">+243 851 306 600</a>
        </p>
      </form>
    </div>
  );
}


async function cancelRecovery(onDone: () => void) {
  await supabase?.auth.signOut();
  onDone();
}

