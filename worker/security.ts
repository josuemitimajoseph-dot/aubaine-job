/**
 * En-têtes de sécurité appliqués à toutes les réponses du Worker (API et fichiers statiques).
 * La CSP autorise uniquement Supabase, Google Identity/Drive (sauvegardes) et le service lui-même.
 */

const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self' https://accounts.google.com https://apis.google.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  "connect-src 'self' https://rqfmlnxkrnbldcktoeph.supabase.co wss://rqfmlnxkrnbldcktoeph.supabase.co https://www.googleapis.com https://accounts.google.com",
  "frame-src https://accounts.google.com",
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "manifest-src 'self'",
  "worker-src 'self' blob:",
].join("; ");

export const SECURITY_HEADERS: Record<string, string> = {
  "content-security-policy": CONTENT_SECURITY_POLICY,
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "strict-origin-when-cross-origin",
  "permissions-policy": "camera=(), microphone=(), geolocation=(), payment=(), usb=()",
  "cross-origin-opener-policy": "same-origin-allow-popups",
  "strict-transport-security": "max-age=31536000; includeSubDomains",
};

function isHtmlResponse(response: Response): boolean {
  const type = response.headers.get("content-type") ?? "";
  return type.toLowerCase().includes("text/html");
}

/** Copie la réponse en ajoutant les en-têtes de sécurité, sans modifier le corps ni le statut. */
export function withSecurityHeaders(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
    // La CSP ne concerne que les documents HTML : inutile sur les API et les assets.
    if (name === "content-security-policy" && !isHtmlResponse(response)) continue;
    if (!headers.has(name)) headers.set(name, value);
  }
  // Les réponses sans corps (204, 304) ne doivent pas être reconstruites avec un body nul explicite.
  if (response.status === 204 || response.status === 304) {
    return new Response(null, { status: response.status, statusText: response.statusText, headers });
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
