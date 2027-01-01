import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Check,
  Clock3,
  Copy,
  KeyRound,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  X,
} from "lucide-react";
import { PageHeading } from "../components/ui";
import {
  buildAccessCodeDeliveryMessage,
  decideAccessRequest,
  formatAccessCode,
  generateAccessCodeForRequest,
  generateAccessCodeForUser,
  listAccessRequests,
  mailtoSendLink,
  normalizeEmail,
  whatsappSendLink,
  type AccessRequestRow,
} from "../lib/access-control";
import { supabase } from "../lib/supabase";

const STATUS_LABEL: Record<AccessRequestRow["status"], string> = {
  pending: "En attente",
  approved: "Approuvé",
  refused: "Refusé",
};

type IssuedCode = {
  code: string;
  expiresAt: string;
  message: string;
};

function formatDate(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeStyle: "short" }).format(date);
}

function isFutureDate(value: string | null | undefined): boolean {
  if (!value) return false;
  const time = new Date(value).getTime();
  return !Number.isNaN(time) && time > Date.now();
}

/**
 * Espace propriétaire de gestion des accès AUBAINE JOB :
 * - consulter les demandes (formulaire, WhatsApp ou e-mail) ;
 * - chaque demande reçoit automatiquement un code d'accès à usage unique (8 caractères,
 *   7 jours), lisible uniquement par le propriétaire dans le coffre `access_code_vault` ;
 * - le propriétaire transmet le code à l'utilisateur par WhatsApp ou par e-mail ;
 * - approuver directement, refuser ou révoquer un accès, ou régénérer un code.
 */
export function AccessRequestsPage({ ownerEmail }: { ownerEmail: string }) {
  const [rows, setRows] = useState<AccessRequestRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState("");
  const [error, setError] = useState("");
  const [setupNeeded, setSetupNeeded] = useState(false);
  const [notice, setNotice] = useState("");
  const [filter, setFilter] = useState<"all" | AccessRequestRow["status"]>("all");
  const [issued, setIssued] = useState<Record<string, IssuedCode>>({});
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});
  const [newEmail, setNewEmail] = useState("");
  const [newName, setNewName] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [creating, setCreating] = useState(false);

  const refresh = useCallback(async () => {
    if (!supabase) return;
    setError("");
    const result = await listAccessRequests(supabase);
    if (result.error) {
      const missingTable = /access_requests|schema cache|could not find the table|does not exist/i.test(result.error);
      setSetupNeeded(missingTable);
      setError(
        missingTable
          ? "La base Supabase n’est pas encore configurée pour les accès. Ouvrez Supabase → SQL Editor et exécutez le fichier aubaine-job/supabase/migrations/20261231000000_access_requests.sql (ou 20270101000000_auto_access_codes.sql si la première migration a déjà été passée)."
          : `Impossible de charger les demandes : ${result.error}`,
      );
      setRows([]);
    } else {
      setSetupNeeded(false);
      setRows(result.rows);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const counts = useMemo(() => ({
    all: rows.length,
    pending: rows.filter((row) => row.status === "pending").length,
    approved: rows.filter((row) => row.status === "approved").length,
    refused: rows.filter((row) => row.status === "refused").length,
  }), [rows]);

  const visible = useMemo(() => {
    const order: Record<AccessRequestRow["status"], number> = { pending: 0, approved: 1, refused: 2 };
    return rows
      .filter((row) => filter === "all" || row.status === filter)
      .sort((a, b) => order[a.status] - order[b.status]);
  }, [rows, filter]);

  const readyCount = useMemo(
    () =>
      rows.filter(
        (row) =>
          row.status === "pending" &&
          Boolean(row.vault_code) &&
          isFutureDate(row.vault_expires_at ?? row.access_code_expires_at),
      ).length,
    [rows],
  );

  const decide = async (row: AccessRequestRow, decision: "approved" | "refused") => {
    if (!supabase) return;
    setBusyId(row.id);
    setError("");
    setNotice("");
    const result = await decideAccessRequest(supabase, row.id, decision, ownerEmail);
    setBusyId("");
    if (!result.ok) {
      setError(result.error ?? "La décision n’a pas pu être enregistrée.");
      return;
    }
    setIssued((current) => {
      const next = { ...current };
      delete next[row.id];
      return next;
    });
    setNotice(
      decision === "approved"
        ? `Accès approuvé pour ${row.email}.`
        : `Accès révoqué ou refusé pour ${row.email}.`,
    );
    await refresh();
  };

  const issueCode = async (row: AccessRequestRow) => {
    if (!supabase) return;
    setBusyId(row.id);
    setError("");
    setNotice("");
    const result = await generateAccessCodeForRequest(supabase, { id: row.id });
    setBusyId("");
    if (!result.ok || !result.code || !result.expiresAt) {
      setError(result.error ?? "Le code d’accès n’a pas pu être généré.");
      return;
    }
    const message = buildAccessCodeDeliveryMessage({
      code: result.code,
      expiresAt: result.expiresAt,
      email: row.email,
    });
    setIssued((current) => ({
      ...current,
      [row.id]: { code: result.code as string, expiresAt: result.expiresAt as string, message },
    }));
    setHiddenIds((current) => {
      if (!current[row.id]) return current;
      const next = { ...current };
      delete next[row.id];
      return next;
    });
    setNotice(
      `Code généré automatiquement pour ${row.email}. Transmettez-le par WhatsApp ou par e-mail : il est valable 7 jours et à usage unique.`,
    );
    await refresh();
  };

  const createUserCode = async (event: FormEvent) => {
    event.preventDefault();
    if (!supabase) return;
    setCreating(true);
    setError("");
    setNotice("");
    const email = normalizeEmail(newEmail);
    const result = await generateAccessCodeForUser(supabase, {
      email,
      fullName: newName,
      phone: newPhone,
    });
    setCreating(false);
    if (!result.ok || !result.code || !result.expiresAt || !result.requestId) {
      setError(result.error ?? "Le code d’accès n’a pas pu être généré automatiquement.");
      return;
    }
    const message = buildAccessCodeDeliveryMessage({
      code: result.code,
      expiresAt: result.expiresAt,
      email: result.email ?? email,
    });
    setIssued((current) => ({
      ...current,
      [result.requestId as string]: {
        code: result.code as string,
        expiresAt: result.expiresAt as string,
        message,
      },
    }));
    setHiddenIds((current) => {
      if (!current[result.requestId as string]) return current;
      const next = { ...current };
      delete next[result.requestId as string];
      return next;
    });
    setFilter("all");
    setNewEmail("");
    setNewName("");
    setNewPhone("");
    setNotice(
      `Code généré automatiquement pour ${result.email ?? email}. Transmettez-le par WhatsApp ou par e-mail : il est valable 7 jours et à usage unique.`,
    );
    await refresh();
  };

  const copyMessage = async (message: string) => {
    setError("");
    try {
      await navigator.clipboard.writeText(message);
      setNotice("Message avec le code copié : vous pouvez le coller dans WhatsApp ou dans un e-mail.");
    } catch {
      setError("Copie impossible sur ce navigateur. Sélectionnez le message et copiez-le manuellement.");
    }
  };

  return (
    <>
      <PageHeading
        title="Accès & autorisations"
        description="Espace administrateur réservé au propriétaire : générez automatiquement un code pour chaque utilisateur, transmettez-le, puis gardez le contrôle total de ses accès (approuver, refuser, révoquer)."
      />
      <div className="alert alert-info">
        <ShieldCheck size={17} />
        <span>
          Les décisions et les codes sont enregistrés côté Supabase et protégés par RLS : seul le
          propriétaire peut lire les codes, en générer ou approuver. Un code est valable 7 jours et à
          usage unique ; il est vérifié via son empreinte SHA-256 et conservé dans un coffre lisible
          uniquement par le propriétaire. Un compte non approuvé ne peut lire aucune donnée, même hors
          de l’interface.
        </span>
      </div>
      {setupNeeded && (
        <div className="access-setup" role="alert">
          <strong><ShieldCheck size={17} /> Dernière étape : activer les accès dans Supabase</strong>
          <p>
            Le code de l’application est déployé, mais la base de données n’a pas encore la table des
            demandes ni le coffre des codes. Sans cette étape, aucun code ne peut être généré pour vous.
          </p>
          <ol>
            <li>Ouvrez le projet Supabase <strong>rqfmlnxkrnbldcktoeph</strong> → <strong>SQL Editor</strong> → <strong>New query</strong>.</li>
            <li>Copiez tout le contenu du fichier <code>aubaine-job/supabase/migrations/20261231000000_access_requests.sql</code> et cliquez sur <strong>Run</strong>.</li>
            <li>Si la première migration du 31/12/2026 a déjà été exécutée, utilisez plutôt <code>aubaine-job/supabase/migrations/20270101000000_auto_access_codes.sql</code>.</li>
            <li>Revenez ici et cliquez sur <strong>Actualiser</strong> : chaque demande affichera alors son code à transmettre sur WhatsApp ou par e-mail.</li>
          </ol>
        </div>
      )}
      {!setupNeeded && (
      <form className="access-new-user" onSubmit={(event) => void createUserCode(event)}>
        <div className="access-new-user-head">
          <strong><KeyRound size={16} /> Générer un code automatique pour un utilisateur</strong>
          <p>
            Pour une personne qui vous a contacté par WhatsApp ou par e-mail : saisissez son adresse
            e-mail (celle de son compte AUBAINE JOB). Le système crée sa demande si nécessaire et
            génère immédiatement un code à usage unique, valable 7 jours. Vous restez le seul à
            pouvoir générer, approuver, refuser ou révoquer.
          </p>
        </div>
        <div className="access-new-user-fields">
          <label className="field">
            <span>E-mail de l’utilisateur *</span>
            <input
              type="email"
              required
              value={newEmail}
              onChange={(event) => setNewEmail(event.target.value)}
              placeholder="utilisateur@example.com"
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span>Nom complet (optionnel)</span>
            <input
              value={newName}
              onChange={(event) => setNewName(event.target.value)}
              placeholder="Nom et prénom"
              autoComplete="off"
            />
          </label>
          <label className="field">
            <span>Téléphone / WhatsApp (optionnel)</span>
            <input
              type="tel"
              value={newPhone}
              onChange={(event) => setNewPhone(event.target.value)}
              placeholder="+243 8XX XXX XXX"
              autoComplete="off"
            />
          </label>
        </div>
        <button type="submit" className="button button-primary" disabled={creating}>
          <KeyRound size={15} /> {creating ? "Génération automatique…" : "Créer l’accès et générer le code"}
        </button>
      </form>
      )}
      <div className="access-toolbar">
        <div className="access-filters" role="tablist" aria-label="Filtrer les demandes">
          {(["all", "pending", "approved", "refused"] as const).map((key) => (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={filter === key}
              className={`button ${filter === key ? "button-primary" : "button-outline"}`}
              onClick={() => setFilter(key)}
            >
              {key === "all" ? "Toutes" : STATUS_LABEL[key]} ({counts[key]})
            </button>
          ))}
        </div>
        <button type="button" className="button button-outline" onClick={() => void refresh()}>
          <RefreshCw size={15} /> Actualiser
        </button>
      </div>
      {readyCount > 0 && (
        <div className="form-success" role="status">
          <KeyRound size={15} /> {readyCount} code{readyCount > 1 ? "s" : ""} d’accès généré
          {readyCount > 1 ? "s" : ""} automatiquement : copiez-le{readyCount > 1 ? "s" : ""} ci-dessous et
          transmettez-le{readyCount > 1 ? "s" : ""} à chaque utilisateur sur WhatsApp ou par e-mail.
        </div>
      )}
      {error && <div className="inline-error" role="alert">{error}</div>}
      {notice && <div className="form-success" role="status">{notice}</div>}
      {loading ? (
        <div className="page-loading" role="status">Chargement des demandes…</div>
      ) : visible.length === 0 ? (
        <div className="empty-state">
          <Clock3 size={26} />
          <h2>Aucune demande</h2>
          <p>
            {rows.length === 0
              ? "Aucune demande d’accès n’a encore été enregistrée. Dès qu’un utilisateur crée son compte et demande son code, sa demande apparaît ici avec son code à transmettre sur WhatsApp ou par e-mail."
              : "Aucune demande ne correspond à ce filtre."}
          </p>
        </div>
      ) : (
        <div className="access-list">
          {visible.map((row) => {
            const vaultExpiry = row.vault_expires_at ?? row.access_code_expires_at;
            const vaultDelivery =
              row.status === "pending" && row.vault_code && isFutureDate(vaultExpiry)
                ? {
                    code: row.vault_code,
                    expiresAt: vaultExpiry as string,
                    message: buildAccessCodeDeliveryMessage({
                      code: row.vault_code,
                      expiresAt: vaultExpiry as string,
                      email: row.email,
                    }),
                  }
                : undefined;
            const delivery = row.status === "approved" || hiddenIds[row.id]
              ? undefined
              : (vaultDelivery ?? issued[row.id]);
            const activeCode = row.status === "pending" && isFutureDate(row.access_code_expires_at);
            const waLink = delivery ? whatsappSendLink(row.phone, delivery.message) : "";
            const mailLink = delivery
              ? mailtoSendLink(row.email, "Votre code d’accès AUBAINE JOB", delivery.message)
              : "";
            return (
              <article className={`access-card access-card-${row.status}`} key={row.id}>
                <div className="access-card-main">
                  <div className="access-card-head">
                    <strong>{row.full_name || row.email}</strong>
                    <span className={`access-badge access-badge-${row.status}`}>{STATUS_LABEL[row.status]}</span>
                    {activeCode && (
                      <span className="access-badge access-badge-code">Code actif</span>
                    )}
                  </div>
                  <div className="access-meta">
                    <span>{row.email}</span>
                    {row.phone && <span>Tél. / WhatsApp : {row.phone}</span>}
                    <span>Demandé le {formatDate(row.created_at)}</span>
                    {row.decided_at && <span>Décidé le {formatDate(row.decided_at)}</span>}
                    {row.status === "pending" && row.access_code_expires_at && (
                      <span>Code valable jusqu’au {formatDate(row.access_code_expires_at)}</span>
                    )}
                  </div>
                  {row.reason && <p className="access-reason">{row.reason}</p>}
                </div>
                <div className="access-actions">
                  {row.status !== "approved" && (
                    <button
                      type="button"
                      className="button button-primary"
                      disabled={busyId === row.id}
                      onClick={() => void issueCode(row)}
                    >
                      <KeyRound size={15} /> {activeCode ? "Régénérer automatiquement" : "Générer automatiquement"}
                    </button>
                  )}
                  {row.status !== "approved" && (
                    <button
                      type="button"
                      className="button button-outline"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row, "approved")}
                    >
                      <Check size={15} /> Approuver sans code
                    </button>
                  )}
                  {row.status !== "refused" && (
                    <button
                      type="button"
                      className="button button-outline"
                      disabled={busyId === row.id}
                      onClick={() => void decide(row, "refused")}
                    >
                      <X size={15} /> {row.status === "approved" ? "Révoquer l’accès" : "Refuser"}
                    </button>
                  )}
                </div>
                {delivery && (
                  <div className="access-delivery" role="group" aria-label={`Code d’accès pour ${row.email}`}>
                    <div className="access-delivery-head">
                      <KeyRound size={16} />
                      <strong>Code d’accès à transmettre à {row.full_name || row.email}</strong>
                      <span className="access-code-value">{formatAccessCode(delivery.code)}</span>
                    </div>
                    <p>
                      Ce code est visible uniquement par vous, le propriétaire. Transmettez-le à
                      l’utilisateur par WhatsApp ou par e-mail ; il devra le saisir dans AUBAINE JOB
                      pour activer son accès. Valable jusqu’au {formatDate(delivery.expiresAt)}.
                    </p>
                    <pre className="access-delivery-message">{delivery.message}</pre>
                    <div className="access-delivery-actions">
                      <a
                        className={`button button-primary ${waLink ? "" : "button-disabled"}`}
                        href={waLink || undefined}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-disabled={waLink ? undefined : true}
                        onClick={(event) => {
                          if (!waLink) event.preventDefault();
                        }}
                      >
                        <MessageCircle size={15} /> Envoyer sur WhatsApp
                      </a>
                      <a className="button button-outline" href={mailLink}>
                        <Mail size={15} /> Envoyer par e-mail
                      </a>
                      <button
                        type="button"
                        className="button button-outline"
                        onClick={() => void copyMessage(delivery.message)}
                      >
                        <Copy size={15} /> Copier le message
                      </button>
                      <button
                        type="button"
                        className="button button-outline"
                        onClick={() => {
                          setHiddenIds((current) => ({ ...current, [row.id]: true }));
                          setIssued((current) => {
                            const next = { ...current };
                            delete next[row.id];
                            return next;
                          });
                        }}
                      >
                        Masquer
                      </button>
                    </div>
                    {!waLink && (
                      <small>
                        Aucun numéro WhatsApp n’a été fourni par cet utilisateur : utilisez l’e-mail ou
                        demandez-lui son numéro.
                      </small>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </>
  );
}
