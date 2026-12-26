export type AccountRole = "candidate" | "company" | "community";

export const ACCOUNT_ROLE_OPTIONS: Array<{ value: AccountRole; label: string; description: string }> = [
  { value: "candidate", label: "Candidat · Je cherche un emploi", description: "Profil, CV, recherche approfondie et suivi des candidatures." },
  { value: "company", label: "Entreprise · Je recrute", description: "Publiez vos offres et touchez les candidats réellement concernés." },
  { value: "community", label: "Communauté, ONG, école ou coopérative", description: "Partagez vos opportunités avec toute la communauté, gratuitement." },
];

export function normalizeAccountRole(value: unknown): AccountRole {
  return value === "company" || value === "community" ? value : "candidate";
}

/** Lit le rôle choisi à l’inscription depuis les métadonnées du compte. */
export function roleFromUser(user: { user_metadata?: Record<string, unknown> } | null | undefined): AccountRole {
  return normalizeAccountRole(user?.user_metadata?.role);
}

export function isOrganizationRole(role: AccountRole): boolean {
  return role === "company" || role === "community";
}

export function accountRoleLabel(role: AccountRole): string {
  return ACCOUNT_ROLE_OPTIONS.find((entry) => entry.value === role)?.label.split(" · ")[0] ?? "Candidat";
}
