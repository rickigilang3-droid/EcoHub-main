"use client";

import React, { createContext, useContext, useState, useCallback } from "react";
import { CheckCircle2, AlertCircle, Info, X, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

type ToastType = "success" | "error" | "info";

interface ToastItem {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

interface ConfirmOptions {
  title: string;
  description: string;
  confirmText?: string;
  cancelText?: string;
  variant?: "destructive" | "default";
}

interface ToastContextValue {
  toast: {
    success: (title: string, description?: string) => void;
    error: (title: string, description?: string) => void;
    info: (title: string, description?: string) => void;
  };
  confirmDialog: (options: ConfirmOptions) => Promise<boolean>;
}

const ToastContext = createContext<ToastContextValue | null>(null);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [confirmState, setConfirmState] = useState<{
    options: ConfirmOptions;
    resolve: (val: boolean) => void;
  } | null>(null);

  const addToast = useCallback((type: ToastType, title: string, description?: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, type, title, description }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3800);
  }, []);

  const removeToast = (id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  };

  const confirmDialog = useCallback((options: ConfirmOptions): Promise<boolean> => {
    return new Promise((resolve) => {
      setConfirmState({ options, resolve });
    });
  }, []);

  const handleConfirmResult = (result: boolean) => {
    if (confirmState) {
      confirmState.resolve(result);
      setConfirmState(null);
    }
  };

  const value: ToastContextValue = {
    toast: {
      success: (title, description) => addToast("success", title, description),
      error: (title, description) => addToast("error", title, description),
      info: (title, description) => addToast("info", title, description),
    },
    confirmDialog,
  };

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Floating Toast Stack (Full-width inset on mobile, Top-Right on desktop) */}
      <div className="fixed top-3 inset-x-3 sm:inset-x-auto sm:top-5 sm:right-5 z-[200] flex flex-col gap-2.5 sm:max-w-sm sm:w-full pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className="pointer-events-auto flex items-start gap-3 p-4 rounded-2xl bg-card/95 backdrop-blur-xl border border-border shadow-xl animate-in fade-in slide-in-from-top-3 duration-200"
          >
            {t.type === "success" && (
              <div className="p-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
            )}
            {t.type === "error" && (
              <div className="p-1.5 rounded-xl bg-red-500/15 text-red-600 dark:text-red-400 shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
            )}
            {t.type === "info" && (
              <div className="p-1.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 shrink-0">
                <Info className="w-5 h-5" />
              </div>
            )}

            <div className="flex-1 min-w-0">
              <p className="text-sm font-bold text-foreground leading-snug">{t.title}</p>
              {t.description && (
                <p className="text-xs text-muted-foreground mt-0.5 leading-relaxed">
                  {t.description}
                </p>
              )}
            </div>

            <button
              onClick={() => removeToast(t.id)}
              className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        ))}
      </div>

      {/* Custom Glassmorphic Confirm Modal */}
      {confirmState && (
        <div
          className="fixed inset-0 z-[210] bg-black/60 backdrop-blur-xs flex items-center justify-center p-4 animate-in fade-in duration-150"
          onClick={() => handleConfirmResult(false)}
        >
          <div
            className="bg-card text-card-foreground border border-border rounded-3xl max-w-md w-full p-6 shadow-2xl space-y-5 animate-in zoom-in-95 duration-150"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-4">
              <div
                className={`p-3 rounded-2xl shrink-0 ${
                  confirmState.options.variant === "destructive"
                    ? "bg-red-500/15 text-red-600 dark:text-red-400"
                    : "bg-primary/15 text-primary"
                }`}
              >
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-lg font-heading font-bold text-foreground">
                  {confirmState.options.title}
                </h3>
                <p className="text-sm text-muted-foreground mt-1 leading-relaxed">
                  {confirmState.options.description}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                onClick={() => handleConfirmResult(false)}
                className="rounded-xl font-bold px-5"
              >
                {confirmState.options.cancelText || "Batal"}
              </Button>
              <Button
                onClick={() => handleConfirmResult(true)}
                className={`rounded-xl font-bold px-5 ${
                  confirmState.options.variant === "destructive"
                    ? "bg-red-600 hover:bg-red-700 text-white"
                    : "bg-primary hover:bg-primary/90 text-primary-foreground"
                }`}
              >
                {confirmState.options.confirmText || "Ya, Lanjutkan"}
              </Button>
            </div>
          </div>
        </div>
      )}
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return ctx;
}
