import { NextRequest } from "next/server";
import { proxyPost } from "@/app/lib/upstream";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * OpenAI-compatible image generation: `POST {baseUrl}/images/generations`.
 * Retried on 429 / 529, like the other upstream routes.
 */
export async function POST(request: NextRequest) {
  return proxyPost(request, "/images/generations", { retryStatuses: [429, 529] });
}
