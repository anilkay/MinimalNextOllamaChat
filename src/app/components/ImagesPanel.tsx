"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Image as ImageIcon, Loader2, Sparkles, Square, Trash2 } from "lucide-react";
import { useApp } from "@/app/store/AppContext";
import {
  GeneratedImage,
  ImageResult,
  generateImages,
  imageConnection,
} from "@/app/lib/images";
import { showToast } from "@/app/lib/toast";

const STORAGE_KEY = "minimalnextollamachat.images";

interface Options {
  prompt: string;
  size: string;
  quality: string;
  n: number;
}

const DEFAULT_OPTIONS: Options = {
  prompt: "",
  size: "1024x1024",
  quality: "",
  n: 1,
};

function loadOptions(): Options {
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? "null");
    if (parsed && typeof parsed.prompt === "string") {
      return {
        prompt: parsed.prompt,
        size: typeof parsed.size === "string" ? parsed.size : DEFAULT_OPTIONS.size,
        quality: typeof parsed.quality === "string" ? parsed.quality : "",
        n:
          typeof parsed.n === "number" && parsed.n > 0
            ? Math.min(4, Math.floor(parsed.n))
            : DEFAULT_OPTIONS.n,
      };
    }
  } catch {
    // Private mode or bad data.
  }
  return DEFAULT_OPTIONS;
}

interface RunResult extends ImageResult {
  prompt: string;
  size: string;
  quality: string;
  ms: number;
}

const inputClass =
  "w-full bg-gray-800 border border-gray-700 rounded-lg px-3 py-2 text-sm text-gray-100 placeholder-gray-500 focus:outline-none focus:ring-1 focus:ring-blue-500/50";

function downloadName(index: number, image: GeneratedImage): string {
  if (image.dataUrl?.startsWith("data:image/jpeg")) return `image-${index + 1}.jpg`;
  if (image.dataUrl?.startsWith("data:image/webp")) return `image-${index + 1}.webp`;
  return `image-${index + 1}.png`;
}

export function ImagesPanel() {
  const { config } = useApp();
  const [options, setOptions] = useState<Options>(loadOptions);
  const [result, setResult] = useState<RunResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [running, setRunning] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(options));
    } catch {
      // Ignore quota / privacy-mode errors.
    }
  }, [options]);

  useEffect(() => () => abortRef.current?.abort(), []);

  const run = async () => {
    if (running) return;
    const connection = imageConnection(config);
    if (!connection.baseUrl.trim()) {
      showToast("error", "Configure an image API base URL first.");
      return;
    }
    if (!config.imageModel.trim()) {
      showToast("error", "Select an image model in the header.");
      return;
    }
    if (!options.prompt.trim()) {
      showToast("error", "Enter a prompt.");
      return;
    }

    const controller = new AbortController();
    abortRef.current = controller;
    setRunning(true);
    setError(null);
    const started = performance.now();
    try {
      const generated = await generateImages(
        connection,
        {
          model: config.imageModel,
          prompt: options.prompt,
          size: options.size,
          quality: options.quality,
          n: options.n,
        },
        controller.signal,
      );
      setResult({
        ...generated,
        prompt: options.prompt.trim(),
        size: options.size,
        quality: options.quality,
        ms: Math.round(performance.now() - started),
      });
    } catch (err) {
      if (controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Request failed.");
    } finally {
      if (abortRef.current === controller) abortRef.current = null;
      setRunning(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto">
      <div className="max-w-4xl mx-auto p-4 sm:p-6 space-y-6">
        <section className="space-y-3">
          <div>
            <h2 className="text-lg font-semibold text-gray-100">Images</h2>
            <p className="text-xs text-gray-500">
              Generates images through the OpenAI-compatible{" "}
              <code className="text-gray-400">/images/generations</code> endpoint. Use your
              chat connection or a separate image server from the sidebar.
            </p>
          </div>

          <textarea
            value={options.prompt}
            onChange={(e) => setOptions((o) => ({ ...o, prompt: e.target.value }))}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) run();
            }}
            rows={4}
            placeholder="Describe the image you want to generate…"
            className={`${inputClass} resize-y`}
          />

          <div className="flex flex-wrap items-end gap-3">
            <label className="text-xs text-gray-400">
              Size
              <input
                value={options.size}
                onChange={(e) => setOptions((o) => ({ ...o, size: e.target.value }))}
                placeholder="provider default"
                title="e.g. 1024x1024, 1536x1024, 1024x1536"
                className={`${inputClass} mt-1 w-36`}
              />
            </label>

            <label className="text-xs text-gray-400">
              Quality
              <select
                value={options.quality}
                onChange={(e) => setOptions((o) => ({ ...o, quality: e.target.value }))}
                className={`${inputClass} mt-1 w-32`}
              >
                <option value="" className="bg-gray-800">
                  Auto
                </option>
                <option value="standard" className="bg-gray-800">
                  Standard
                </option>
                <option value="hd" className="bg-gray-800">
                  HD
                </option>
                <option value="low" className="bg-gray-800">
                  Low
                </option>
                <option value="medium" className="bg-gray-800">
                  Medium
                </option>
                <option value="high" className="bg-gray-800">
                  High
                </option>
              </select>
            </label>

            <label className="text-xs text-gray-400">
              Images
              <input
                type="number"
                min={1}
                max={4}
                value={options.n}
                onChange={(e) =>
                  setOptions((o) => ({
                    ...o,
                    n: Math.max(1, Math.min(4, Math.floor(Number(e.target.value)) || 1)),
                  }))
                }
                className={`${inputClass} mt-1 w-20`}
              />
            </label>

            <div className="flex items-center gap-2">
              {running ? (
                <button
                  onClick={() => abortRef.current?.abort()}
                  className="flex items-center gap-1.5 px-4 py-2 text-sm bg-gray-700 hover:bg-gray-600 rounded-lg text-white"
                >
                  <Square size={12} />
                  Stop
                </button>
              ) : (
                <button
                  onClick={run}
                  title="Ctrl+Enter"
                  className="flex items-center gap-1.5 px-4 py-2 text-sm bg-blue-600 hover:bg-blue-500 rounded-lg text-white"
                >
                  <Sparkles size={14} />
                  Generate
                </button>
              )}
              {running && <Loader2 size={14} className="animate-spin text-gray-400" />}
            </div>
          </div>

          {error && <p className="text-sm text-red-400">{error}</p>}

          <p className="text-[11px] text-gray-500">
            The request asks for <code className="text-gray-400">b64_json</code> so the image
            can be previewed and downloaded directly; providers that reject that field are
            retried without it. <strong>Ollama:</strong> its experimental image endpoint works
            up to <code className="text-gray-400">0.32.5</code> (macOS); newer versions return
            an error. Any image model exposed by an OpenAI-compatible server works.
          </p>
        </section>

        {result && (
          <section className="space-y-3 border-t border-gray-800 pt-4">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-400">
              <span className="flex items-center gap-1.5">
                <ImageIcon size={13} />
                <span className="font-mono text-gray-200">{result.model}</span>
              </span>
              <span>
                <span className="text-gray-200">{result.images.length}</span> image
                {result.images.length === 1 ? "" : "s"}
              </span>
              {result.size && <span>{result.size}</span>}
              {result.quality && <span>{result.quality}</span>}
              <span>{result.ms} ms</span>
              <button
                onClick={() => setResult(null)}
                className="ml-auto flex items-center gap-1.5 px-2.5 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-gray-200"
              >
                <Trash2 size={12} />
                Clear
              </button>
            </div>

            <p className="text-xs text-gray-500">
              Prompt: <span className="text-gray-300">{result.prompt}</span>
            </p>

            <div className="grid gap-4 sm:grid-cols-2">
              {result.images.map((image, i) => {
                const src = image.dataUrl ?? image.url ?? "";
                return (
                  <figure
                    key={i}
                    className="bg-gray-900/60 border border-gray-800 rounded-xl overflow-hidden"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element -- data URL or remote image */}
                    <img
                      src={src}
                      alt={`Generated image ${i + 1}`}
                      className="w-full bg-gray-950 object-contain"
                    />
                    <figcaption className="flex items-center gap-2 px-3 py-2 text-xs">
                      <span className="text-gray-500">#{i + 1}</span>
                      {image.revisedPrompt && (
                        <span className="truncate text-gray-400" title={image.revisedPrompt}>
                          {image.revisedPrompt}
                        </span>
                      )}
                      <a
                        href={src}
                        download={image.dataUrl ? downloadName(i, image) : undefined}
                        target={image.dataUrl ? undefined : "_blank"}
                        rel="noreferrer"
                        className="ml-auto flex shrink-0 items-center gap-1.5 px-2.5 py-1 bg-gray-800 hover:bg-gray-700 border border-gray-700 rounded-md text-gray-200"
                      >
                        <Download size={12} />
                        Download
                      </a>
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
