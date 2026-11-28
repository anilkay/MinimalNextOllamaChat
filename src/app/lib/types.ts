/** The app's pages: chat without and with streaming, embeddings, images, and decisions. */
export type Page = "chat" | "chatstream" | "embeddings" | "images" | "decide";

export type Role = "system" | "user" | "assistant";

export type ReasoningEffort = "off" | "low" | "medium" | "high";

/**
 * How the API key is sent upstream: `Authorization: Bearer` (OpenAI and most providers)
 * or `api-key` (Azure OpenAI / Azure AI Foundry). `auto` picks `api-key` for Azure hosts.
 */
export type AuthHeader = "auto" | "bearer" | "api-key";

/** Which OpenAI-compatible endpoint the chat uses: `/chat/completions` or `/responses`. */
export type ApiStyle = "chat" | "responses";

/** Which decision API the Decide page uses: TypeSafe System One or OpenRouter Decisions. */
export type DecisionProvider = "typesafe" | "openrouter";

export type ToolCallStatus = "pending" | "running" | "done" | "error" | "denied";

/** An image generated from the chat input or by the `generate_image` tool (display-only). */
export interface GeneratedChatImage {
  /** Data URL or hosted URL. */
  src: string;
  prompt?: string;
  model?: string;
}

/** A tool call the model made, with its outcome. Stored on the assistant message that made it. */
export interface ToolCall {
  /** Upstream tool call id, echoed back as `tool_call_id`. */
  id: string;
  /** Function name the model used (`<server>__<tool>` or `generate_image`). */
  name: string;
  /** JSON-encoded arguments as produced by the model. */
  arguments: string;
  serverId?: string;
  serverName?: string;
  toolName?: string;
  status: ToolCallStatus;
  /** Text sent back to the model as the tool message. */
  result?: string;
  /** Images produced by a built-in image-generation tool. */
  images?: GeneratedChatImage[];
}

export interface ChatMessage {
  id: string;
  role: Role;
  content: string;
  /** Accumulated reasoning/thinking text (display-only, never sent back to the API). */
  reasoning?: string;
  /** Full data URLs for attached images (e.g. data:image/png;base64,...) */
  images?: string[];
  /** Images generated in this assistant turn (display-only, never sent back to the API). */
  generatedImages?: GeneratedChatImage[];
  /** Tool calls requested by the model in this assistant turn. */
  toolCalls?: ToolCall[];
  /** Set when an error interrupted generation for this message */
  error?: string;
}

/** An HTTP MCP server the user added (Streamable HTTP, with SSE fallback). */
export interface McpServerConfig {
  id: string;
  name: string;
  url: string;
  /** Extra request headers, one `Name: value` per line (e.g. `Authorization: Bearer …`). */
  headers: string;
  enabled: boolean;
  /** Run this server's tools without asking first. */
  autoApprove: boolean;
}

export interface McpTool {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface AppConfig {
  baseUrl: string;
  apiKey: string;
  authHeader: AuthHeader;
  apiStyle: ApiStyle;
  model: string;
  temperature: number;
  seed: number;
  useSeed: boolean;
  systemPrompt: string;
  useSystemPrompt: boolean;
  reasoningEffort: ReasoningEffort;
  mcpServers: McpServerConfig[];
  /** Model used on the Embeddings page. */
  embeddingModel: string;
  /** Requested vector size; 0 leaves it to the model. */
  embeddingDimensions: number;
  /** Images page connection; when the base URL is blank the chat connection is used. */
  imageBaseUrl: string;
  imageApiKey: string;
  imageAuthHeader: AuthHeader;
  /** Model used on the Images page. */
  imageModel: string;
  /** Let the chat model call `generate_image` without asking first. */
  imageAutoApprove: boolean;
  /** Which decision API the Decide page uses. */
  decisionProvider: DecisionProvider;
  /** TypeSafe System One connection, used when `decisionProvider` is `typesafe`. */
  decisionBaseUrl: string;
  decisionApiKey: string;
  decisionModel: string;
  /** OpenRouter Decisions connection, used when `decisionProvider` is `openrouter`. */
  openRouterApiKey: string;
  openRouterModel: string;
  /** Sends `TypeSafe-Danger-Zone-Long-Context: true` (262k instead of 64k tokens). */
  decisionLongContext: boolean;
}
