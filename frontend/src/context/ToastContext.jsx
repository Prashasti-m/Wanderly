import React, { createContext, useContext, useState, useCallback } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  // Two steps, so a toast can leave the way it came in.
  const removeToast = useCallback((id) => {
    setToasts((prev) => prev.map((t) => (t.id === id ? { ...t, leaving: true } : t)));
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 180);
  }, []);

  const clearToasts = useCallback((type) => {
    setToasts((prev) => (type ? prev.filter((t) => t.type !== type) : []));
  }, []);

  const showToast = useCallback(
    (message, type = 'success', duration = 3500) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev, { id, message, type }]);
      setTimeout(() => removeToast(id), duration);
    },
    [removeToast]
  );

  const iconMap = {
    success: <CheckCircle2 className="h-5 w-5 shrink-0 text-sky" />,
    error: <AlertCircle className="h-5 w-5 shrink-0 text-rose-300" />,
    info: <Info className="h-5 w-5 shrink-0 text-sky" />,
  };

  return (
    <ToastContext.Provider value={{ showToast, clearToasts }}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-4 bottom-[calc(1rem+var(--dock,0px)+env(safe-area-inset-bottom,0px))] z-[10000] flex flex-col gap-2 sm:left-auto sm:right-6 sm:bottom-6 sm:w-[360px]"
      >
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role={toast.type === 'error' ? 'alert' : 'status'}
            data-leaving={toast.leaving ? 'true' : undefined}
            className="toast pointer-events-auto flex items-start gap-3 rounded bg-ink py-3.5 pl-4 pr-2.5 text-sm font-medium leading-snug text-white shadow-overlay"
          >
            {iconMap[toast.type] || iconMap.info}
            <span className="flex-1 pt-px">{toast.message}</span>
            <button
              type="button"
              onClick={() => removeToast(toast.id)}
              className="-my-1 flex h-7 w-7 shrink-0 items-center justify-center rounded text-white/70 transition-colors hover:bg-white/10 hover:text-white"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
