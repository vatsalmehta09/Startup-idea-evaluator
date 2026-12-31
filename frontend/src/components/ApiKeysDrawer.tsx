import { useState } from "react";
import { Eye, EyeOff, X } from "lucide-react";
import { Input } from "@/components/ui/input";

interface ApiKeysDrawerProps {
  open: boolean;
  geminiKey: string;
  setGeminiKey: (v: string) => void;
  serpapiKey: string;
  setSerpapiKey: (v: string) => void;
  apiReady: boolean | null;
  onClose: () => void;
}

export function ApiKeysDrawer({
  open,
  geminiKey,
  setGeminiKey,
  serpapiKey,
  setSerpapiKey,
  apiReady,
  onClose,
}: ApiKeysDrawerProps) {
  const [revealGemini, setRevealGemini] = useState(false);
  const [revealSerp, setRevealSerp] = useState(false);

  if (!open) return null;

  return (
    <section
      aria-label="Session API keys"
      className="vl-sheet mb-6 p-4 sm:p-5"
    >
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-[14px] font-semibold text-[var(--text)]">
            Session-only API key overrides
          </h2>
          <p className="mt-0.5 text-[12.5px] text-[var(--muted)]">
            Keys stay in browser memory for this tab only and are sent as request headers.
            {apiReady === false
              ? " FastAPI backend is offline (start uvicorn on port 8000)."
              : apiReady === true
              ? " FastAPI backend connected on port 8000."
              : ""}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close API keys panel"
          className="inline-flex size-8 cursor-pointer items-center justify-center rounded-[6px] text-[var(--muted)] hover:bg-[var(--raised)] hover:text-[var(--text)]"
        >
          <X className="size-4" />
        </button>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="key-gemini" className="mono text-[12px] font-medium text-[var(--text)]">
            GEMINI_API_KEY
          </label>
          <div className="relative">
            <Input
              id="key-gemini"
              type={revealGemini ? "text" : "password"}
              autoComplete="off"
              className="mono h-9 border-[var(--control)] bg-[var(--surface)] pr-9 text-[12.5px]"
              placeholder="Uses backend .env when blank"
              value={geminiKey}
              onChange={(e) => setGeminiKey(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setRevealGemini((v) => !v)}
              aria-label={revealGemini ? "Hide Gemini key" : "Show Gemini key"}
              className="absolute top-0 right-0 inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[var(--muted)] hover:text-[var(--text)]"
            >
              {revealGemini ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="key-serpapi" className="mono text-[12px] font-medium text-[var(--text)]">
            SERPAPI_KEY
          </label>
          <div className="relative">
            <Input
              id="key-serpapi"
              type={revealSerp ? "text" : "password"}
              autoComplete="off"
              className="mono h-9 border-[var(--control)] bg-[var(--surface)] pr-9 text-[12.5px]"
              placeholder="Optional — uses Gemini Search when blank"
              value={serpapiKey}
              onChange={(e) => setSerpapiKey(e.target.value)}
            />
            <button
              type="button"
              onClick={() => setRevealSerp((v) => !v)}
              aria-label={revealSerp ? "Hide SerpAPI key" : "Show SerpAPI key"}
              className="absolute top-0 right-0 inline-flex h-9 w-9 cursor-pointer items-center justify-center text-[var(--muted)] hover:text-[var(--text)]"
            >
              {revealSerp ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
