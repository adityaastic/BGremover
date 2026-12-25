'use client';

import { createContext, useCallback, useContext, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';

const ToastContext = createContext({ toast: () => {} });

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const toast = useCallback(
    ({ title, description = '', type, variant, duration = 4500 }) => {
      const resolvedType = variant || type || 'success';
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev, { id, title, description, type: resolvedType }]);
      if (duration > 0) {
        setTimeout(() => dismiss(id), duration);
      }
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-20 right-5 z-[200] flex flex-col gap-2.5 max-w-sm w-[calc(100vw-2.5rem)] pointer-events-none"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-3 p-4 rounded-xl border shadow-2xl backdrop-blur-md transition-all ${
              t.type === 'error'
                ? 'bg-[#1a0e12]/95 border-coral/40 text-text-primary'
                : t.type === 'info'
                ? 'bg-[#0C1220]/95 border-blue/40 text-text-primary'
                : 'bg-[#0C1220]/95 border-accent/40 text-text-primary'
            }`}
          >
            {t.type === 'error' ? (
              <AlertCircle className="w-5 h-5 text-coral shrink-0 mt-0.5" />
            ) : t.type === 'info' ? (
              <Info className="w-5 h-5 text-blue shrink-0 mt-0.5" />
            ) : (
              <CheckCircle2 className="w-5 h-5 text-accent shrink-0 mt-0.5" />
            )}
            <div className="flex-1 min-w-0">
              <p className="font-display font-semibold text-sm text-text-primary">{t.title}</p>
              {t.description ? (
                <p className="text-xs text-text-secondary mt-0.5 leading-relaxed">{t.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismiss(t.id)}
              aria-label="Close notification"
              className="text-text-muted hover:text-text-primary transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
