interface Env {
  DB: D1Database;
  SESSION_SECRET?: string;
}

interface SessionUser {
  id: string;
  username: string;
  avatar: string | null;
  exp: number;
}

async function verifySession(cookieHeader: string | null, secret: string): Promise<SessionUser | null> {
  if (!cookieHeader) return null;
  const match = cookieHeader.match(/(?:^|;\s*)cc_session=([^;]+)/);
  if (!match) return null;

  const parts = match[1].split(".");
  if (parts.length !== 2) return null;
  const [payloadB64, sig] = parts;

  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"]
  );

  const sigBin = Uint8Array.from(atob(sig.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
  const valid = await crypto.subtle.verify("HMAC", key, sigBin, enc.encode(payloadB64));
  if (!valid) return null;

  try {
    const jsonStr = decodeURIComponent(escape(atob(payloadB64.replace(/-/g, "+").replace(/_/g, "/"))));
    const data = JSON.parse(jsonStr) as SessionUser;
    if (!data.id || !data.exp || Date.now() > data.exp) return null;
    return data;
  } catch {
    return null;
  }
}

export const onRequestGet: PagesFunction<Env> = async ({ env, request }) => {
  const secret = env.SESSION_SECRET || "dev-secret-change-me";
  const sessionUser = await verifySession(request.headers.get("Cookie"), secret);

  // Récupère les coasters du set origins (avec fallback si la table n'a pas encore de données)
  let coasters: Array<{ id: string; name: string; rarity: string; image: string | null; set_id?: string }> = [];
  try {
    const res = await env.DB.prepare(
      "SELECT id, name, rarity, image, set_id FROM coasters WHERE set_id = 'origins' OR set_id IS NULL ORDER BY id ASC"
    ).all();
    coasters = (res.results || []) as typeof coasters;
  } catch {
    // Si la requête échoue (ex: colonne set_id absente sur une table de test), on tente un SELECT simple
    try {
      const res = await env.DB.prepare("SELECT id, name, rarity, image FROM coasters ORDER BY id ASC").all();
      coasters = (res.results || []) as typeof coasters;
    } catch {
      coasters = [];
    }
  }

  let inventory: Record<string, number> = {};
  let streak = 0;

  if (sessionUser) {
    try {
      const invRes = await env.DB.prepare(
        "SELECT coaster_id, quantity FROM inventory WHERE user_id = ?"
      )
        .bind(sessionUser.id)
        .all();

      for (const row of (invRes.results || []) as Array<{ coaster_id: string; quantity: number }>) {
        inventory[row.coaster_id] = row.quantity;
      }
    } catch {
      inventory = {};
    }

    try {
      const userRes = await env.DB.prepare(
        "SELECT streak FROM users WHERE user_id = ?"
      )
        .bind(sessionUser.id)
        .first<{ streak?: number }>();
      streak = userRes?.streak ?? 0;
    } catch {
      streak = 0;
    }
  }

  return Response.json({
    user: sessionUser
      ? { id: sessionUser.id, username: sessionUser.username, avatar: sessionUser.avatar }
      : null,
    coasters,
    inventory,
    streak,
  });
};
