"use client";

import { useState } from "react";
import { Bot, Check, ChevronDown, ChevronRight, Copy, User } from "lucide-react";
import { ChatMessage } from "@/app/lib/types";
import { Markdown } from "./Markdown";
import { ToolCallCard } from "./ToolCallCard";

export function MessageBubble({ message }: { message: ChatMessage }) {
  const [copied, setCopied] = useState(false);
  const [showReasoning, setShowReasoning] = useState(true);
  const isUser = message.role === "user";
  const hasToolCalls = Boolean(message.toolCalls && message.toolCalls.length > 0);
  const hasGeneratedImages = Boolean(
    message.generatedImages && message.generatedImages.length > 0,
  );
  const showTyping =
    !isUser && !message.content && !message.error && !hasToolCalls && !hasGeneratedImages;

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard unavailable.
    }
  };

  return (
    <div className={`flex gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}>
      <div
        className={`shrink-0 w-8 h-8 rounded-lg flex items-center justify-center ${
          isUser ? "bg-blue-600" : "bg-emerald-600"
        }`}
      >
        {isUser ? <User size={15} className="text-white" /> : <Bot size={15} className="text-white" />}
      </div>

      <div className={`flex flex-col max-w-[85%] ${isUser ? "items-end" : "items-start"}`}>
        <div
          className={`px-4 py-3 rounded-2xl text-sm ${
            isUser
              ? "bg-blue-600 text-white"
              : "bg-gray-800 text-gray-100 border border-gray-700"
          }`}
        >
          {message.images && message.images.length > 0 && (
            <div className="flex flex-wrap gap-2 mb-2">
              {message.images.map((src, i) => (
                // eslint-disable-next-line @next/next/no-img-element -- base64 data-URL preview
                <img key={i} src={src} alt="attachment" className="max-h-40 rounded-lg" />
              ))}
            </div>
          )}

          {!isUser && message.reasoning && (
            <div className="mb-2 border-l-2 border-gray-600/60 pl-3">
              <button
                onClick={() => setShowReasoning((s) => !s)}
                className="flex items-center gap-1 text-xs font-medium text-gray-400 hover:text-gray-200 transition-colors"
              >
                {showReasoning ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                Reasoning
              </button>
              {showReasoning && (
                <div className="mt-2 text-gray-400">
                  <Markdown content={message.reasoning} />
                </div>
              )}
            </div>
          )}

          {isUser ? (
            <p className="whitespace-pre-wrap">{message.content}</p>
          ) : showTyping ? (
            <span className="inline-flex items-center gap-1 py-1">
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:120ms]" />
              <span className="w-1.5 h-1.5 bg-gray-400 rounded-full animate-bounce [animation-delay:240ms]" />
            </span>
          ) : message.content ? (
            <Markdown content={message.content} />
          ) : null}

          {!isUser && hasGeneratedImages && (
            <div className="mt-2 grid gap-2 sm:grid-cols-2">
              {message.generatedImages!.map((image, i) => {
                const isDataUrl = image.src.startsWith("data:image/");
                const extension = image.src.startsWith("data:image/jpeg")
                  ? "jpg"
                  : image.src.startsWith("data:image/webp")
                    ? "webp"
                    : "png";
                return (
                  <figure
                    key={i}
                    className="overflow-hidden rounded-lg border border-gray-700 bg-gray-950"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- data URL or remote image */}
                    <img
                      src={image.src}
                      alt={image.prompt ? `Generated image: ${image.prompt}` : "Generated image"}
                      title={image.prompt}
                      className="max-h-80 w-full object-contain"
                    />
                    <figcaption className="flex items-center gap-2 px-2 py-1.5 text-[11px]">
                      <span className="text-gray-500">#{i + 1}</span>
                      <a
                        href={image.src}
                        download={isDataUrl ? `generated-${i + 1}.${extension}` : undefined}
                        target={isDataUrl ? undefined : "_blank"}
                        rel="noreferrer"
                        className="ml-auto text-blue-400 hover:underline"
                      >
                        Download
                      </a>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          )}

          {message.toolCalls?.map((call) => (
            <ToolCallCard key={call.id} call={call} />
          ))}

          {message.error && <p className="mt-2 text-xs text-red-400">{message.error}</p>}
        </div>

        {!isUser && message.content && (
          <button
            onClick={copy}
            className="mt-1 p-1 text-gray-500 hover:text-gray-300 transition-colors"
            title="Copy"
          >
            {copied ? <Check size={13} /> : <Copy size={13} />}
          </button>
        )}
      </div>
    </div>
  );
}
