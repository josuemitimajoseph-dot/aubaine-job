import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Capture l'URL avant que le client Supabase ne consomme le hash d'authentification
// (confirmation, réinitialisation de mot de passe, erreurs de lien).
export const initialAuthHash = typeof window !== "undefined" ? window.location.hash : "";

const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

export const supabase: SupabaseClient | null =
  url && publishableKey ? createClient(url, publishableKey) : null;
