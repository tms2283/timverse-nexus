import { useState, useCallback, useRef } from "react";
import { CheckCircle, XCircle, X, AlertCircle } from "lucide-react";

export type ToastKind = "success" | "error" | "info";

interface Toast {
  id: number;
  kind: ToastKind;
  message: string;
}

let _next = 1;

// Simple module-level singleton so any component can push toasts
// without prop-drilling. Works fine for a single-window desktop app.
type Listener = (toasts: Toast[]) => void;
let _toasts: Toast[] = [];
const _listeners = new Set<Listener>();

function notify() {
  _listeners.forEach((l) => l([..._toasts]));
}

export function showToast(message: string, kind: ToastKind = "info", ms = 3500) {
  const id = _next++;
  _toasts = [..._toasts, { id, kind, message }];
  notify();
  setTimeout(() => {
    _toasts = _toasts.filter((t) => t.id !== id);
    notify();
  }, ms);
}

export function ToastContainer() {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const ref = useRef(setToasts);
  ref.current = setToasts;

  useState(() => {
    const listener: Listener = (t) => ref.current(t);
    _listeners.add(listener);
    return () => { _listeners.delete(listener); };
  });

  const dismiss = useCallback((id: number) => {
    _toasts = _toasts.filter((t) => t.id !== id);
    notify();
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={[
            "flex items-start gap-2 px-3 py-2.5 rounded-lg shadow-lg text-sm pointer-events-auto",
            "max-w-sm border",
            t.kind === "success" ? "bg-green-50 dark:bg-green-900/40 border-green-200 dark:border-green-700 text-green-800 dark:text-green-200" :
            t.kind === "error"   ? "bg-red-50 dark:bg-red-900/40 border-red-200 dark:border-red-700 text-red-800 dark:text-red-200" :
                                   "bg-white dark:bg-gray-800 border-gray-200 dark:border-gray-600 text-gray-800 dark:text-gray-200",
          ].join(" ")}
        >
          {t.kind === "success" && <CheckCircle size={15} className="flex-shrink-0 mt-0.5 text-green-500" />}
          {t.kind === "error"   && <XCircle     size={15} className="flex-shrink-0 mt-0.5 text-red-500" />}
          {t.kind === "info"    && <AlertCircle size={15} className="flex-shrink-0 mt-0.5 text-blue-500" />}
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismiss(t.id)} className="flex-shrink-0 opacity-50 hover:opacity-100">
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
