"use client";

import { KeyRound, Server } from "lucide-react";
import { useApp } from "@/app/store/AppContext";
import { DecisionProvider } from "@/app/lib/types";
import { OPENROUTER_DECISIONS_ENDPOINT } from "@/app/lib/systemone";
import { SecretInput } from "./ConnectionSettings";

/** Connection to a decision API: TypeSafe System One or OpenRouter Decisions. */
export function DecisionSettings() {
  const { config, updateConfig } = useApp();
  const openRouter = config.decisionProvider === "openrouter";

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <label className="text-xs font-medium text-gray-400">Provider</label>
        <select
          value={config.decisionProvider}
          onChange={(e) =>
            updateConfig({ decisionProvider: e.target.value as DecisionProvider })
          }
          className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 focus:outline-none focus:ring-1 focus:ring-blue-500/50"
        >
          <option value="typesafe" className="bg-gray-800 text-gray-200">
            TypeSafe System One (Jev)
          </option>
          <option value="openrouter" className="bg-gray-800 text-gray-200">
            OpenRouter Decisions
          </option>
        </select>
      </div>

      {openRouter ? (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
              <KeyRound size={12} />
              API Key
            </label>
            <SecretInput
              value={config.openRouterApiKey}
              onChange={(openRouterApiKey) => updateConfig({ openRouterApiKey })}
              placeholder="OpenRouter API key"
            />
            <p className="text-[11px] text-gray-500">
              From{" "}
              <a
                href="https://openrouter.ai/settings/keys"
                target="_blank"
                rel="noreferrer"
                className="text-blue-400 hover:underline"
              >
                OpenRouter
              </a>
              . The model list shows OpenRouter&apos;s decision models, including Jev. Stored
              locally and sent only to this app&apos;s server.
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
              <Server size={12} />
              Endpoint
            </label>
            <p className="font-mono text-[11px] text-gray-500 break-all">
              POST {OPENROUTER_DECISIONS_ENDPOINT}
            </p>
            <p className="text-[11px] text-gray-500">
              OpenRouter turns on long context by itself when the request needs it.
            </p>
          </div>
        </>
      ) : (
        <>
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
              <Server size={12} />
              Base URL
            </label>
            <input
              type="text"
              value={config.decisionBaseUrl}
              onChange={(e) => updateConfig({ decisionBaseUrl: e.target.value })}
              placeholder="https://api.typesafe.ai/v1"
              className="w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-400 flex items-center gap-1.5">
              <KeyRound size={12} />
              API Key
            </label>
            <SecretInput
              value={config.decisionApiKey}
              onChange={(decisionApiKey) => updateConfig({ decisionApiKey })}
              placeholder="TypeSafe API key"
            />
            <p className="text-[11px] text-gray-500">
              From the{" "}
              <a
                href="https://console.typesafe.ai"
                target="_blank"
                rel="noreferrer"
                className="text-blue-400 hover:underline"
              >
                TypeSafe console
              </a>
              . Stored locally in your browser and sent only to this app&apos;s server.
            </p>
          </div>

          <label className="flex items-start gap-2 text-xs text-gray-400 cursor-pointer">
            <input
              type="checkbox"
              checked={config.decisionLongContext}
              onChange={(e) => updateConfig({ decisionLongContext: e.target.checked })}
              className="accent-blue-500 mt-0.5"
            />
            <span>
              Long context
              <span className="block text-[11px] text-gray-500">
                Raises the limit from 64k to 262k tokens. Slower and less accurate.
              </span>
            </span>
          </label>
        </>
      )}
    </div>
  );
}
