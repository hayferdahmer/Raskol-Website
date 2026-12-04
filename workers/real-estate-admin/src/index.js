import { benchmarkPbkdf2 } from "./security.js";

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

    if (url.pathname === "/__internal/benchmark/pbkdf2") {
      if (!env.BENCHMARK_TOKEN) return json({ error: "not_found" }, 404, origin);
      if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405, origin);
      const supplied = request.headers.get("Authorization") || "";
      const expected = `Bearer ${env.BENCHMARK_TOKEN}`;
      let mismatch = supplied.length ^ expected.length;
      for (let i = 0; i < Math.max(supplied.length, expected.length); i += 1) {
        mismatch |= (supplied.charCodeAt(i) || 0) ^ (expected.charCodeAt(i) || 0);
      }
      if (mismatch !== 0) return json({ error: "unauthorized" }, 401, origin);
      if (!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")) {
        return json({ error: "unsupported_media_type" }, 415, origin);
      }
      let rawBody;
      try {
        rawBody = await request.text();
      } catch {
        return json({ error: "invalid_json" }, 400, origin);
      }
      if (new TextEncoder().encode(rawBody).length > 128) {
        return json({ error: "payload_too_large" }, 413, origin);
      }
      let body;
      try {
        body = JSON.parse(rawBody);
      } catch {
        return json({ error: "invalid_json" }, 400, origin);
      }
      const iterations = Number(body?.iterations);
      const started = performance.now();
      try {
        const result = await benchmarkPbkdf2(iterations);
        const elapsedMs = Math.round((performance.now() - started) * 100) / 100;
        const response = json({ ...result, elapsed_ms: elapsedMs, note: "Check Cloudflare CPU time metrics; wall time is not CPU time." }, 200, origin);
        response.headers.set("server-timing", `pbkdf2;dur=${elapsedMs}`);
        return response;
      } catch (error) {
        if (error?.message === "unsupported_benchmark_iterations") {
          return json({ error: "unsupported_iterations", allowed: [100000, 300000, 600000] }, 400, origin);
        }
        return json({ error: "benchmark_failed" }, 500, origin);
      }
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
