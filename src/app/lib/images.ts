import { AppConfig } from "./types";
import {
  ChatTool,
  ConnectionConfig,
  configHeaders,
  extractErrorMessage,
} from "./openai";

/**
 * OpenAI-compatible image generation: `POST {baseUrl}/images/generations`.
 * Works with OpenAI, Azure / Foundry, LocalAI, ComfyUI OpenAI bridges, and
 * Ollama's experimental endpoint (v0.32.5 and earlier).
 */

/** The connection for the Images page; a blank base URL reuses the chat connection. */
export function imageConnection(config: AppConfig): ConnectionConfig {
  if (config.imageBaseUrl.trim()) {
    return {
      baseUrl: config.imageBaseUrl,
      apiKey: config.imageApiKey,
      authHeader: config.imageAuthHeader,
    };
  }
  return {
    baseUrl: config.baseUrl,
    apiKey: config.apiKey,
    authHeader: config.authHeader,
  };
}

export interface ImageRequest {
  model: string;
  prompt: string;
  /** Provider-specific, e.g. `1024x1024`; omitted when empty. */
  size?: string;
  /** Provider-specific, e.g. `standard`, `hd`, `low`, `medium`, `high`. */
  quality?: string;
  /** Number of images; omitted when 1, since some providers do not accept `n`. */
  n?: number;
}

export interface GeneratedImage {
  /** Base64 payload or a ready-to-use data URL. */
  dataUrl?: string;
  /** Temporary hosted URL, when the server returns one instead of base64. */
  url?: string;
  revisedPrompt?: string;
}

/** Function name offered to chat models for image generation. */
export const IMAGE_TOOL_NAME = "generate_image";

/**
 * The built-in chat tool, offered only when an image model and connection are
 * configured. `prompt` is the only parameter; size/quality stay on the Images page.
 */
export function buildImageTool(config: AppConfig): ChatTool | null {
  const connection = imageConnection(config);
  if (!connection.baseUrl.trim() || !config.imageModel.trim()) return null;
  return {
    type: "function",
    function: {
      name: IMAGE_TOOL_NAME,
      description:
        "Generate an image from a text prompt with the configured image model. Use this when the user asks for a picture, drawing, illustration, logo, or photo.",
      parameters: {
        type: "object",
        properties: {
          prompt: {
            type: "string",
            description:
              "A detailed description of the image to generate, including subject, style, and composition.",
          },
        },
        required: ["prompt"],
      },
    },
  };
}

export interface ImageResult {
  model: string;
  images: GeneratedImage[];
}

function mimeOf(base64: string): string {
  if (base64.startsWith("iVBORw0KGgo")) return "image/png";
  if (base64.startsWith("/9j/")) return "image/jpeg";
  if (base64.startsWith("UklGR")) return "image/webp";
  if (base64.startsWith("R0lGOD")) return "image/gif";
  return "image/png";
}

function toImages(data: unknown): GeneratedImage[] {
  const payload = (data ?? {}) as Record<string, unknown>;
  let items: unknown[] = [];
  if (Array.isArray(payload.data)) items = payload.data;
  else if (Array.isArray(payload.images)) items = payload.images;
  else if (typeof payload.image === "string") items = [{ b64_json: payload.image }];

  const images: GeneratedImage[] = [];
  for (const item of items) {
    if (typeof item === "string") {
      const mime = mimeOf(item);
      images.push({ dataUrl: `data:${mime};base64,${item}` });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const entry = item as Record<string, unknown>;
    const revisedPrompt =
      typeof entry.revised_prompt === "string" ? entry.revised_prompt : undefined;
    if (typeof entry.b64_json === "string" && entry.b64_json) {
      const mime = mimeOf(entry.b64_json);
      images.push({
        dataUrl: `data:${mime};base64,${entry.b64_json}`,
        revisedPrompt,
      });
    } else if (typeof entry.url === "string" && entry.url) {
      images.push({ url: entry.url, revisedPrompt });
    }
  }
  return images;
}

/**
 * Calls `/api/images`. `b64_json` is requested first so the browser can show and
 * download the image without depending on a provider URL; providers that reject
 * the field (e.g. OpenAI GPT image models) are retried without it.
 */
export async function generateImages(
  connection: ConnectionConfig,
  request: ImageRequest,
  signal?: AbortSignal,
): Promise<ImageResult> {
  const baseBody: Record<string, unknown> = {
    model: request.model.trim(),
    prompt: request.prompt,
  };
  if (request.size?.trim()) baseBody.size = request.size.trim();
  if (request.quality?.trim()) baseBody.quality = request.quality.trim();
  if (request.n && request.n > 1) baseBody.n = Math.floor(request.n);

  const post = (withFormat: boolean) =>
    fetch("/api/images", {
      method: "POST",
      headers: configHeaders(connection),
      body: JSON.stringify({
        ...baseBody,
        ...(withFormat ? { response_format: "b64_json" } : {}),
      }),
      signal,
    });

  let response = await post(true);
  if (!response.ok) {
    const message = await extractErrorMessage(response);
    if ((response.status === 400 || response.status === 422) && /response_format/i.test(message)) {
      response = await post(false);
    } else {
      throw new Error(message);
    }
  }
  if (!response.ok) throw new Error(await extractErrorMessage(response));

  const data = await response.json();
  const images = toImages(data);
  if (images.length === 0) throw new Error("The server did not return an image.");

  return {
    model: typeof data?.model === "string" ? data.model : request.model,
    images,
  };
}
