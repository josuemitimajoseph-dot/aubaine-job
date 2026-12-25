import { describe, expect, it } from "vitest";
import { SECURITY_HEADERS, withSecurityHeaders } from "./security";

describe("withSecurityHeaders", () => {
  it("ajoute les en-têtes de sécurité et la CSP à une page HTML", () => {
    const source = new Response("<!doctype html><html></html>", {
      status: 200,
      headers: { "content-type": "text/html; charset=utf-8" },
    });
    const secured = withSecurityHeaders(source);
    expect(secured.status).toBe(200);
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      expect(secured.headers.get(name)).toBe(value);
    }
    expect(secured.headers.get("content-security-policy")).toContain("default-src 'self'");
    expect(secured.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(secured.headers.get("content-security-policy")).toContain("https://accounts.google.com");
    expect(secured.headers.get("content-security-policy")).toContain("https://rqfmlnxkrnbldcktoeph.supabase.co");
    expect(secured.headers.get("content-type")).toBe("text/html; charset=utf-8");
  });

  it("conserve le corps et le statut des réponses JSON sans y imposer de CSP", () => {
    const source = new Response(JSON.stringify({ ok: true }), {
      status: 201,
      headers: { "content-type": "application/json; charset=utf-8" },
    });
    const secured = withSecurityHeaders(source);
    expect(secured.status).toBe(201);
    expect(secured.headers.get("x-content-type-options")).toBe("nosniff");
    expect(secured.headers.get("x-frame-options")).toBe("DENY");
    expect(secured.headers.get("content-security-policy")).toBeNull();
  });

  it("ne reconstruit pas de corps pour une réponse 204", async () => {
    const source = new Response(null, { status: 204, headers: { "access-control-allow-origin": "*" } });
    const secured = withSecurityHeaders(source);
    expect(secured.status).toBe(204);
    expect(secured.body).toBeNull();
    expect(secured.headers.get("access-control-allow-origin")).toBe("*");
    expect(secured.headers.get("referrer-policy")).toBe("strict-origin-when-cross-origin");
  });

  it("n’écrase pas un en-tête déjà défini par la réponse", () => {
    const source = new Response("ok", {
      headers: { "content-type": "text/plain", "referrer-policy": "no-referrer" },
    });
    const secured = withSecurityHeaders(source);
    expect(secured.headers.get("referrer-policy")).toBe("no-referrer");
    expect(secured.headers.get("permissions-policy")).toBe(SECURITY_HEADERS["permissions-policy"]);
  });
});
