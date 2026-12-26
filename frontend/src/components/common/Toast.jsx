import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { FaCheckCircle, FaExclamationCircle, FaInfoCircle, FaTimes } from "react-icons/fa";

const ToastContext = createContext(null);

let nextToastId = 1;

const STYLES = {
  success: {
    container: "border-emerald-200 bg-emerald-50 text-emerald-900",
    icon: <FaCheckCircle className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />,
  },
  error: {
    container: "border-red-200 bg-red-50 text-red-900",
    icon: <FaExclamationCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />,
  },
  info: {
    container: "border-slate-200 bg-white text-slate-900",
    icon: <FaInfoCircle className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />,
  },
};

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const dismiss = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const push = useCallback((message, type = "info", duration = 4000) => {
    const id = nextToastId++;
    setToasts((prev) => [...prev.slice(-3), { id, message, type }]);
    if (duration > 0) {
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((item) => item.id !== id));
      }, duration);
    }
    return id;
  }, []);

  const api = useMemo(() => ({
    show: (message, type, duration) => push(message, type, duration),
    success: (message, duration) => push(message, "success", duration),
    error: (message, duration) => push(message, "error", duration ?? 5500),
    info: (message, duration) => push(message, "info", duration),
    dismiss,
  }), [push, dismiss]);

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="pointer-events-none fixed bottom-5 right-5 z-[100] flex w-full max-w-sm flex-col gap-2.5 px-4 sm:px-0"
      >
        <AnimatePresence initial={false}>
          {toasts.map((item) => {
            const style = STYLES[item.type] || STYLES.info;
            return (
              <motion.div
                key={item.id}
                role={item.type === "error" ? "alert" : "status"}
                initial={{ opacity: 0, y: 16, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 8, scale: 0.96 }}
                transition={{ duration: 0.18 }}
                className={`pointer-events-auto flex items-start gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-lg ${style.container}`}
              >
                <span className="mt-0.5">{style.icon}</span>
                <span className="flex-1 leading-snug">{item.message}</span>
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  aria-label="Close notification"
                  className="ml-1 rounded p-0.5 opacity-60 transition-opacity hover:opacity-100"
                >
                  <FaTimes className="h-3.5 w-3.5" />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    return {
      show: () => {},
      success: () => {},
      error: () => {},
      info: () => {},
      dismiss: () => {},
    };
  }
  return ctx;
}
