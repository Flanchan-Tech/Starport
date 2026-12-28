import { createContext, useCallback, useContext, useMemo, useRef, useState, type ReactNode } from "react";
import { CheckCircle2, Info } from "lucide-react";

interface ToastContextValue {
  toast: (message: string, tone?: "ok" | "info") => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ id: number; message: string; tone: "ok" | "info" } | null>(null);
  const timer = useRef<number | null>(null);

  const show = useCallback((message: string, tone: "ok" | "info" = "ok") => {
    if (timer.current) window.clearTimeout(timer.current);
    const id = Date.now();
    setToast({ id, message, tone });
    timer.current = window.setTimeout(() => setToast(null), 2400);
  }, []);

  const value = useMemo(() => ({ toast: show }), [show]);
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <div className="toast" role="status" key={toast.id}>
          {toast.tone === "ok" ? <CheckCircle2 size={16} aria-hidden="true" /> : <Info size={16} aria-hidden="true" />}
          <span>{toast.message}</span>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast 必须在 ToastProvider 内使用");
  return ctx;
}
