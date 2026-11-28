import { AppConfig, DecisionProvider } from "./types";
import { ConnectionConfig, configHeaders, extractErrorMessage } from "./openai";

/**
 * Decision APIs: TypeSafe System One (Jev) at `POST {baseUrl}/systemone`, and
 * OpenRouter's Decisions API at `POST https://openrouter.ai/api/alpha/decisions`,
 * which serves Jev and other decision models with the same request body.
 * https://docs.typesafe.ai/api · https://openrouter.ai/models?output_modalities=decisions
 */

/** Base used for OpenRouter's model list; `/alpha/decisions` lives one level up. */
export const OPENROUTER_DECISIONS_BASE_URL = "https://openrouter.ai/api/v1";
export const OPENROUTER_DECISIONS_ENDPOINT = "https://openrouter.ai/api/alpha/decisions";
export const OPENROUTER_DECISIONS_MODELS_QUERY = "output_modalities=decisions";

/** The connection for the provider selected in the sidebar. */
export function decisionConnection(config: AppConfig): ConnectionConfig {
  if (config.decisionProvider === "openrouter") {
    return {
      baseUrl: OPENROUTER_DECISIONS_BASE_URL,
      apiKey: config.openRouterApiKey,
      authHeader: "bearer",
    };
  }
  return {
    baseUrl: config.decisionBaseUrl,
    apiKey: config.decisionApiKey,
    authHeader: "bearer",
  };
}

/** The model selected for the active provider. */
export function activeDecisionModel(config: AppConfig): string {
  return config.decisionProvider === "openrouter" ? config.openRouterModel : config.decisionModel;
}

export type QuestionType = "choice" | "noul" | "score" | "box";

/** An image attached to the state. Kept in memory; not saved with the workspace. */
export interface DecisionImage {
  /** Stable React key. */
  uid: string;
  name: string;
  /** `data:image/png;base64,…` or `data:image/jpeg;base64,…`. */
  dataUrl: string;
  format: "png" | "jpg";
  width: number;
  height: number;
  /** Original file size in bytes. */
  size: number;
}

export interface ChoiceOption {
  name: string;
  /** Optional; when empty the option name alone is used. */
  description: string;
}

/** A question as edited in the UI. Only the fields for its `type` are sent. */
export interface DecisionQuestion {
  /** Stable React key; not sent. */
  uid: string;
  /** Answer key in the request and response; not shown to the model. */
  name: string;
  type: QuestionType;
  instructions: string;
  options: ChoiceOption[];
  /** Score levels, lowest first. */
  levels: string[];
  trueMeans: string;
  falseMeans: string;
}

export interface DecisionWorkspace {
  /** Plain text, or JSON (an object or array) that is sent as structured state. */
  state: string;
  questions: DecisionQuestion[];
}

export type Answer =
  | { type: "noul"; noul: number }
  | {
      type: "choice";
      choice: string;
      confidence: number;
      probabilities: Record<string, number>;
    }
  | {
      type: "score";
      score: number;
      confidence: number;
      legend: Record<string, unknown>;
      probabilities: Record<string, number>;
    }
  | {
      type: "box";
      box: { top: number; bottom: number; left: number; right: number };
      confidence: number;
    };

export interface SystemOneResponse {
  model: string;
  /** Keyed by question name. Check each one with `isAnswer` before drawing it. */
  answers: Record<string, unknown>;
  usage?: { input_tokens?: number; output_tokens?: number; cost?: number };
}

/** Whether an answer from the API has the fields its type is drawn from. */
export function isAnswer(value: unknown): value is Answer {
  if (!value || typeof value !== "object") return false;
  const a = value as Record<string, unknown>;
  if (a.type === "noul") return typeof a.noul === "number";
  const distribution =
    typeof a.confidence === "number" && !!a.probabilities && typeof a.probabilities === "object";
  if (a.type === "choice") return typeof a.choice === "string" && distribution;
  if (a.type === "score") return typeof a.score === "number" && distribution;
  if (a.type === "box") {
    const box = a.box as Record<string, unknown> | undefined;
    return (
      !!box &&
      ["top", "bottom", "left", "right"].every((edge) => typeof box[edge] === "number") &&
      typeof a.confidence === "number"
    );
  }
  return false;
}

export const MAX_CHOICE_OPTIONS = 255;
export const MAX_SCORE_LEVELS = 10;

/** Parses the state as JSON when it looks like an object or array, else keeps the text. */
export function parseState(raw: string): { value: unknown; isJson: boolean; error?: string } {
  const trimmed = raw.trim();
  if (!/^[[{]/.test(trimmed)) return { value: raw, isJson: false };
  try {
    return { value: JSON.parse(trimmed), isJson: true };
  } catch (err) {
    return {
      value: raw,
      isJson: false,
      error: `Looks like JSON but does not parse (${err instanceof Error ? err.message : err}). It will be sent as text.`,
    };
  }
}

/** Base64 without the `data:image/…;base64,` prefix. */
function imageBase64(dataUrl: string): string {
  const comma = dataUrl.indexOf(",");
  return comma >= 0 ? dataUrl.slice(comma + 1) : dataUrl;
}

/**
 * TypeSafe reads images through a top-level `assets` map whose keys are written
 * where the image belongs. Add those references to the state so every asset is used.
 */
function attachImageReferences(state: unknown, refs: Record<string, string>): unknown {
  const lines = Object.entries(refs)
    .map(([name, ref]) => `${name}: ${ref}`)
    .join("\n");
  if (typeof state === "string") {
    return `${state}\n\nAttached images:\n${lines}`;
  }
  if (Array.isArray(state)) {
    return [...state, { _images: refs }];
  }
  if (state && typeof state === "object") {
    return { ...state, _images: refs };
  }
  return state;
}

/** Builds the request body, or returns what is missing. */
export function buildSystemOneRequest(
  workspace: DecisionWorkspace,
  model: string,
  options: { provider?: DecisionProvider; images?: DecisionImage[] } = {},
): { body?: Record<string, unknown>; errors: string[] } {
  const errors: string[] = [];
  const provider = options.provider ?? "typesafe";
  const images = options.images ?? [];
  if (!model.trim()) errors.push("Select a model.");
  if (!workspace.state.trim()) errors.push("State is empty.");
  if (workspace.questions.length === 0) errors.push("Add at least one question.");

  // A Map, so names such as "constructor" or "__proto__" are ordinary keys.
  const questions = new Map<string, unknown>();
  for (const [i, q] of workspace.questions.entries()) {
    const name = q.name.trim();
    const label = name || `Question ${i + 1}`;
    if (!name) {
      errors.push(`${label}: give it a name.`);
      continue;
    }
    if (questions.has(name)) {
      errors.push(`${label}: the name is used twice.`);
      continue;
    }
    const instructions = q.instructions.trim() ? { instructions: q.instructions.trim() } : {};

    if (q.type === "choice") {
      const options = q.options.filter((o) => o.name.trim());
      const names = options.map((o) => o.name.trim());
      if (options.length === 0) errors.push(`${label}: add at least one option.`);
      if (options.length > MAX_CHOICE_OPTIONS) {
        errors.push(`${label}: at most ${MAX_CHOICE_OPTIONS} options.`);
      }
      if (new Set(names).size !== names.length) errors.push(`${label}: option names repeat.`);
      questions.set(name, {
        type: "choice",
        ...instructions,
        criteria: Object.fromEntries(
          options.map((o) => [o.name.trim(), o.description.trim() || null]),
        ),
      });
    } else if (q.type === "score") {
      const levels = q.levels.map((l) => l.trim());
      if (levels.length < 2) errors.push(`${label}: add at least two levels.`);
      if (levels.length > MAX_SCORE_LEVELS) {
        errors.push(`${label}: at most ${MAX_SCORE_LEVELS} levels.`);
      }
      if (levels.some((l) => !l)) errors.push(`${label}: every level needs a description.`);
      questions.set(name, { type: "score", ...instructions, criteria: levels });
    } else if (q.type === "box") {
      if (!q.instructions.trim()) {
        errors.push(`${label}: describe what to find in the image.`);
      }
      if (images.length === 0) {
        errors.push(`${label}: attach at least one image for a Box question.`);
      }
      questions.set(name, { type: "box", ...instructions });
    } else {
      const criteria: Record<string, string> = {};
      if (q.trueMeans.trim()) criteria.true = q.trueMeans.trim();
      if (q.falseMeans.trim()) criteria.false = q.falseMeans.trim();
      if (!q.instructions.trim() && !criteria.true) {
        errors.push(`${label}: describe the condition to check.`);
      }
      questions.set(name, {
        type: "noul",
        ...instructions,
        ...(Object.keys(criteria).length > 0 ? { criteria } : {}),
      });
    }
  }

  if (errors.length > 0) return { errors };

  let state = parseState(workspace.state).value;
  let assets: Record<string, unknown> | undefined;

  if (images.length > 0) {
    if (provider === "openrouter") {
      // OpenRouter reads inline image parts in the top-level state array.
      const parts = images.map((img) => ({
        type: "image_url",
        image_url: { url: img.dataUrl },
      }));
      state = Array.isArray(state) ? [...state, ...parts] : [state, ...parts];
    } else {
      // TypeSafe reads a top-level assets map; references go into the state.
      const refs: Record<string, string> = {};
      assets = {};
      for (const [i, img] of images.entries()) {
        const ref = `img-${img.uid}`;
        refs[`image_${i + 1}`] = ref;
        assets[ref] = {
          type: "image",
          format: img.format,
          data_base64: imageBase64(img.dataUrl),
        };
      }
      state = attachImageReferences(state, refs);
    }
  }

  return {
    body: {
      model: model.trim(),
      state,
      questions: Object.fromEntries(questions),
      ...(assets ? { assets } : {}),
    },
    errors,
  };
}

export async function runSystemOne(
  config: AppConfig,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<SystemOneResponse> {
  const openRouter = config.decisionProvider === "openrouter";
  const hasImages = !!body.assets && typeof body.assets === "object";
  const response = await fetch("/api/systemone", {
    method: "POST",
    headers: {
      ...configHeaders(decisionConnection(config)),
      // Long context and the image danger zone are TypeSafe-only; OpenRouter handles both.
      ...(openRouter
        ? { "x-decision-provider": "openrouter" }
        : {
            "x-typesafe-long-context": String(config.decisionLongContext),
            ...(hasImages ? { "x-typesafe-images": "true" } : {}),
          }),
    },
    body: JSON.stringify(body),
    signal,
  });
  if (!response.ok) throw new Error(await extractErrorMessage(response));
  const data = (await response.json()) as SystemOneResponse;
  if (!data?.answers || typeof data.answers !== "object") {
    throw new Error("Unexpected response from the System One API.");
  }
  return data;
}
