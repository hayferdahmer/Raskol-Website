const JSON_HEADERS = {
  "content-type": "application/json; charset=utf-8",
  "cache-control": "no-store",
  "x-content-type-options": "nosniff",
  "referrer-policy": "no-referrer",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
};

function json(data, status, origin) {
  const headers = new Headers(JSON_HEADERS);
  if (origin) {
    headers.set("access-control-allow-origin", origin);
    headers.set("access-control-allow-credentials", "true");
    headers.set("vary", "Origin");
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function isAllowedOrigin(request, env) {
  const origin = request.headers.get("Origin");
  return Boolean(origin && env.SITE_ORIGIN && origin === env.SITE_ORIGIN);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin");

    if (origin && !isAllowedOrigin(request, env)) {
      return json({ error: "origin_not_allowed" }, 403);
    }

    if (request.method === "OPTIONS") {
      if (!isAllowedOrigin(request, env)) {
        return json({ error: "origin_not_allowed" }, 403);
      }
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": env.SITE_ORIGIN,
          "access-control-allow-credentials": "true",
          "access-control-allow-methods": "GET, POST, PUT, DELETE, OPTIONS",
          "access-control-allow-headers": "content-type, x-csrf-token",
          "access-control-max-age": "600",
          "vary": "Origin",
        },
      });
    }

    if (url.pathname === "/api/admin/v1/health" && request.method === "GET") {
      if (!env.DB) {
        return json({ status: "not_ready", database: "unbound" }, 503, origin);
      }

      try {
        await env.DB.prepare("SELECT 1 AS ok").first();
        return json({ status: "ready", database: "available" }, 200, origin);
      } catch {
        return json({ status: "not_ready", database: "unavailable" }, 503, origin);
      }
    }

    return json({ error: "not_found" }, 404, origin);
  },
};
