import { NextRequest } from "next/server";
import { proxyPost } from "@/app/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Decision models: TypeSafe System One at `{baseUrl}/systemone`, or OpenRouter's
 * Decisions API at `https://openrouter.ai/api/alpha/decisions`. Both are retried
 * on 429 / 529.
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("x-decision-provider") === "openrouter") {
    return proxyPost(request, "/alpha/decisions", {
      retryStatuses: [429, 529],
      // The browser sends the /v1 base used for the model list; decisions live one level up.
      baseUrlTransform: (baseUrl) => baseUrl.replace(/\/v1\/?$/, ""),
    });
  }

  const longContext = request.headers.get("x-typesafe-long-context") === "true";
  const images = request.headers.get("x-typesafe-images") === "true";
  return proxyPost(request, "/systemone", {
    retryStatuses: [429, 529],
    headers: {
      ...(longContext ? { "TypeSafe-Danger-Zone-Long-Context": "true" } : {}),
      ...(images ? { "TypeSafe-Danger-Zone-Images": "true" } : {}),
    },
  });
}
