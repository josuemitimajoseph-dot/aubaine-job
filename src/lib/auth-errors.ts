/** Traduit les messages d'erreur Supabase Auth les plus fréquents en français. */
export function translateAuthError(message: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes("email not confirmed")) {
    return "Votre adresse e-mail n’est pas encore confirmée. Ouvrez le lien reçu par e-mail, ou demandez un nouvel envoi ci-dessous.";
  }
  if (normalized.includes("email already confirmed")) {
    return "Cette adresse est déjà confirmée. Vous pouvez vous connecter.";
  }
  if (normalized.includes("invalid login credentials")) {
    return "Adresse e-mail ou mot de passe incorrect.";
  }
  if (normalized.includes("user already registered")) {
    return "Un compte existe déjà avec cette adresse. Connectez-vous ou utilisez « Mot de passe oublié ? ».";
  }
  if (normalized.includes("password should be at least")) {
    return "Le mot de passe doit contenir au moins 8 caractères.";
  }
  if (normalized.includes("rate limit") || normalized.includes("too many requests")) {
    return "Trop de tentatives. Patientez un instant avant de réessayer.";
  }
  if (normalized.includes("for security purposes") || normalized.includes("only request this after")) {
    return "Patientez quelques secondes avant de demander un nouvel envoi.";
  }
  if (normalized.includes("invalid email") || (normalized.includes("email address") && normalized.includes("invalid"))) {
    return "Cette adresse e-mail n’est pas acceptée. Vérifiez-la puis réessayez.";
  }
  if (normalized.includes("invalid or has expired") || normalized.includes("link is invalid")) {
    return "Ce lien est invalide ou a expiré. Demandez un nouveau lien de réinitialisation.";
  }
  if (normalized.includes("password should be different")) {
    return "Le nouveau mot de passe doit être différent de l’ancien.";
  }
  return message;
}
