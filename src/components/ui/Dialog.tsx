// Dialog — replaces all native confirm()/prompt()/alert() calls.
//
// USAGE (imperative, async):
//
//   const ok = await confirm({ title: "Delete project?", message: "...", danger: true });
//   if (ok) { ... }
//
//   const name = await prompt({ title: "New scenario", label: "Name" });
//   if (name) { ... }
//
// One <DialogHost /> must be mounted in App.tsx. The host listens on a
// module-level event bus (same pattern as Toast).

import { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { Button } from "./Button";
import { Input } from "./Input";

// ─── Public imperative API ───────────────────────────────────────────────────

export interface ConfirmOptions {
  title: string;
  message?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  danger?: boolean;
}

export interface PromptOptions {
  title: string;
  label?: string;
  placeholder?: string;
  defaultValue?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  validator?: (value: string) => string | null; // return error message or null
}

type Resolver<T> = (value: T) => void;

interface DialogState {
  kind: "confirm" | "prompt";
  options: ConfirmOptions | PromptOptions;
  resolve: Resolver<any>;
}

let _state: DialogState | null = null;
type Listener = (s: DialogState | null) => void;
const _listeners = new Set<Listener>();

function set(s: DialogState | null) {
  _state = s;
  _listeners.forEach((l) => l(s));
}

export function confirm(options: ConfirmOptions): Promise<boolean> {
  return new Promise((resolve) => set({ kind: "confirm", options, resolve }));
}

export function prompt(options: PromptOptions): Promise<string | null> {
  return new Promise((resolve) => set({ kind: "prompt", options, resolve }));
}

// ─── Host component (mount once in App.tsx) ─────────────────────────────────

export function DialogHost() {
  const [state, setState] = useState<DialogState | null>(null);
  const ref = useRef(setState);
  ref.current = setState;

  useEffect(() => {
    const listener: Listener = (s) => ref.current(s);
    _listeners.add(listener);
    return () => { _listeners.delete(listener); };
  }, []);

  if (!state) return null;
  return <DialogPanel state={state} onResolve={() => set(null)} />;
}

// ─── Panel ──────────────────────────────────────────────────────────────────

function DialogPanel({ state, onResolve }: { state: DialogState; onResolve: () => void }) {
  const { kind, options, resolve } = state;
  const [value, setValue] = useState(
    kind === "prompt" ? (options as PromptOptions).defaultValue ?? "" : ""
  );
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Esc closes (cancel)
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        cancel();
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autofocus input on mount for prompt
  useEffect(() => {
    if (kind === "prompt") inputRef.current?.focus();
  }, [kind]);

  const confirmAction = () => {
    if (kind === "confirm") {
      resolve(true);
      onResolve();
      return;
    }
    // Prompt: validate
    const opts = options as PromptOptions;
    if (opts.validator) {
      const err = opts.validator(value);
      if (err) { setError(err); return; }
    }
    if (!value.trim()) { setError("Required"); return; }
    resolve(value.trim());
    onResolve();
  };

  const cancel = () => {
    if (kind === "confirm") resolve(false);
    else resolve(null);
    onResolve();
  };

  const isDanger = kind === "confirm" && (options as ConfirmOptions).danger;
  const confirmLabel = options.confirmLabel ?? (kind === "confirm" ? "Confirm" : "OK");
  const cancelLabel = options.cancelLabel ?? "Cancel";

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) cancel(); }}
      role="dialog"
      aria-modal="true"
    >
      <div className="bg-surface dark:bg-surface-dark rounded-lg shadow-xl border border-border-subtle dark:border-border-subtle-dark p-5 w-full max-w-md mx-4">
        <div className="flex items-start gap-3 mb-3">
          {isDanger && <AlertTriangle size={18} className="text-status-warn flex-shrink-0 mt-0.5" />}
          <div className="flex-1">
            <h3 className="text-h2 text-text-strong dark:text-text-strong-dark">{options.title}</h3>
            {kind === "confirm" && (options as ConfirmOptions).message && (
              <p className="text-small text-text-muted dark:text-text-muted-dark mt-1">
                {(options as ConfirmOptions).message}
              </p>
            )}
          </div>
        </div>

        {kind === "prompt" && (
          <div className="mb-4">
            {(options as PromptOptions).label && (
              <label className="block text-small font-medium text-text-body dark:text-text-body-dark mb-1">
                {(options as PromptOptions).label}
              </label>
            )}
            <Input
              ref={inputRef}
              value={value}
              onChange={(e) => { setValue(e.target.value); setError(null); }}
              onKeyDown={(e) => e.key === "Enter" && confirmAction()}
              placeholder={(options as PromptOptions).placeholder}
              invalid={!!error}
            />
            {error && (
              <p className="text-small text-status-error mt-1">{error}</p>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 mt-4">
          <Button variant="secondary" onClick={cancel} size="sm">
            {cancelLabel}
          </Button>
          <Button
            variant={isDanger ? "danger" : "primary"}
            onClick={confirmAction}
            size="sm"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
