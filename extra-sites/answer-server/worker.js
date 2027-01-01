const ALLOWED_ORIGINS = new Set([
  "https://reefspark111.github.io"
]);

const SITE_SECRET_NAMES = {
  "site-1": "ANSWER_SITE_1",
  "site-2": "ANSWER_SITE_2",
  "site-3": "ANSWER_SITE_3"
};

function jsonResponse(data, status, origin) {
  const headers = {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return new Response(JSON.stringify(data), { status, headers });
}

function normalizeAnswer(value) {
  return String(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\s　]+/g, "");
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin") || "";

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return jsonResponse({ error: "origin_not_allowed" }, 403, "");
    }

    if (request.method === "OPTIONS") {
      const headers = {
        "Access-Control-Allow-Methods": "POST, OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type",
        "Access-Control-Max-Age": "86400",
        "Vary": "Origin"
      };
      if (origin && ALLOWED_ORIGINS.has(origin)) {
        headers["Access-Control-Allow-Origin"] = origin;
      }
      return new Response(null, { status: 204, headers });
    }

    const url = new URL(request.url);
    if (url.pathname !== "/check") {
      return jsonResponse({ error: "not_found" }, 404, origin);
    }

    if (request.method !== "POST") {
      return jsonResponse({ error: "method_not_allowed" }, 405, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return jsonResponse({ error: "invalid_json" }, 400, origin);
    }

    const siteId = String(body?.siteId || "");
    const answer = typeof body?.answer === "string" ? body.answer : "";
    const secretName = SITE_SECRET_NAMES[siteId];

    if (!secretName || !answer || answer.length > 200) {
      return jsonResponse({ error: "invalid_request" }, 400, origin);
    }

    const correctAnswer = env[secretName];
    if (typeof correctAnswer !== "string" || !correctAnswer) {
      return jsonResponse({ error: "answer_not_configured" }, 503, origin);
    }

    // Secret values may contain multiple accepted answers separated by "|".
    const acceptedAnswers = correctAnswer
      .split("|")
      .map(normalizeAnswer)
      .filter(Boolean);
    const correct = acceptedAnswers.includes(normalizeAnswer(answer));
    return jsonResponse({ correct }, 200, origin);
  }
};
