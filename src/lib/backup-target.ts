export type BackupDestination = "cloud" | "drive" | "supabase" | "download";
export type BackupTarget = Exclude<BackupDestination, "cloud">;

/** La sauvegarde cloud reste toujours disponible : Drive si configuré, Sinon Supabase, puis téléchargement local. */
export function resolveBackupTarget(
  destination: BackupDestination,
  options: { driveReady: boolean; clientId: string; supabaseAvailable: boolean; userId?: string },
): BackupTarget {
  if (destination !== "cloud") return destination;
  if (options.driveReady && options.clientId) return "drive";
  if (options.supabaseAvailable && options.userId) return "supabase";
  return "download";
}
