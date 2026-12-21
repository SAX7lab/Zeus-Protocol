// ZEUS Protocol — Home Screen widget feed (ROADMAP.md 6.4, Scriptable route).
//
// Read-only. The Scriptable widget on the phone calls this with a device
// token (device_tokens in zeus-schema.sql — the same long-lived tokens the
// Apple Health Shortcut uses, minted in the app's Connections card) and
// gets back the precomputed widget_summary row the app writes on every sync.
//
// verify_jwt is off (supabase/config.toml): the widget never holds a
// Supabase session, only the device token, checked by hand below exactly
// as ingest does — hash, then constant-time compare against every
// unrevoked row.
//
// Never logs a token or the summary's contents. Only outcomes.

import { createClient } from "@supabase/supabase-js";

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  const len = Math.max(a.length, b.length);
  let diff = a.length ^ b.length;
  for (let i = 0; i < len; i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  if (req.method !== "GET" && req.method !== "POST") {
    return json({ ok: false, error: "Method not allowed." }, 405);
  }

  const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("Authorization") || "");
  const presented = m?.[1]?.trim();
  if (!presented) return json({ ok: false, error: "Missing device token." }, 401);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
    { auth: { persistSession: false } },
  );

  const hash = await sha256Hex(presented);
  const { data: candidates, error: lookupError } = await admin
    .from("device_tokens")
    .select("id,user_id,token_hash")
    .eq("purpose", "widget")
    .is("revoked_at", null);
  if (lookupError) {
    console.error("widget: device_tokens lookup failed");
    return json({ ok: false, error: "Internal error." }, 500);
  }
  let matched: { id: string; user_id: string } | null = null;
  for (const row of candidates ?? []) {
    if (timingSafeEqualHex(row.token_hash as string, hash)) {
      matched = { id: row.id as string, user_id: row.user_id as string };
    }
  }
  if (!matched) {
    console.log("widget: rejected — unknown or revoked token");
    return json({ ok: false, error: "Invalid or revoked token." }, 401);
  }

  const { data: row, error } = await admin
    .from("widget_summary")
    .select("data,updated_at")
    .eq("user_id", matched.user_id)
    .maybeSingle();
  if (error) {
    console.error("widget: summary lookup failed");
    return json({ ok: false, error: "Internal error." }, 500);
  }

  await admin.from("device_tokens").update({ last_used: new Date().toISOString() }).eq("id", matched.id);

  if (!row) {
    return json({ ok: false, error: "No data yet — open Zeus once while signed in." }, 404);
  }
  console.log("widget: served summary");
  return json({ ok: true, updated_at: row.updated_at, data: row.data });
});
