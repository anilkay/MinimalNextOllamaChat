"use client";

import { KeyRound, Server } from "lucide-react";
import { useApp } from "@/app/store/AppContext";
import { AuthHeader } from "@/app/lib/types";
import { normalizeBaseUrl } from "@/app/lib/config";
import { imageConnection } from "@/app/lib/images";
import { SecretInput } from "./ConnectionSettings";

/** Connection used by the Images page; blank fields mean the chat connection. */
export function ImagesSettings() {
  const { config, updateConfig } = useApp();
  const separate = config.imageBaseUrl.trim() !== "";
  const connection = imageConnection(config);

  return (
    <div className="space-y-3">
      <p className="text-[11px] text-gray-500">
        Used by the Images page. Leave the base URL empty to reuse the chat connection.
      </p>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
          <Server size={12} />
          Base URL
        </label>
        <input
          type="text"
          value={config.imageBaseUrl}
          onChange={(e) => updateConfig({ imageBaseUrl: e.target.value })}
          placeholder={config.baseUrl || "https://api.openai.com/v1"}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50"
        />
        <p className="text-[11px] text-gray-500">
          An OpenAI-compatible image server. For Ollama: <code className="text-gray-400">http://localhost:11434/v1</code>.
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
          <KeyRound size={12} />
          API Key
        </label>
        <SecretInput
          value={config.imageApiKey}
          onChange={(imageApiKey) => updateConfig({ imageApiKey })}
          placeholder={separate ? "Image API key" : "Same as chat connection"}
        />
        <p className="text-[11px] text-gray-500">
          {separate
            ? "Stored locally in your browser and sent only to this app's server."
            : "Ignored while the base URL above is empty."}
        </p>
      </div>

      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-400">Key header</label>
        <select
          value={config.imageAuthHeader}
          onChange={(e) => updateConfig({ imageAuthHeader: e.target.value as AuthHeader })}
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-blue-500/50"
        >
          <option value="auto" className="bg-gray-800 text-gray-200">
            Auto
          </option>
          <option value="bearer" className="bg-gray-800 text-gray-200">
            Authorization: Bearer
          </option>
          <option value="api-key" className="bg-gray-800 text-gray-200">
            api-key (Azure / Foundry)
          </option>
        </select>
      </div>

      <label className="flex items-start gap-2 text-xs text-gray-400 cursor-pointer">
        <input
          type="checkbox"
          checked={config.imageAutoApprove}
          onChange={(e) => updateConfig({ imageAutoApprove: e.target.checked })}
          className="accent-blue-500 mt-0.5"
        />
        <span>
          Let the chat model generate images without asking
          <span className="block text-[11px] text-gray-500">
            The model can spend image credits on its own. Direct <code>/image</code> requests
            never ask.
          </span>
        </span>
      </label>

      <div className="border-t border-gray-800 pt-3 text-[11px] text-gray-500">
        Endpoint:{" "}
        <code className="text-gray-400 break-all">
          {connection.baseUrl
            ? `${normalizeBaseUrl(connection.baseUrl)}/images/generations`
            : "(not set)"}
        </code>
      </div>
    </div>
  );
}
