/**
 * KaMPUS contact bridge (Cloudflare Worker)
 * Live submissions remain disabled until the Worker URL is configured in contact.js
 * and GAS CONTACT_PUBLIC_ENABLED is explicitly set to "true".
 *
 * Worker configuration:
 *   GAS_WEB_APP_URL        Text: dedicated KaMPUS contact GAS /exec URL
 *   BRIDGE_SHARED_SECRET   Secret: long random value also stored in GAS as CONTACT_BRIDGE_SECRET
 *
 * Turnstile is verified ONCE by GAS submitContactForm(). Do not also redeem
 * the same token in this Worker.
 */
const ALLOWED_ORIGINS = new Set([
  "https://naokisuzuki-create.github.io",
  "https://www.kansai-purification.com",
  "https://kansai-purification.com",
]);
const MAX_BODY_BYTES = 18000;

function responseJSONBase(data, status, origin) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type",
      "Cache-Control": "no-store",
      "Vary": "Origin",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const url = new URL(request.url);

    const allowed = ALLOWED_ORIGINS.has(origin);
    const corsOrigin = allowed ? origin : "";
    const responseJSON = (data, status) =>
      responseJSONBase(data, status, corsOrigin);

    if (!allowed) {
      return responseJSON({ ok: false, error: "Forbidden" }, 403);
    }
    if (url.pathname !== "/contact") {
      return responseJSON({ ok: false, error: "Not found" }, 404);
    }
    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "Access-Control-Allow-Origin": origin,
          "Access-Control-Allow-Methods": "POST, OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type",
          "Access-Control-Max-Age": "600",
          "Vary": "Origin",
        },
      });
    }
    if (request.method !== "POST") {
      return responseJSON({ ok: false, error: "Method not allowed" }, 405);
    }

    if (!env.GAS_WEB_APP_URL || !env.BRIDGE_SHARED_SECRET) {
      return responseJSON({ ok: false, error: "受付準備中です。" }, 503);
    }
    if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(env.GAS_WEB_APP_URL)) {
      return responseJSON({ ok: false, error: "受付設定を確認してください。" }, 503);
    }
    const contentLength = Number(request.headers.get("Content-Length"));
    if (contentLength > MAX_BODY_BYTES) {
      return responseJSON({ ok: false, error: "入力内容が長すぎます。" }, 413);
    }

    let payload;
    try {
      const raw = await request.text();
      if (new TextEncoder().encode(raw).length > MAX_BODY_BYTES) {
        return responseJSON({ ok: false, error: "入力内容が長すぎます。" }, 413);
      }
      payload = JSON.parse(raw);
      if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw Error("bad payload");
      if (typeof payload.turnstileToken !== "string" || !payload.turnstileToken || payload.turnstileToken.length > 2048) {
        return responseJSON({ ok: false, error: "ロボット認証を完了してください。" }, 400);
      }
    } catch (_) {
      return responseJSON({ ok: false, error: "入力情報が不正です。" }, 400);
    }

    try {
      const upstream = await fetch(env.GAS_WEB_APP_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=UTF-8" },
        body: JSON.stringify({
          bridgeSecret: env.BRIDGE_SHARED_SECRET,
          payload,
        }),
        redirect: "follow",
        signal: AbortSignal.timeout(20000),
      });

      // GAS ContentService returns a googleusercontent.com redirect with JSON.
      const contentType = upstream.headers.get("Content-Type") || "";
      if (!upstream.ok || !contentType.includes("application/json")) {
        return responseJSON({ ok: false, error: "受付処理に接続できません。時間をおいて再度お試しください。" }, 502);
      }
      const result = await upstream.json();
      if (result && result.ok === true && typeof result.reference === "string") {
        return responseJSON({ ok: true, reference: result.reference }, 200);
      }
      return responseJSON({
        ok: false,
        error: typeof result?.error === "string" ? result.error : "受付処理に失敗しました。",
      }, 400);
    } catch (_) {
      // The request may have reached GAS before a timeout. Avoid retrying
      // automatically, which could cause duplicate records/notifications.
      return responseJSON({
        ok: false,
        error: "受付結果を確認できませんでした。再送信する前に事務局へお問い合わせください。",
      }, 502);
    }
  },
};
